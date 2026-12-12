import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

import { openFacebook } from "./browser.js";
import {
  loadArchive,
  normalizeFacebookUrl,
  saveArchive,
  validatePublishedDate
} from "./archive.js";
import { publishArchive } from "./git.js";
import type { ArchivePost } from "./types.js";

const collectorDirectory = fileURLToPath(new URL("../", import.meta.url));
const archivePath = resolve(collectorDirectory, "archive", "posts.jsonl");

async function main(): Promise<void> {
  const posts = await loadArchive(archivePath);

  console.log(`Loaded ${posts.size} existing archive records.`);

  const context = await openFacebook();
  const terminal = createInterface({ input: stdin, output: stdout });
  let added = 0;

  try {
    console.log("\nLog in manually if needed. The browser profile is stored locally.");
    console.log("This prototype does not automatically extract or crawl Page content.");

    while (true) {
      const rawUrl = await terminal.question(
        "\nPaste a public post permalink (blank to finish): "
      );

      if (!rawUrl.trim()) break;

      let url: string;

      try {
        url = normalizeFacebookUrl(rawUrl);
      } catch (error) {
        console.error(error instanceof Error ? error.message : error);
        continue;
      }

      if (posts.has(url)) {
        console.log("That permalink is already in the archive.");
        continue;
      }

      const description = await terminal.question(
        "Description (optional): "
      );

      const rawDate = await terminal.question(
        "Publication date (YYYY-MM-DD, optional): "
      );

      let publishedDate: string | null;

      try {
        publishedDate = validatePublishedDate(rawDate);
      } catch (error) {
        console.error(error instanceof Error ? error.message : error);
        continue;
      }

      const post: ArchivePost = {
        url,
        description: description.trim() || null,
        publishedDate,
        addedAt: new Date().toISOString(),
        source: "manual"
      };

      posts.set(url, post);
      added++;

      console.log("Added.");
    }
  } finally {
    terminal.close();
    await context.close();
  }

  if (added === 0) {
    console.log("No new records added.");
    return;
  }

  await saveArchive(archivePath, posts);
  console.log(`Saved ${added} new records to ${archivePath}.`);

  if (process.argv.includes("--publish")) {
    await publishArchive();
  } else {
    console.log('Local-only run. Re-run with "--publish" to commit and push from a non-default branch.');
  }
}

main().catch((error: unknown) => {
  console.error("Collector failed:", error);
  process.exitCode = 1;
});
