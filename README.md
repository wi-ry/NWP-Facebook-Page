# New Westminster Progressives (NWP) — Independent Post Archive

A small, static archive of selected public post permalinks from the New Westminster Progressives (NWP) Facebook Page.

The site is intentionally independent of Facebook's feed and discovery APIs. Post permalinks and optional maintainer-supplied descriptions/dates are stored in JSONL. Facebook's official embed SDK is loaded only after a visitor chooses to load an individual embed.

## View locally

From the repository root, start any static HTTP server. For example, with Python:

```powershell
py -m http.server 8000
```

Then open [http://localhost:8000](http://localhost:8000).

Do not open `index.html` directly as a `file://` URL: browsers generally block the JSONL fetches in that context.

## Archive data

- `collector/archive/posts.jsonl` is the source of truth for selected post permalinks and archive metadata.
- `collector/archive/oembed.jsonl` stores the corresponding Meta oEmbed responses.
- The viewer joins records by their canonical Facebook URL and never injects the returned oEmbed HTML. It uses Facebook's SDK to lazily render posts and Reels as their cards enter the viewport.

The first seven collected posts and their successful oEmbed responses are included as the initial archive dataset. Publication dates and descriptions are not inferred when they have not been recorded.

## Update the archive

See [collector/README.md](collector/README.md) for setup, manual permalink collection, oEmbed resolution, tests, and optional Git publishing.

## Hosting

The site is static and can be deployed from the repository root to GitHub Pages or Cloudflare Pages. The GitHub Pages workflow deploys on pushes to `main` or can be run manually. It publishes only `index.html`, `assets/`, and the two archive JSONL files.

## Important limitations

- The collector is human-assisted. It does not automatically crawl or discover Page posts.
- An embed is a live reference to Facebook, not a locally preserved copy of the post or its media.
- Facebook may restrict, remove, or change embedded content at any time.
- Facebook is a trademark of Meta Platforms, Inc. This independent archive is not affiliated with or endorsed by Meta or the Page.
