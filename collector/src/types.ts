export interface ArchivePost {
  url: string;
  description: string | null;
  publishedDate: string | null;
  publishedAt?: string | null;
  addedAt: string;
  source: "manual" | "fbtool";
}

export interface OEmbedRecord {
  url: string;
  status: "resolved" | "failed";
  endpoint: "oembed_post" | "oembed_video";
  resolvedAt: string;
  html: string | null;
  providerName: string | null;
  providerUrl: string | null;
  embedType: string | null;
  version: string | null;
  width: number | null;
  height: number | null;
  error: string | null;
}
