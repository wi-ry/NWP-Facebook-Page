import json
import sqlite3
from pathlib import Path
from urllib.parse import urlsplit

COLLECTOR_DIR = Path(__file__).resolve().parent
DB_PATH = COLLECTOR_DIR / "archive" / "fbtool.db"
ARCHIVE_PATH = COLLECTOR_DIR / "archive" / "posts.jsonl"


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
    return f"https://www.facebook.com{path}"


def is_nwp_post(raw_url: str | None) -> bool:
    url = canonical_url(raw_url)
    if not url:
        return False
    path = urlsplit(url).path.lower()
    return path.startswith("/nwprogress/posts/") or path.startswith("/reel/")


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


def load_existing() -> dict[str, dict]:
    records = {}
    if not ARCHIVE_PATH.exists():
        return records

    for line_number, line in enumerate(
        ARCHIVE_PATH.read_text(encoding="utf-8").splitlines(), 1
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
            records[url] = record
    return records


def main() -> None:
    if not DB_PATH.exists():
        raise RuntimeError(
            f"fbtool database not found at {DB_PATH}. Run the collector first."
        )

    connection = sqlite3.connect(DB_PATH)
    connection.row_factory = sqlite3.Row
    try:
        rows = connection.execute(
            """
            SELECT permalink, text, posted_at, scraped_at
            FROM posts
            WHERE group_slug = ?
            """,
            ("nwprogress",),
        ).fetchall()
    finally:
        connection.close()

    records = load_existing()

    for row in rows:
        url = canonical_url(row["permalink"])
        if not url or not is_nwp_post(url):
            continue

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

    ARCHIVE_PATH.parent.mkdir(parents=True, exist_ok=True)
    contents = "\n".join(
        json.dumps(record, ensure_ascii=False, sort_keys=False)
        for record in sorted(records.values(), key=lambda item: item["url"])
    )
    ARCHIVE_PATH.write_text(
        contents + ("\n" if contents else ""),
        encoding="utf-8",
    )

    print(f"Exported {len(records)} posts to {ARCHIVE_PATH}")


if __name__ == "__main__":
    main()
