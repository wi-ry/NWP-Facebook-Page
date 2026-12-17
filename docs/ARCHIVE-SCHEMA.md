# Archive schema and migration plan

## Purpose

The archive is the source of truth for the generated website. The website must render archived post content from repository data; Facebook embeds are optional links or supplementary previews, never a requirement for reading an archived entry.

The archive covers public posts and Reels from the New Westminster Progressives (NWP) Facebook Page. The Page's current public handle may appear in URLs as `nwprogress`; that URL slug is not the organisation's display name.

## Design decisions

- **One post record per canonical permalink.** The canonical URL is the stable deduplication key. A post and a Reel use the same record shape and are distinguished by `contentType`.
- **Store content, not just pointers.** Capture the text available to the collector. Store media metadata and source URLs, and an optional repository-relative path for a locally archived media file. A remote URL alone is not a preserved copy.
- **Keep publication time separate from collection time.** Preserve Facebook's displayed date/time string as `publishedAtRaw`. Populate `publishedAt` as an ISO-8601 timestamp only when the source supplies enough information to determine it reliably. Never substitute `collectedAt`.
- **Represent partial collection explicitly.** A missing comment is not evidence that a post has no comments. Record whether comments were not attempted, partially collected, or fully collected within the accessible scope.
- **Incremental collection is idempotent.** Normalize the permalink before lookup. Existing records are updated only when newly observed source data is available; a repeat observation must not create another record.
- **Do not claim completeness that the UI did not expose.** Record the scroll/session boundary and counts observed. Reaching a known post is a useful stopping signal, not proof that every newer post was discovered.

## Proposed record format (schema version 2)

Keep one JSON object per line in `collector/archive/profile-nwp.jsonl`. Posts and Reels share this shape:

```json
{
  "schemaVersion": 2,
  "canonicalUrl": "https://www.facebook.com/nwprogress/posts/...",
  "contentType": "post",
  "author": {
    "name": "New Westminster Progressives",
    "url": "https://www.facebook.com/nwprogress"
  },
  "text": {
    "value": "Text captured from the post",
    "capturedAt": "2026-12-12T03:00:00.000Z"
  },
  "publication": {
    "publishedAtRaw": "December 11 at 4:32 PM",
    "publishedAt": null,
    "timeZone": null
  },
  "media": [
    {
      "kind": "image",
      "sourceUrl": "https://example.invalid/media-reference",
      "archivedPath": null,
      "altText": null,
      "width": null,
      "height": null
    }
  ],
  "comments": [
    {
      "id": null,
      "authorName": "Example commenter",
      "text": "Comment text captured from the post",
      "createdAtRaw": "December 11 at 5:10 PM",
      "createdAt": null,
      "permalink": null
    }
  ],
  "collection": {
    "firstSeenAt": "2026-12-12T03:00:00.000Z",
    "lastSeenAt": "2026-12-12T03:00:00.000Z",
    "lastCollectedAt": "2026-12-12T03:00:00.000Z",
    "textStatus": "captured",
    "mediaStatus": "references-captured",
    "commentsStatus": "partial",
    "commentsObserved": 1,
    "commentsReported": null,
    "sessionId": "2026-12-12T03:00:00.000Z"
  }
}
```

### Field rules

- `schemaVersion`: integer; currently `2`.
- `canonicalUrl`: normalized Facebook permalink; unique key.
- `contentType`: `post` or `reel`.
- `author`: Page identity as displayed, not the account that collected the record.
- `text.value`: captured post caption/text. Empty or unavailable content should be represented explicitly, not invented.
- `publication.publishedAtRaw`: exact displayed date/time label where available.
- `publication.publishedAt`: nullable ISO-8601 timestamp. Do not guess a year or timezone from an ambiguous relative label.
- `media`: zero or more image/video/other media entries. `sourceUrl` is a source reference; `archivedPath` is populated only after the file is actually stored in the repository or another durable archive location.
- `comments`: zero or more captured comments. Each comment has its own identity/text/date fields; fields not exposed by Facebook remain null.
- `collection.commentsStatus`: `not-attempted`, `partial`, `complete`, or `unavailable`. `complete` means the collector reached the end of comments exposed in that session, not that Facebook has no hidden, filtered, or restricted comments.
- `collection.textStatus`: `captured`, `empty`, or `unavailable`.
- `collection.mediaStatus`: `not-present`, `references-captured`, `files-archived`, `partial`, or `unavailable`.
- `commentsObserved`: number of comments actually captured in this record. `commentsReported`: Facebook's displayed total, if exposed; otherwise null.
- `firstSeenAt`, `lastSeenAt`, `lastCollectedAt`: collector timestamps, not publication dates.
- `sessionId`: identifies the collection run that last updated the record.

The example uses an intentionally non-resolvable media URL. Real records must contain only URLs observed in the browser. The schema does not imply that downloading or republishing media is automatically permitted.

## Collection-run metadata

Each run should also write a separate record to `collector/archive/runs.jsonl` containing:

- `sessionId`, `startedAt`, `finishedAt`, and final status;
- Page URL and collector version;
- number of feed items observed, new records added, existing records updated, and duplicates skipped;
- the last known existing permalink encountered and the scroll position/iteration at which it was encountered;
- whether the feed reached its apparent end, stopped at the known-record boundary, or stopped because of an error;
- authentication/session errors and other collection errors.

A run that loses its authenticated session, encounters an access restriction, or fails partway through must report failure/partial status. It must not publish a misleading success result.

## Migration from the current archive

The current `posts.jsonl` contains seven legacy records with `url`, `description`, `publishedDate`, `addedAt`, and `source: "manual"`. The current `oembed.jsonl` contains supplementary embed-resolution results.

Migration rules:

1. Normalize each legacy `url` into `canonicalUrl`.
2. Infer `contentType: "reel"` only for a verified Reel permalink path; otherwise use `post`.
3. Map a non-empty legacy `description` to `text.value`, preserving it as legacy maintainer-supplied text rather than claiming it was captured from Facebook. Keep null when absent.
4. Map a valid legacy `publishedDate` to `publication.publishedAtRaw` as the original date string. Do not manufacture a time or timezone; leave `publishedAt` null unless a reliable timestamp is available.
5. Map `addedAt` to `collection.firstSeenAt`, `lastSeenAt`, and `lastCollectedAt` for the initial migration. Mark the legacy source in collection provenance.
6. Initialize `media` and `comments` as empty arrays, but set their statuses to `unavailable` or `not-attempted` as appropriate. An empty array must not be interpreted as proof that no media or comments exist.
7. Keep `oembed.jsonl` as optional supplementary data keyed by canonical URL. It is not the source of post text, media, or comments and is not required by the viewer.
8. Preserve the original legacy files in Git history. Migration must be deterministic and covered by tests before replacing the active archive data.

## Viewer requirements enabled by this schema

- Two explicit tabs: **Posts** and **Reels**, filtered by `contentType`.
- Render archived text, archived media files, and captured comments directly from local data.
- Display the original Facebook permalink as a secondary action.
- Display publication date only when known; show an explicit unavailable label otherwise.
- Indicate partial/unavailable comments without implying that zero captured comments means zero total comments.
- No per-card "unlock" action and no Facebook SDK requirement for normal archive viewing.
- Use the New Westminster Progressives name and the supplied NWP logo asset.

## Constraints and collection ethics

This schema describes data the collector may observe; it does not grant permission to collect or republish it. Meta's automated data collection terms and any applicable privacy, copyright, and access restrictions still apply. The collector must not bypass authentication, CAPTCHAs, access controls, rate limits, or anti-automation measures. Only store content the collector is permitted to collect and publish.
