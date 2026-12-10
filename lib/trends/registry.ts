import { platforms } from "./platforms";
import { domesticAdapters } from "./sources/domestic";
import { globalAdapters } from "./sources/global";
import type {
  PlatformId,
  SourceAdapter,
  SourceResult,
  TrendBoard,
  TrendsResponse,
} from "./types";

const adapters: Record<PlatformId, SourceAdapter> = {
  ...domesticAdapters,
  ...globalAdapters,
} as Record<PlatformId, SourceAdapter>;

/** 仅进程内兜底：上游失败时回退最近一次成功结果，不做跨请求缓存 */
const lastSuccessful = new Map<PlatformId, { result: SourceResult; fetchedAt: string }>();

export function isPlatformId(value: string): value is PlatformId {
  return value in platforms;
}

export async function getTrendBoard(platformId: PlatformId): Promise<TrendBoard> {
  const fetchedAt = new Date().toISOString();
  try {
    const result = await adapters[platformId]();
    lastSuccessful.set(platformId, { result, fetchedAt });
    return {
      platform: platforms[platformId],
      items: result.items,
      status: "fresh",
      fetchedAt,
      source: result.source,
      message: result.items.length < 50
        ? `数据源当前提供 ${result.items.length} 条，未使用重复内容补足`
        : undefined,
    };
  } catch (error) {
    const previous = lastSuccessful.get(platformId);
    const message = error instanceof Error ? error.message : "未知上游错误";
    if (previous) {
      return {
        platform: platforms[platformId],
        items: previous.result.items,
        status: "stale",
        fetchedAt: previous.fetchedAt,
        source: previous.result.source,
        message: `实时更新失败，正在展示最近成功结果：${message}`,
      };
    }
    return {
      platform: platforms[platformId],
      items: [],
      status: "unavailable",
      fetchedAt,
      source: "暂无",
      message,
    };
  }
}

export async function getTrends(platformIds: PlatformId[]): Promise<TrendsResponse> {
  const uniqueIds = [...new Set(platformIds)];
  const boards = await Promise.all(uniqueIds.map(getTrendBoard));
  return {
    boards,
    generatedAt: new Date().toISOString(),
    requestedPlatforms: uniqueIds,
  };
}
