import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { loadOEmbedArchive, saveOEmbedArchive } from "../src/oembed-archive.js";
import { resolveOEmbed } from "../src/oembed.js";
import type { ArchivePost, OEmbedRecord } from "../src/types.js";

const post = (url: string): ArchivePost => ({
  url, description: null, publishedDate: null,
  addedAt: "2026-12-12T00:00:00.000Z", source: "manual"
});

test("resolves a post using the post endpoint and stores embed metadata", async () => {
  let requestedUrl = "";
  const url = "https://www.facebook.com/nwprogress/posts/pfbid123";
  const records = await resolveOEmbed([post(url)], new Map(), async (input) => {
    requestedUrl = String(input);
    return Response.json({
      html: "<div class=\"fb-post\"></div>", provider_name: "Facebook",
      provider_url: "https://www.facebook.com/", type: "rich", version: "1.0", width: 552, height: 310
    });
  });
  const record = records.get(url);
  assert.equal(new URL(requestedUrl).pathname, "/v27.0/oembed_post");
  assert.equal(record?.status, "resolved");
  assert.equal(record?.providerName, "Facebook");
  assert.equal(record?.embedType, "rich");
  assert.equal(record?.width, 552);
  assert.match(record?.html ?? "", /fb-post/);
});

test("uses the video endpoint for reel permalinks", async () => {
  let requestedUrl = "";
  await resolveOEmbed([post("https://www.facebook.com/reel/123456")], new Map(), async (input) => {
    requestedUrl = String(input);
    return Response.json({ html: "<div class=\"fb-video\"></div>" });
  });
  assert.equal(new URL(requestedUrl).pathname, "/v27.0/oembed_video");
});

test("records API failures and retries them on the next run", async () => {
  const url = "https://www.facebook.com/nwprogress/posts/pfbid456";
  const failed = await resolveOEmbed([post(url)], new Map(), async () =>
    Response.json({ error: { message: "Unsupported URL" } }, { status: 400 })
  );
  assert.equal(failed.get(url)?.status, "failed");
  assert.equal(failed.get(url)?.error, "Unsupported URL");
  const retried = await resolveOEmbed([post(url)], failed, async () =>
    Response.json({ html: "<div>ok</div>" })
  );
  assert.equal(retried.get(url)?.status, "resolved");
});

test("does not request posts that already resolved successfully", async () => {
  const url = "https://www.facebook.com/nwprogress/posts/pfbid789";
  const cached: OEmbedRecord = {
    url, status: "resolved", endpoint: "oembed_post",
    resolvedAt: "2026-12-12T00:00:00.000Z", html: "<div>cached</div>",
    providerName: "Facebook", providerUrl: null, embedType: null, version: null,
    width: null, height: null, error: null
  };
  let requests = 0;
  const records = await resolveOEmbed([post(url)], new Map([[url, cached]]), async () => {
    requests++;
    return Response.json({ html: "<div>new</div>" });
  });
  assert.equal(requests, 0);
  assert.equal(records.get(url)?.html, "<div>cached</div>");
});

test("saves and reloads oEmbed records as JSONL", async () => {
  const directory = await mkdtemp(join(tmpdir(), "nwp-oembed-"));
  const filePath = join(directory, "oembed.jsonl");
  const record: OEmbedRecord = {
    url: "https://www.facebook.com/nwprogress/posts/pfidabc",
    status: "failed", endpoint: "oembed_post",
    resolvedAt: "2026-12-12T00:00:00.000Z",
    html: null, providerName: null, providerUrl: null,
    embedType: null, version: null, width: null, height: null, error: "Temporary failure"
  };
  try {
    await saveOEmbedArchive(filePath, new Map([[record.url, record]]));
    const raw = await readFile(filePath, "utf8");
    assert.equal(raw.trim().split("\n").length, 1);
    const loaded = await loadOEmbedArchive(filePath);
    assert.deepEqual(loaded.get(record.url), record);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
