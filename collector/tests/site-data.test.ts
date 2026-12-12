import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { test } from "node:test";

import { loadArchive } from "../src/archive.js";

const archiveDirectory = fileURLToPath(new URL("../archive/", import.meta.url));

test("the published post archive contains Facebook records", async () => {
  const posts = await loadArchive(resolve(archiveDirectory, "posts.jsonl"));

  assert.ok(posts.size > 0, "expected the seed archive to contain posts");

  for (const post of posts.values()) {
    assert.match(new URL(post.url).hostname, /(^|\.)facebook\.com$/i);
  }
});
