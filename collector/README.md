# NWP Facebook collector and archive data

A local, human-assisted Playwright collector and Meta oEmbed resolver for the static archive viewer in the repository root. The archive writer still uses manually entered records; an experimental DOM inspector now discovers matching post and Reel permalinks while you scroll, and captures nearby DOM evidence for review. It does not yet turn those discoveries into archive records or extract verified publication dates.

Automated collection from Facebook may require prior written permission under Meta's terms. Playwright does not change those requirements. This prototype does not bypass login, CAPTCHA, access controls, or anti-automation measures.

## Requirements

- Node.js 22 or newer
- npm
- Git (only needed for `--publish`)
- Chromium installed by Playwright

## Setup

From this directory:

```powershell
npm install
npx playwright install chromium
npm run check
npm test
npm start
```

The first run opens Chromium. Log in manually if required. The browser profile is saved under `browser-profile/` and is excluded from Git. Do not copy it into the repository or share it.


## Inspect Page DOM while scrolling

The experimental DOM inspector scans the rendered page while you scroll normally. It records newly encountered permalinks matching the NWP post path or Facebook Reel path, then captures a bounded snapshot of the permalink's ancestor elements, nearby `time` elements, and date-like `title` / `aria-label` attributes.

Run it from this directory:

```powershell
npm run inspect
```

Log in if needed, scroll the Page, then press Enter in the terminal to finish. The output is written locally to `diagnostics/dom-discoveries.jsonl`; that directory is excluded from Git because DOM snapshots may contain personal information. This diagnostic does not modify `archive/posts.jsonl`, collect comments, or publish anything.

The first user-reported observation is recorded in `fixtures/user-dom-observations.jsonl`. It stores the permalink, relative date, and absolute date as supplied; it is not a raw HTML capture. The inspector is exploratory: Facebook's DOM structure may change, and the captured ancestor snapshots must be reviewed before we implement reliable post/date selectors.

## Publishing to GitHub

The collector saves records locally by default. To commit and push the archive, run:

```powershell
npm start -- --publish
```

Publishing is intentionally refused on `main` or `master`. Use a testing branch and configure Git authentication before enabling this option.

## Archive format

Each line in `archive/posts.jsonl` is one record:

```json
{
  "url": "https://www.facebook.com/nwprogress/posts/example",
  "description": "Optional description",
  "publishedDate": "2026-12-12",
  "addedAt": "2026-12-12T00:00:00.000Z",
  "source": "manual"
}
```

The URL is the record's unique key. Re-entering an existing URL is ignored.

## Resolve Facebook embeds

After collecting post permalinks, run:

```powershell
npm run resolve
```

To commit and push both the source post archive and the resulting `oembed.jsonl` from your current non-default branch:

```powershell
npm run resolve -- --publish
```

The resolver calls Meta's Graph API oEmbed endpoints without an access token, using the canonical permalink already in the archive. Post permalinks use `oembed_post`; `/reel/` permalinks use `oembed_video`.

Results are stored separately in `archive/oembed.jsonl`; the original `posts.jsonl` records are never modified. Successful resolutions are cached and skipped on later runs. Failed requests are retained with their error message and retried on the next run. API availability varies by URL format and Meta's access rules, so a failed resolution does not mean the original permalink is invalid.

The resolver uses sequential requests and does not attempt to bypass login, access controls, or Meta restrictions. Embed HTML is untrusted third-party content: the website must render it using Facebook's supported embed mechanism, not inject arbitrary HTML without appropriate controls.

## Static archive viewer

The repository-root `index.html` reads `archive/posts.jsonl` and `archive/oembed.jsonl` from this directory. Run the site from the repository root using a local HTTP server (for example, `py -m http.server 8000`) and open `http://localhost:8000`. The viewer displays archive metadata and loads Facebook's official embed SDK only after a visitor clicks **Load embed**. It does not inject the API-returned HTML.

## Current limitations

- Post discovery and permalink selection are manual.
- It does not download media, comments, reactions, or post text.
- It does not crawl or discover Page posts automatically.
- oEmbed resolution is available as a separate command; it only resolves URLs already in the local archive.
- It does not schedule itself. Scheduling a browser-based interactive session is a separate design decision.
