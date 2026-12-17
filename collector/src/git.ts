import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

const execFileAsync = promisify(execFile);
const collectorDirectory = fileURLToPath(new URL("../", import.meta.url));
const repositoryDirectory = fileURLToPath(new URL("../../", import.meta.url));
const archivePath = "collector/archive/profile-nwp.jsonl";

async function runGit(...args: string[]): Promise<string> {
  const { stdout } = await execFileAsync("git", args, {
    cwd: repositoryDirectory,
    windowsHide: true
  });

  return stdout.trim();
}

export async function publishArchive(
  paths: string[] = [archivePath],
  message = "chore(archive): update Facebook archive data"
): Promise<void> {
  const branch = await runGit("branch", "--show-current");

  if (!branch || branch === "main" || branch === "master") {
    throw new Error(
      "Publishing is disabled on the default branch. Switch to a test branch first."
    );
  }

  if (paths.length === 0) throw new Error("At least one archive path is required.");
  await runGit("add", "--", ...paths);

  let hasChanges = false;

  try {
    await runGit("diff", "--cached", "--quiet");
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === 1
    ) {
      hasChanges = true;
    } else {
      throw error;
    }
  }

  if (!hasChanges) {
    console.log("No archive changes to publish.");
    return;
  }

  await runGit(
    "commit",
    "-m",
    message
  );

  await runGit("push", "--set-upstream", "origin", branch);

  console.log(`Archive changes pushed to branch "${branch}".`);
}
