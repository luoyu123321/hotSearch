export const platformIds = [
  "weibo",
  "douyin",
  "bilibili",
  "xiaohongshu",
  "zhihu",
  "baidu",
  "toutiao",
  "kuaishou",
  "juejin",
  "csdn",
  "ithome",
  "sspai",
  "v2ex",
  "youtube",
  "tiktok",
  "reddit",
  "hackernews",
  "github",
  "devto",
  "producthunt",
  "lobsters",
  "stackoverflow",
] as const;

export type PlatformId = (typeof platformIds)[number];
export type PlatformRegion = "china" | "global";
export type SourceStatus = "fresh" | "stale" | "unavailable";

export interface Platform {
  id: PlatformId;
  name: string;
  shortName: string;
  region: PlatformRegion;
  accent: string;
  homepage: string;
  experimental?: boolean;
}

export interface TrendItem {
  id: string;
  rank: number;
  title: string;
  description?: string;
  url: string;
  image?: string;
  hot?: number;
  hotLabel?: string;
  author?: string;
  publishedAt?: string;
}

export interface TrendBoard {
  platform: Platform;
  items: TrendItem[];
  status: SourceStatus;
  fetchedAt: string;
  source: string;
  message?: string;
}

export interface TrendsResponse {
  boards: TrendBoard[];
  generatedAt: string;
  requestedPlatforms: PlatformId[];
}

export interface SourceResult {
  items: TrendItem[];
  source: string;
}

export type SourceAdapter = () => Promise<SourceResult>;
