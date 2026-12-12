import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { loadArchive } from "./archive.js";
import { loadOEmbedArchive, saveOEmbedArchive } from "./oembed-archive.js";
import { resolveOEmbed } from "./oembed.js";
import { publishArchive } from "./git.js";

const collectorDirectory = fileURLToPath(new URL("../", import.meta.url));
const archivePath = resolve(collectorDirectory, "archive", "posts.jsonl");
const oEmbedArchivePath = resolve(collectorDirectory, "archive", "oembed.jsonl");

async function main(): Promise<void> {
  const posts = await loadArchive(archivePath);
  const existing = await loadOEmbedArchive(oEmbedArchivePath);
  console.log(`Loaded ${posts.size} posts and ${existing.size} oEmbed records.`);

  const records = await resolveOEmbed(posts.values(), existing);
  await saveOEmbedArchive(oEmbedArchivePath, records);

  const resolved = [...records.values()].filter((record) => record.status === "resolved").length;
  const failed = records.size - resolved;
  const skipped = [...records.values()].filter(
    (record) => record.status === "resolved" && existing.get(record.url)?.status === "resolved"
  ).length;

  console.log(`oEmbed results: ${resolved} resolved, ${failed} failed, ${skipped} previously resolved.`);
  console.log(`Saved results to ${oEmbedArchivePath}.`);
  if (failed > 0) console.log("Failed records are retained and will be retried on the next run.");

  if (process.argv.includes("--publish")) {
    await publishArchive(
      ["collector/archive/posts.jsonl", "collector/archive/oembed.jsonl"],
      "chore(archive): update Facebook oEmbed records"
    );
  } else {
    console.log('Local-only run. Add "-- --publish" to commit and push the oEmbed archive from a non-default branch.');
  }
}

main().catch((error: unknown) => {
  console.error("oEmbed resolver failed:", error);
  process.exitCode = 1;
});
