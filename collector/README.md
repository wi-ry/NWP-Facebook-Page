# NWP Facebook collector and archive data

A local collector using the [fbtool](https://github.com/mharizanov/fbtool) submodule, plus a Meta oEmbed resolver for the static archive viewer in the repository root. fbtool captures Facebook GraphQL feed payloads; the exporter merges NWP Page posts, descriptions, and exact publication timestamps into the JSONL archive.

Automated collection from Facebook may require prior written permission under Meta's terms. Playwright does not change those requirements. This prototype does not bypass login, CAPTCHA, access controls, or anti-automation measures.

## Requirements

- Node.js 22 or newer
- npm
- Python 3.11 or newer
- Google Chrome
- Git (only needed for submodule setup or `--publish`)

## Setup

From this directory:

```powershell
npm install
git submodule update --init --recursive
python -m venv .venv
.venv/Scripts/python -m pip install -r fbtool/requirements.txt
npm run check
npm test
```

Activate the virtual environment before running collector commands, or replace `python` in the scripts with the virtual-environment interpreter. The collector uses Google Chrome and an existing persistent browser profile under `browser-profile/`, which is excluded from Git. Do not copy or share this profile.

Before the first collection, log in manually:

```powershell
npm run collect -- --login
```

The login window closes after Facebook sets the saved session cookie. Then scrape and export the Page feed:

```powershell
npm run collect
```

This runs fbtool incrementally, stores its SQLite data locally in `archive/fbtool.db`, then exports records into `archive/posts.jsonl`. It fills exact `publishedAt` timestamps when available. `npm start` runs the same collection command. Facebook's undocumented GraphQL payload structure can change, so collection can fail when Facebook changes its format.


## Publishing to GitHub

The collector saves records locally by default. To commit and push the archive, run:

```powershell
npm run collect -- --publish
```

Publishing is intentionally refused on `main` or `master`. Use a testing branch and configure Git authentication before enabling this option.

## Archive format

Each line in `archive/posts.jsonl` is one record:

```json
{
  "url": "https://www.facebook.com/nwprogress/posts/example",
  "description": "Optional description",
  "publishedDate": "2026-12-12",
  "publishedAt": "2026-12-12T08:30:00",
  "addedAt": "2026-12-12T00:00:00.000Z",
  "source": "fbtool"
}
```

The URL is the record's unique key. `publishedDate` is the calendar date; `publishedAt` is the exact local timestamp when fbtool provides one. The viewer shows relative time for exact timestamps less than 24 hours old. Existing records are preserved, and fbtool fills missing descriptions and dates. `source` is `manual` for maintainer-entered records and `fbtool` for records discovered by the collector.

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

Results are stored separately in `archive/oembed.jsonl`; the original `posts.jsonl` records are never modified. Successful resolutions are cached and skipped on later runs. Failed requests are retained with their error message and retried on the next run. The viewer uses this file for cached oEmbed metadata, but renders cards with Facebook's SDK rather than injecting the returned HTML. API availability varies by URL format and Meta's access rules, so a failed resolution does not mean the original permalink is invalid.

The resolver uses sequential requests and does not attempt to bypass login, access controls, or Meta restrictions. Embed HTML is untrusted third-party content: the website must render it using Facebook's supported embed mechanism, not inject arbitrary HTML without appropriate controls.

## Static archive viewer

The repository-root `index.html` reads `collector/archive/posts.jsonl` and `collector/archive/oembed.jsonl`. Run the site from the repository root using a local HTTP server (for example, `py -m http.server 8000`) and open `http://localhost:8000`. The viewer shows all archived items in one searchable, single-column feed and lazily loads Facebook embeds as cards approach the viewport. It does not inject API-returned HTML.

## Current limitations

- Collection is incremental and may require Facebook login or manual checkpoint resolution.
- fbtool depends on Facebook's undocumented GraphQL payload structure, which can change.
- The exporter does not download media or comments into the archive; embeds remain live Facebook content.
- oEmbed resolution is optional and only resolves URLs already in the local archive.
- Scheduling is not built in.
