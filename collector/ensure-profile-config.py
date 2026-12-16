from pathlib import Path

import yaml


CONFIG_PATH = Path(__file__).resolve().parent / "fbtool" / "config.yaml"
PROFILE_ID = "61597455809774"
GROUPS = [
    {
        "slug": PROFILE_ID,
        "name": "Mayor of New Westminster",
        "type": "page",
    },
    {
        "slug": "newwestminster",
        "name": "City of New Westminster",
        "type": "page",
    },
    {
        "slug": "CommunityFirstNW",
        "name": "Community First",
        "type": "page",
    },
]


def ensure_group(groups: list, expected: dict) -> bool:
    slug = expected["slug"]
    for group in groups:
        if not isinstance(group, dict) or str(group.get("slug", "")) != slug:
            continue
        if str(group.get("type", "group")).lower() != "page":
            raise ValueError(
                f"{CONFIG_PATH}: Facebook source {slug} must be configured "
                "with type: page."
            )
        if group.get("name") != expected["name"]:
            group["name"] = expected["name"]
            return True
        return False

    groups.append(expected.copy())
    return True


def main() -> None:
    config = yaml.safe_load(CONFIG_PATH.read_text(encoding="utf-8")) or {}
    groups = config.setdefault("groups", [])
    if not isinstance(groups, list):
        raise ValueError(f"{CONFIG_PATH}: 'groups' must be a YAML list.")

    changed = False
    for expected in GROUPS:
        changed = ensure_group(groups, expected) or changed

    if changed:
        CONFIG_PATH.write_text(
            yaml.safe_dump(config, allow_unicode=True, sort_keys=False),
            encoding="utf-8",
        )
        print(f"Ensured the Mayor, City of New Westminster, and Community First feeds in {CONFIG_PATH}.")


if __name__ == "__main__":
    main()
