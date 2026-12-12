export interface ArchivePost {
  url: string;
  description: string | null;
  publishedDate: string | null;
  addedAt: string;
  source: "manual";
}

export interface OEmbedRecord {
  url: string;
  status: "resolved" | "failed";
  endpoint: "oembed_post" | "oembed_video";
  resolvedAt: string;
  html: string | null;
  providerName: string | null;
  providerUrl: string | null;
  authorName: string | null;
  error: string | null;
}
