import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type BrowserContext } from "playwright";

const collectorDirectory = fileURLToPath(new URL("../", import.meta.url));
const profileDirectory = resolve(collectorDirectory, "browser-profile");
const pageUrl = "https://www.facebook.com/nwprogress/";

export async function openFacebook(): Promise<BrowserContext> {
  const context = await chromium.launchPersistentContext(profileDirectory, {
    headless: false,
    viewport: { width: 1440, height: 1000 }
  });

  try {
    const page = context.pages()[0] ?? await context.newPage();

    await page.goto(pageUrl, {
      waitUntil: "domcontentloaded",
      timeout: 60_000
    });

    console.log(`Opened ${page.url()}`);
    console.log("Browse the Page normally and copy individual post permalinks yourself.");

    return context;
  } catch (error) {
    await context.close();
    throw error;
  }
}
