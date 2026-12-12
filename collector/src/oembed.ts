import type { ArchivePost, OEmbedRecord } from "./types.js";

interface OEmbedResponse {
  html?: unknown;
  provider_name?: unknown;
  provider_url?: unknown;
  type?: unknown;
  version?: unknown;
  width?: unknown;
  height?: unknown;
}

type FetchFunction = typeof fetch;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function getEndpoint(url: string): OEmbedRecord["endpoint"] {
  return new URL(url).pathname.startsWith("/reel/") ? "oembed_video" : "oembed_post";
}

function readString(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

async function readApiError(response: Response): Promise<string> {
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    return `Facebook oEmbed returned HTTP ${response.status}.`;
  }
  if (isRecord(payload) && isRecord(payload.error)) {
    const message = readString(payload.error.message);
    if (message) return message;
  }
  return `Facebook oEmbed returned HTTP ${response.status}.`;
}

export function parseOEmbedRecord(value: unknown, lineNumber: number): OEmbedRecord {
  if (!isRecord(value)) throw new Error(`oEmbed archive line ${lineNumber} must contain a JSON object.`);
  const { url, status, endpoint, resolvedAt, html, providerName, providerUrl, embedType, version, width, height, error } = value;

  if (
    typeof url !== "string" ||
    (status !== "resolved" && status !== "failed") ||
    (endpoint !== "oembed_post" && endpoint !== "oembed_video") ||
    typeof resolvedAt !== "string" ||
    !(html === null || typeof html === "string") ||
    !(providerName === null || typeof providerName === "string") ||
    !(providerUrl === null || typeof providerUrl === "string") ||
    !(embedType === null || typeof embedType === "string") ||
    !(version === null || typeof version === "string") ||
    !(width === null || (typeof width === "number" && Number.isFinite(width))) ||
    !(height === null || (typeof height === "number" && Number.isFinite(height))) ||
    !(error === null || typeof error === "string")
  ) throw new Error(`oEmbed archive line ${lineNumber} has an invalid record shape.`);

  return { url, status, endpoint, resolvedAt, html, providerName, providerUrl, embedType, version, width, height, error };
}

export async function resolveOEmbed(
  posts: Iterable<ArchivePost>,
  existing: Map<string, OEmbedRecord>,
  fetcher: FetchFunction = fetch
): Promise<Map<string, OEmbedRecord>> {
  const records = new Map(existing);

  for (const post of posts) {
    if (records.get(post.url)?.status === "resolved") continue;

    const endpoint = getEndpoint(post.url);
    const requestUrl = new URL(`https://graph.facebook.com/v27.0/${endpoint}`);
    requestUrl.searchParams.set("url", post.url);
    requestUrl.searchParams.set("omitscript", "true");
    const resolvedAt = new Date().toISOString();

    try {
      const response = await fetcher(requestUrl, { headers: { accept: "application/json" } });
      if (!response.ok) throw new Error(await readApiError(response));

      const payload: unknown = await response.json();
      if (!isRecord(payload) || typeof payload.html !== "string") {
        throw new Error("Facebook oEmbed returned an unexpected response.");
      }
      const data = payload as OEmbedResponse;
      records.set(post.url, {
        url: post.url, status: "resolved", endpoint, resolvedAt,
        html: data.html as string,
        providerName: readString(data.provider_name),
        providerUrl: readString(data.provider_url),
        embedType: readString(data.type),
        version: readString(data.version),
        width: typeof data.width === "number" ? data.width : null,
        height: typeof data.height === "number" ? data.height : null,
        error: null
      });
    } catch (error) {
      records.set(post.url, {
        url: post.url, status: "failed", endpoint, resolvedAt,
        html: null, providerName: null, providerUrl: null,
        embedType: null, version: null, width: null, height: null,
        error: error instanceof Error ? error.message : String(error)
      });
    }
  }
  return records;
}
