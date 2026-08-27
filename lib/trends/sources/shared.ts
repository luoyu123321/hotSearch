import type { TrendItem } from "../types";

export const MAX_ITEMS = 50;
export const REQUEST_TIMEOUT_MS = 8_000;

export function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

export function asText(value: unknown): string | undefined {
  if (typeof value === "string" && value.trim()) return value.trim();
  if (typeof value === "number") return String(value);
  return undefined;
}

export function asNumber(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string") {
    const parsed = Number(value.replace(/[^\d.]/g, ""));
    if (Number.isFinite(parsed)) return parsed;
  }
  return undefined;
}

export function decodeHtml(value: string): string {
  return value
    .replace(/\\u0026/g, "&")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, "\"")
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

export function uniqueAndRank(items: Omit<TrendItem, "rank">[]): TrendItem[] {
  const seen = new Set<string>();
  const result: TrendItem[] = [];
  for (const item of items) {
    const key = `${item.url}|${item.title}`.toLocaleLowerCase();
    if (!item.title || seen.has(key)) continue;
    seen.add(key);
    result.push({ ...item, rank: result.length + 1 });
    if (result.length === MAX_ITEMS) break;
  }
  return result;
}

export async function fetchWithTimeout(
  url: string,
  init: RequestInit & { next?: { revalidate?: number } } = {},
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      ...init,
      headers: {
        Accept: "application/json,text/html;q=0.9,*/*;q=0.8",
        "User-Agent": "HotScope/1.0 (+https://vercel.app; public trends reader)",
        ...init.headers,
      },
      signal: controller.signal,
      next: { revalidate: 600, ...init.next },
    });
    if (!response.ok) throw new Error(`上游返回 HTTP ${response.status}`);
    return response;
  } finally {
    clearTimeout(timer);
  }
}

export async function firstSuccessful<T>(
  tasks: Array<() => Promise<T>>,
  validate: (value: T) => boolean = () => true,
): Promise<T> {
  const errors: string[] = [];
  for (const task of tasks) {
    try {
      const value = await task();
      if (validate(value)) return value;
      errors.push("数据为空");
    } catch (error) {
      errors.push(error instanceof Error ? error.message : "未知错误");
    }
  }
  throw new Error(errors.at(-1) ?? "所有数据源均不可用");
}
