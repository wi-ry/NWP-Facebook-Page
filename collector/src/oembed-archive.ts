import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { OEmbedRecord } from "./types.js";
import { parseOEmbedRecord } from "./oembed.js";

export async function loadOEmbedArchive(filePath: string): Promise<Map<string, OEmbedRecord>> {
  const records = new Map<string, OEmbedRecord>();
  let contents: string;
  try {
    contents = await readFile(filePath, "utf8");
  } catch (error) {
    if (typeof error === "object" && error !== null && "code" in error && error.code === "ENOENT") {
      return records;
    }
    throw error;
  }

  for (const [index, line] of contents.split(/\r?\n/).entries()) {
    if (!line.trim()) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      throw new Error(`Invalid JSON on oEmbed archive line ${index + 1}.`);
    }
    const record = parseOEmbedRecord(parsed, index + 1);
    records.set(record.url, record);
  }
  return records;
}

export async function saveOEmbedArchive(filePath: string, records: Map<string, OEmbedRecord>): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true });
  const contents = [...records.values()]
    .sort((left, right) => left.url.localeCompare(right.url))
    .map((record) => JSON.stringify(record))
    .join("\n");
  await writeFile(filePath, contents ? `${contents}\n` : "", "utf8");
}
