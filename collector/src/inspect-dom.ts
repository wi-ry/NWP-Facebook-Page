import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

import { openFacebook } from "./browser.js";
import { normalizeFacebookUrl } from "./archive.js";

const collectorDirectory = fileURLToPath(new URL("../", import.meta.url));
const diagnosticsDirectory = resolve(collectorDirectory, "diagnostics");
const outputPath = resolve(diagnosticsDirectory, "dom-discoveries.jsonl");

interface DomDiscovery {
  capturedAt: string;
  href: string;
  canonicalUrl: string;
  postDomTree: Array<{
    nodeType: "element" | "text";
    tagName: string | null;
    depth: number;
    text: string;
    codePoints?: string[];
    attributes?: Record<string, string>;
    visible?: boolean;
    display?: string;
    visibility?: string;
  }>;
  ancestors: Array<{
    tagName: string;
    role: string | null;
    ariaLabel: string | null;
    title: string | null;
    text: string;
    timeElements: Array<{
      text: string;
      dateTime: string | null;
      title: string | null;
      ariaLabel: string | null;
    }>;
    dateLikeElements: Array<{
      tagName: string;
      text: string;
      title: string | null;
      ariaLabel: string | null;
      href: string | null;
    }>;
    descendantLinks: Array<{
      text: string;
      href: string;
      ariaLabel: string | null;
      title: string | null;
    }>;
    outerHtml: string;
  }>;
}

function isTargetPermalink(rawUrl: string): boolean {
  try {
    const url = new URL(rawUrl);
    const host = url.hostname.toLowerCase();
    const allowedHost = host === "facebook.com" || host === "www.facebook.com" || host === "m.facebook.com";
    const path = url.pathname.replace(/\/+$/, "");

    return allowedHost && (
      /^\/nwprogress\/posts\/[^/]+$/i.test(path) ||
      /^\/reel\/[0-9]+$/i.test(path)
    );
  } catch {
    return false;
  }
}

