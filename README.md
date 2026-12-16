# Facebook Post Archive

A static, searchable archive of selected public Facebook posts. The site is served from this repository and uses Facebook's supported embed SDK to display live posts.

View the published archive at [https://wi-ry.github.io/NewWest-FB-Archives/](https://wi-ry.github.io/NewWest-FB-Archives/).

## View locally

From the repository root, start a static HTTP server:

```powershell
py -m http.server 8000
```

Open [http://localhost:8000](http://localhost:8000). Do not open `index.html` directly with a `file://` URL; browsers generally block the archive data fetches in that context.

The archive displays four independent sources: the NWP Page, the [Mayor of New Westminster's Facebook profile](https://www.facebook.com/profile.php?id=61597455809774), the [City of New Westminster Facebook Page](https://www.facebook.com/newwestminster), and the [Community First Facebook Page](https://www.facebook.com/CommunityFirstNW). Each has its own archive, search, date sorting, year/month filters, and pagination. Date filters use recorded publication dates; posts without one remain visible when no date filter is selected. Facebook embeds load automatically as their cards approach the viewport. This contacts Facebook; the content remains hosted and controlled by Facebook. Existing avatars are served locally from `assets/`; the Community First avatar currently uses the supplied Facebook-hosted image URL.

## Archive data

- `collector/archive/posts.jsonl` contains the indexed permalinks, descriptions, publication dates, and collection source.
- `collector/archive/profile-61597455809774.jsonl` contains posts collected from the Mayor of New Westminster's profile.
- `collector/archive/profile-newwestminster.jsonl` contains posts collected from the City of New Westminster Facebook Page.
- `collector/archive/profile-communityfirstnw.jsonl` contains posts collected from the Community First Facebook Page.
- Captured top comments are shown under their posts when available; the collector captures up to eight and does not guarantee a complete comment thread.
- Exact publication timestamps are stored as `publishedAt` when available. Posts with exact timestamps less than 24 hours old show relative times; date-only records show calendar dates.

## Collecting posts

The local collector uses [fbtool](https://github.com/mharizanov/fbtool) to read all four feeds and export records to separate JSONL archives. Collection requires Python, Google Chrome, and a manually authenticated Facebook browser profile. See [collector/README.md](collector/README.md) for setup, collection, and optional publishing instructions.

## GitHub Pages

The workflow in `.github/workflows/pages.yml` deploys on pushes to `main` or can be run manually from GitHub Actions. It publishes `index.html`, `assets/`, and all four JSONL archives. Merge changes to `main` for the normal deployment.

Each push to `main` also creates a GitHub Release with an automatically incremented SemVer patch tag (`v0.1.0`, `v0.1.1`, and so on). The release includes a ZIP of the static site files.

## Limitations

- Facebook controls the embedded content and may restrict, remove, or change it.
- The collector depends on Facebook's undocumented GraphQL payloads and may need maintenance if they change.
- Embeds are live references, not preserved copies of post text, images, or video.
- This independent archive is not affiliated with or endorsed by Meta or NWP.
