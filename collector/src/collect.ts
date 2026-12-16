import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";
import { access, copyFile } from "node:fs/promises";

import { publishArchive } from "./git.js";

const collectorDirectory = fileURLToPath(new URL("../", import.meta.url));
const fbtoolDirectory = resolve(collectorDirectory, "fbtool");
const exportScript = resolve(collectorDirectory, "export-fbtool.py");
const ensureProfileConfigScript = resolve(collectorDirectory, "ensure-profile-config.py");
const configTemplate = resolve(collectorDirectory, "fbtool.config.yaml");
const fbtoolConfig = resolve(fbtoolDirectory, "config.yaml");

function runPython(args: string[], cwd: string): Promise<void> {
  return new Promise((resolvePromise, reject) => {
    const child = spawn("python", args, {
      cwd,
      env: {
        ...process.env,
        PYTHONPATH: fbtoolDirectory
      },
      stdio: "inherit",
      windowsHide: false
    });

    child.on("error", reject);
    child.on("exit", (code) => {
      if (code === 0) {
        resolvePromise();
      } else {
        reject(new Error(`Python exited with status ${code ?? "unknown"}.`));
      }
    });
  });
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  try {
    await access(fbtoolConfig);
  } catch {
    await copyFile(configTemplate, fbtoolConfig);
  }

  await runPython([ensureProfileConfigScript], collectorDirectory);

  if (args.includes("--login")) {
    await runPython(["-m", "fbtool", "login"], fbtoolDirectory);
  } else {
    await runPython(["-m", "fbtool", "scrape"], fbtoolDirectory);
    await runPython([exportScript], collectorDirectory);
  }

  if (args.includes("--publish")) {
    await publishArchive(
      [
        "collector/archive/posts.jsonl",
        "collector/archive/profile-61597455809774.jsonl",
        "collector/archive/profile-newwestminster.jsonl",
        "collector/archive/profile-communityfirstnw.jsonl"
      ],
      "chore(archive): collect Facebook Page posts with fbtool"
    );
  }
}

main().catch((error: unknown) => {
  console.error("fbtool collection failed:", error);
  process.exitCode = 1;
});
