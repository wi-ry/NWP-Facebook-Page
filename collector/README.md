# NWP Facebook collector (TypeScript prototype)

A local, human-assisted Playwright prototype for building a small archive of selected public post permalinks.

This first iteration deliberately does **not** crawl or scrape the Page. It opens Facebook in a persistent local browser profile; you browse normally, copy a post permalink, and enter it into the terminal. It stores the permalink and optional description/date as JSONL.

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

## Current limitations

- Post discovery and permalink selection are manual.
- It does not download media, comments, reactions, or post text.
- It does not call the Graph API or oEmbed yet.
- It does not schedule itself. Scheduling a browser-based interactive session is a separate design decision.
