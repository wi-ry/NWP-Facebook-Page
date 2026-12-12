from pathlib import Path

import yaml


CONFIG_PATH = Path(__file__).resolve().parent / "fbtool" / "config.yaml"
PROFILE_ID = "61597455809774"
PROFILE_GROUP = {
    "slug": PROFILE_ID,
    "name": "Mayor of New Westminster",
    "type": "page",
}


def main() -> None:
    config = yaml.safe_load(CONFIG_PATH.read_text(encoding="utf-8")) or {}
    groups = config.setdefault("groups", [])
    if not isinstance(groups, list):
        raise ValueError(f"{CONFIG_PATH}: 'groups' must be a YAML list.")

    for group in groups:
        if not isinstance(group, dict) or str(group.get("slug", "")) != PROFILE_ID:
            continue
        if str(group.get("type", "group")).lower() != "page":
            raise ValueError(
                f"{CONFIG_PATH}: Facebook ID {PROFILE_ID} must be configured "
                "with type: page."
            )
        if group.get("name") != PROFILE_GROUP["name"]:
            group["name"] = PROFILE_GROUP["name"]
            CONFIG_PATH.write_text(
                yaml.safe_dump(config, allow_unicode=True, sort_keys=False),
                encoding="utf-8",
            )
            print(f"Updated the Mayor of New Westminster feed in {CONFIG_PATH}.")
        return

    groups.append(PROFILE_GROUP)
    CONFIG_PATH.write_text(
        yaml.safe_dump(config, allow_unicode=True, sort_keys=False),
        encoding="utf-8",
    )
    print(f"Added the Mayor of New Westminster feed to {CONFIG_PATH}.")


if __name__ == "__main__":
    main()