async function main(): Promise<void> {
  const context = await openFacebook();
  const page = context.pages()[0];

  if (!page) {
    await context.close();
    throw new Error("The Facebook browser did not provide an active page.");
  }

  const activePage = page;
  const discoveries = new Map<string, DomDiscovery>();
  let scanInProgress = false;

  async function scan(): Promise<void> {
    if (scanInProgress || activePage.isClosed()) return;
    scanInProgress = true;

    try {
      const candidates = await activePage.evaluate(() => {
        const anchors = [...document.querySelectorAll<HTMLAnchorElement>("a[href]")];
        const matches = anchors.filter((anchor) => {
          try {
            const url = new URL(anchor.href);
            const host = url.hostname.toLowerCase();
            const allowedHost = host === "facebook.com" || host === "www.facebook.com" || host === "m.facebook.com";
            const path = url.pathname.replace(/\/+$/, "");
            return allowedHost && (
              /^\/nwprogress\/posts\/[^/]+$/i.test(path) ||
              /^\/reel\/[0-9]+$/i.test(path)
            );
          } catch {
            return false;
          }
        });

        return matches.map((anchor) => {
          const ancestors = [];
          const postDomTree: Array<{
            nodeType: "element" | "text";
            tagName: string | null;
            depth: number;
            text: string;
            codePoints?: string[];
            attributes?: Record<string, string>;
            visible?: boolean;
            display?: string;
            visibility?: string;
          }> = [];
          const visited = new Set<Node>();
          const maxNodes = 700;
          const maxDepth = 14;

          function captureNode(node: Node, depth: number): void {
            if (postDomTree.length >= maxNodes || depth > maxDepth || visited.has(node)) return;
            visited.add(node);

            if (node.nodeType === Node.TEXT_NODE) {
              const value = node.textContent || "";
              if (value.trim()) {
                postDomTree.push({
                  nodeType: "text",
                  tagName: null,
                  depth,
                  text: value.slice(0, 400),
                  codePoints: [...value.slice(0, 160)].map((character) =>
                    "U+" + character.codePointAt(0)!.toString(16).toUpperCase().padStart(4, "0")
                  )
                });
              }
              return;
            }

            if (!(node instanceof HTMLElement)) return;
            const style = window.getComputedStyle(node);
            const attributes = Object.fromEntries(
              [...node.attributes].map((attribute) => [attribute.name, attribute.value.slice(0, 1000)])
            );
            const text = (node.innerText || "").trim();

            postDomTree.push({
              nodeType: "element",
              tagName: node.tagName.toLowerCase(),
              depth,
              text: text.slice(0, 400),
              attributes,
              visible: style.display !== "none" && style.visibility !== "hidden" && node.getClientRects().length > 0,
              display: style.display,
              visibility: style.visibility
            });

            for (const child of [...node.childNodes]) {
              captureNode(child, depth + 1);
              if (postDomTree.length >= maxNodes) break;
            }
          }

          captureNode(anchor, 0);
          let current: Element | null = anchor;

          for (let depth = 0; current && depth < 7; depth++, current = current.parentElement) {
            const text = (current as HTMLElement).innerText || current.textContent || "";
            const allDescendants = [...current.querySelectorAll("*")];

            const timeElements = [...current.querySelectorAll("time")].map((time) => ({
              text: (time.textContent || "").trim(),
              dateTime: time.getAttribute("datetime"),
              title: time.getAttribute("title"),
              ariaLabel: time.getAttribute("aria-label")
            }));

            const dateLikeElements = allDescendants
              .filter((element) => {
                const value = [
                  (element as HTMLElement).innerText || "",
                  element.textContent || "",
                  element.getAttribute("aria-label") || "",
                  element.getAttribute("title") || ""
                ].join(" ").replace(/\s+/g, " ").trim();

                return /\b(?:\d+\s*(?:seconds?|secs?|minutes?|mins?|hours?|hrs?|days?|weeks?|months?|years?)(?:\s+ago)?|\d+\s*[smhdw]\b|just now|yesterday|today|monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|may|june|july|august|september|october|november|december)\b/i.test(value);
              })
              .slice(0, 50)
              .map((element) => ({
                tagName: element.tagName.toLowerCase(),
                text: ((element as HTMLElement).innerText || element.textContent || "").trim().slice(0, 500),
                title: element.getAttribute("title"),
                ariaLabel: element.getAttribute("aria-label"),
                href: element instanceof HTMLAnchorElement ? element.href : null
              }));

            const descendantLinks = [...current.querySelectorAll<HTMLAnchorElement>("a[href]")]
              .slice(0, 80)
              .map((link) => ({
                text: ((link as HTMLElement).innerText || link.textContent || "").trim().slice(0, 300),
                href: link.href,
                ariaLabel: link.getAttribute("aria-label"),
                title: link.getAttribute("title")
              }));

            ancestors.push({
              tagName: current.tagName.toLowerCase(),
              role: current.getAttribute("role"),
              ariaLabel: current.getAttribute("aria-label"),
              title: current.getAttribute("title"),
              text: text.trim().slice(0, 2500),
              timeElements,
              dateLikeElements,
              descendantLinks,
              outerHtml: current.outerHTML.slice(0, 18000)
            });
          }

          return { href: anchor.href, ancestors, postDomTree };
        });
      });

      for (const candidate of candidates) {
        if (!isTargetPermalink(candidate.href)) continue;

        let canonicalUrl: string;
        try {
          canonicalUrl = normalizeFacebookUrl(candidate.href);
        } catch {
          continue;
        }

        if (discoveries.has(canonicalUrl)) continue;

        const discovery: DomDiscovery = {
          capturedAt: new Date().toISOString(),
          href: candidate.href,
          canonicalUrl,
          ancestors: candidate.ancestors,
          postDomTree: candidate.postDomTree
        };

        discoveries.set(canonicalUrl, discovery);
        const dateCandidates = candidate.ancestors.flatMap((ancestor) => [
          ...ancestor.timeElements.map((item) => item.dateTime || item.title || item.ariaLabel || item.text),
          ...ancestor.dateLikeElements.map((item) => item.ariaLabel || item.title || item.text),
          ...ancestor.descendantLinks.map((item) => item.ariaLabel || item.title || item.text)
        ]).filter(Boolean);

        console.log("\nNEW POST:", canonicalUrl);
        console.log("Date candidates:", [...new Set(dateCandidates)]);
        const separatorNodes = candidate.postDomTree.filter((node) => node.text.includes("·"));
        console.log("Captured ancestor DOM levels:", candidate.ancestors.length);
        console.log("Captured post DOM nodes:", candidate.postDomTree.length);
        console.log("Nodes containing the header separator:", separatorNodes.length);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const isNavigationRace =
        message.includes("Execution context was destroyed") ||
        message.includes("Cannot find context with specified id") ||
        message.includes("Target closed");

      // Facebook can navigate or replace its document while a scan is in flight.
      // The next polling cycle will scan the new execution context.
      if (!isNavigationRace) {
        console.error("DOM scan failed:", error);
      }
    } finally {
      scanInProgress = false;
    }
  }

  const terminal = createInterface({ input: stdin, output: stdout });

  try {
    console.log("\nDOM discovery is running. Scroll the Facebook Page normally.");
    console.log("Only matching NWP post and Reel permalinks are recorded.");
    console.log("The diagnostic now records descendant links and date-like elements, including compact relative labels such as 4h.");
    console.log("Press Enter here when you have finished scrolling. This diagnostic never publishes or changes the archive.");

    let finished = false;
    const finishPrompt = terminal.question("Waiting for you to finish... ").then(() => {
      finished = true;
    });

    while (!finished) {
      await scan();
      await new Promise((resolveDelay) => setTimeout(resolveDelay, 1200));
    }

    await finishPrompt;
    await scan();
  } finally {
    terminal.close();
    await context.close();
  }

  await mkdir(diagnosticsDirectory, { recursive: true });
  const lines = [...discoveries.values()].map((item) => JSON.stringify(item));
  await writeFile(outputPath, lines.length ? lines.join("\n") + "\n" : "", "utf8");

  console.log("\nSaved " + discoveries.size + " unique discoveries to " + outputPath + ".");
  console.log("This is diagnostic DOM evidence only; it does not modify the archive or publish anything.");
}

main().catch((error: unknown) => {
  console.error("DOM inspection failed:", error);
  process.exitCode = 1;
});
