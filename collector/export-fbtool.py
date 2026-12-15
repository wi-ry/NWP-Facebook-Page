import json
import sqlite3
from pathlib import Path
from urllib.parse import parse_qs, urlencode, urlsplit

COLLECTOR_DIR = Path(__file__).resolve().parent
DB_PATH = COLLECTOR_DIR / "archive" / "fbtool.db"


PROFILE_ID = "61597455809774"
CITY_SLUG = "newwestminster"

def is_nwp_post(url: str) -> bool:
    path = urlsplit(url).path.lower()
    return path.startswith("/nwprogress/posts/") or path.startswith("/reel/")


def is_city_post(url: str) -> bool:
    return urlsplit(url).path.lower().startswith("/newwestminster/posts/")


def is_mayor_post(url: str) -> bool:
    parts = urlsplit(url)
    path = parts.path.lower()
    if path.startswith(f"/{PROFILE_ID}/posts/"):
        return True
    if path != "/permalink.php":
        return False
    query = parse_qs(parts.query)
    return query.get("id") == [PROFILE_ID] and bool(query.get("story_fbid", [""])[0])


ARCHIVES = {
    "nwprogress": {
        "path": COLLECTOR_DIR / "archive" / "posts.jsonl",
        "accept": is_nwp_post,
    },
    "61597455809774": {
        "path": COLLECTOR_DIR / "archive" / "profile-61597455809774.jsonl",
        "accept": is_mayor_post,
    },
    CITY_SLUG: {
        "path": COLLECTOR_DIR / "archive" / "profile-newwestminster.jsonl",
        "accept": is_city_post,
    },
}


def canonical_url(raw_url: str | None) -> str | None:
    if not raw_url:
        return None

    try:
        parts = urlsplit(raw_url)
    except ValueError:
        return None

    if parts.hostname not in {"facebook.com", "www.facebook.com", "m.facebook.com"}:
        return None
    if parts.scheme not in {"http", "https"}:
        return None

    path = parts.path.rstrip("/")
    if not path:
        return None
    if path.lower() == "/permalink.php":
        query = parse_qs(parts.query)
        story_id = query.get("story_fbid", [""])[0]
        profile_id = query.get("id", [""])[0]
        if not story_id or not profile_id:
            return None
        permalink_query = urlencode({"story_fbid": story_id, "id": profile_id})
        return f"https://www.facebook.com/permalink.php?{permalink_query}"
    return f"https://www.facebook.com{path}"


def archive_for_post(group_slug: str, raw_url: str | None) -> dict | None:
    archive = ARCHIVES.get(group_slug)
    url = canonical_url(raw_url)
    if not archive or not url:
        return None
    return archive if archive["accept"](url) else None


def post_text(raw_text: str | None) -> str | None:
    if not raw_text:
        return None
    text = raw_text.split("\n[top comments]\n", 1)[0].strip()
    return text or None


def post_comments(raw_text: str | None) -> list[dict[str, str | None]]:
    marker = "\n[top comments]\n"
    if not raw_text or marker not in raw_text:
        return []

    comments: list[dict[str, str | None]] = []
    for line in raw_text.split(marker, 1)[1].splitlines():
        if line.startswith("  > "):
            entry = line[4:]
            author, separator, text = entry.partition(": ")
            comments.append({
                "author": author.strip() if separator and author.strip() else None,
                "text": text if separator else entry,
            })
        elif comments:
            comments[-1]["text"] = (comments[-1]["text"] or "") + "\n" + line

    return comments


def load_existing(archive_path: Path) -> dict[str, dict]:
    records = {}
    if not archive_path.exists():
        return records

    for line_number, line in enumerate(
        archive_path.read_text(encoding="utf-8").splitlines(), 1
    ):
        if not line.strip():
            continue
        try:
            record = json.loads(line)
        except json.JSONDecodeError as error:
            raise RuntimeError(
                f"Invalid JSON on archive line {line_number}: {error}"
            ) from error
        url = canonical_url(record.get("url"))
        if url:
            record["url"] = url
            records.setdefault(url, record)
    return records


def export_archives(
    db_path: Path = DB_PATH,
    archive_slugs: list[str] | None = None,
) -> dict[str, int]:
    if not db_path.exists():
        raise RuntimeError(
            f"fbtool database not found at {db_path}. Run the collector first."
        )

    selected_archives = {
        slug: config
        for slug, config in ARCHIVES.items()
        if archive_slugs is None or slug in archive_slugs
    }
    unknown_slugs = set(archive_slugs or ()) - ARCHIVES.keys()
    if unknown_slugs:
        raise ValueError(f"Unknown archive slug(s): {', '.join(sorted(unknown_slugs))}.")
    if not selected_archives:
        raise ValueError("At least one archive must be selected.")

    connection = sqlite3.connect(db_path)
    connection.row_factory = sqlite3.Row
    try:
        rows = connection.execute(
            f"""
            SELECT group_slug, permalink, text, posted_at, scraped_at
            FROM posts
            WHERE group_slug IN ({",".join("?" for _ in selected_archives)})
            ORDER BY group_slug, posted_at
            """,
            tuple(selected_archives),
        ).fetchall()
    finally:
        connection.close()

    archives = {
        slug: load_existing(config["path"])
        for slug, config in selected_archives.items()
    }

    # Older exports incorrectly classified City Page posts under the Mayor profile.
    # Move those records to the City archive when both archives are being maintained.
    if PROFILE_ID in archives and CITY_SLUG in archives:
        for url, record in list(archives[PROFILE_ID].items()):
            if is_city_post(url):
                archives[CITY_SLUG].setdefault(url, record)
                del archives[PROFILE_ID][url]

    for row in rows:
        slug = row["group_slug"]
        url = canonical_url(row["permalink"])
        if slug == PROFILE_ID and is_city_post(url or "") and CITY_SLUG in selected_archives:
            slug = CITY_SLUG
        archive = archive_for_post(slug, url)
        if not archive:
            continue

        records = archives[slug]
        existing = records.get(url)
        posted_at = row["posted_at"]
        published_date = posted_at[:10] if posted_at else None
        description = post_text(row["text"])
        comments = post_comments(row["text"])

        if existing:
            if existing.get("publishedDate") is None and published_date:
                existing["publishedDate"] = published_date
            if posted_at:
                existing["publishedAt"] = posted_at
            if existing.get("description") is None and description:
                existing["description"] = description
            if comments:
                existing["comments"] = comments
            continue

        record = {
            "url": url,
            "description": description,
            "publishedDate": published_date,
            "publishedAt": posted_at,
            "addedAt": row["scraped_at"] or "",
            "source": "fbtool",
        }
        if comments:
            record["comments"] = comments
        records[url] = record

    counts = {}
    for slug, records in archives.items():
        archive_path = selected_archives[slug]["path"]
        archive_path.parent.mkdir(parents=True, exist_ok=True)
        contents = "\n".join(
            json.dumps(record, ensure_ascii=False, sort_keys=False)
            for record in sorted(records.values(), key=lambda item: item["url"])
        )
        archive_path.write_text(
            contents + ("\n" if contents else ""),
            encoding="utf-8",
        )
        counts[slug] = len(records)
        print(f"Exported {len(records)} posts to {archive_path}")
    return counts


def main() -> None:
    import argparse

    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--archive",
        action="append",
        choices=ARCHIVES,
        help="export only this archive (may be specified more than once)",
    )
    args = parser.parse_args()
    export_archives(archive_slugs=args.archive)


if __name__ == "__main__":
    main()
