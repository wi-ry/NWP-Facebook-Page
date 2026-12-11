# NWP Facebook Page

A responsive, static page-style feed that fetches JSON from an Apify dataset in the browser and renders posts, images, dates, and common engagement counts.

## Run locally

Open `index.html` in a browser, or serve this directory with any static file server. The page fetches the configured dataset URL directly; the dataset response must permit cross-origin browser requests (CORS).

## Credential note

The Apify URL includes a signature. Since this is a static site, anything embedded in `index.html` is public to every visitor. Rotate or replace the signature if it should not be public. For private data, use a server-side proxy or a backend that keeps credentials out of the browser.
