import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { test } from "node:test";

import { loadArchive } from "../src/archive.js";
import { loadOEmbedArchive } from "../src/oembed-archive.js";

const archiveDirectory = fileURLToPath(new URL("../archive/", import.meta.url));

test("published oEmbed records refer to posts in the source archive", async () => {
  const posts = await loadArchive(resolve(archiveDirectory, "posts.jsonl"));
  const embeds = await loadOEmbedArchive(resolve(archiveDirectory, "oembed.jsonl"));

  assert.ok(posts.size > 0, "expected the seed archive to contain posts");

  for (const [url, embed] of embeds) {
    assert.ok(posts.has(url), `oEmbed URL is missing from posts.jsonl: ${url}`);
    assert.equal(embed.status, "resolved");
    assert.ok(embed.html, `resolved embed has no HTML: ${url}`);
  }
});
