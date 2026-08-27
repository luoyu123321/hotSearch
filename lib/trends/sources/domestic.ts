import { platforms } from "../platforms";
import type { PlatformId, SourceAdapter, TrendItem } from "../types";
import {
  asNumber,
  asRecord,
  asText,
  decodeHtml,
  fetchWithTimeout,
  firstSuccessful,
  uniqueAndRank,
} from "./shared";

const dailyRoutes: Partial<Record<PlatformId, string>> = {
  weibo: "weibo",
  douyin: "douyin",
  bilibili: "bilibili",
  zhihu: "zhihu",
  baidu: "baidu",
  toutiao: "toutiao",
  kuaishou: "kuaishou",
  juejin: "juejin",
  csdn: "csdn",
  ithome: "ithome",
  sspai: "sspai",
  v2ex: "v2ex",
};

export function normalizeDaily(payload: unknown, platformId: PlatformId): TrendItem[] {
  const root = asRecord(payload);
  const rawItems = Array.isArray(root?.data)
    ? root.data
    : Array.isArray(root?.result)
      ? root.result
      : Array.isArray(payload)
        ? payload
        : [];

  return uniqueAndRank(rawItems.flatMap((raw, index) => {
    const item = asRecord(raw);
    const title = asText(item?.title) ?? asText(item?.name) ?? asText(item?.word);
    if (!item || !title) return [];
    const url = asText(item.url)
      ?? asText(item.mobileUrl)
      ?? asText(item.link)
      ?? `${platforms[platformId].homepage}`;
    const hot = asNumber(item.hot) ?? asNumber(item.hotValue) ?? asNumber(item.view);
    return [{
      id: asText(item.id) ?? `${platformId}-${index}-${title}`,
      title: decodeHtml(title),
      description: asText(item.desc) ?? asText(item.description),
      url,
      image: asText(item.cover) ?? asText(item.pic) ?? asText(item.image),
      hot,
      hotLabel: asText(item.hot) ?? asText(item.hotValue),
      author: asText(item.author) ?? asText(asRecord(item.owner)?.name),
      publishedAt: asText(item.timestamp) ?? asText(item.time),
    }];
  }));
}

async function fetchDailyHot(platformId: PlatformId): Promise<{ items: TrendItem[]; source: string }> {
  const route = dailyRoutes[platformId];
  if (!route) throw new Error("暂无公开聚合路由");
  const configured = process.env.DAILY_HOT_API_URL?.replace(/\/$/, "");
  const bases = [
    configured,
    "https://api-hot.imsyy.top",
    "https://api-hot.thlu.vip",
  ].filter((base, index, all): base is string => Boolean(base) && all.indexOf(base) === index);

  return firstSuccessful(
    bases.map((base) => async () => {
      const response = await fetchWithTimeout(`${base}/${route}`);
      const payload: unknown = await response.json();
      return { items: normalizeDaily(payload, platformId), source: new URL(base).hostname };
    }),
    (result) => result.items.length > 0,
  );
}

async function fetchBilibiliOfficial() {
  const response = await fetchWithTimeout(
    "https://api.bilibili.com/x/web-interface/popular?pn=1&ps=50",
  );
  const root = asRecord(await response.json());
  const data = asRecord(root?.data);
  const list = Array.isArray(data?.list) ? data.list : [];
  const items = uniqueAndRank(list.flatMap((raw) => {
    const item = asRecord(raw);
    const title = asText(item?.title);
    const bvid = asText(item?.bvid);
    if (!item || !title || !bvid) return [];
    const owner = asRecord(item.owner);
    const stat = asRecord(item.stat);
    return [{
      id: bvid,
      title,
      description: asText(item.desc),
      url: `https://www.bilibili.com/video/${bvid}`,
      image: asText(item.pic),
      hot: asNumber(stat?.view),
      hotLabel: asNumber(stat?.view)?.toLocaleString("zh-CN"),
      author: asText(owner?.name),
      publishedAt: asNumber(item.pubdate)
        ? new Date(Number(item.pubdate) * 1000).toISOString()
        : undefined,
    }];
  }));
  if (!items.length) throw new Error(`B站官方接口未返回数据（${indexForLog(list)}）`);
  return { items, source: "api.bilibili.com" };
}

function indexForLog(value: unknown[]) {
  return `${value.length} records`;
}

async function fetchWeiboOfficial() {
  const response = await fetchWithTimeout("https://weibo.com/ajax/side/hotSearch", {
    headers: { Referer: "https://weibo.com/" },
  });
  const root = asRecord(await response.json());
  const data = asRecord(root?.data);
  const realtime = Array.isArray(data?.realtime) ? data.realtime : [];
  const items = uniqueAndRank(realtime.flatMap((raw, index) => {
    const item = asRecord(raw);
    const title = asText(item?.word) ?? asText(item?.note);
    if (!item || !title) return [];
    return [{
      id: asText(item.mid) ?? `weibo-${index}-${title}`,
      title,
      url: `https://s.weibo.com/weibo?q=${encodeURIComponent(asText(item.word_scheme) ?? title)}`,
      hot: asNumber(item.num),
      hotLabel: asNumber(item.num)?.toLocaleString("zh-CN"),
    }];
  }));
  if (!items.length) throw new Error("微博公开接口未返回热搜");
  return { items, source: "weibo.com 公开接口" };
}

async function fetchDouyinOfficial() {
  const response = await fetchWithTimeout("https://www.douyin.com/aweme/v1/web/hot/search/list/", {
    headers: { Referer: "https://www.douyin.com/hot" },
  });
  const root = asRecord(await response.json());
  const data = asRecord(root?.data);
  const words = Array.isArray(data?.word_list) ? data.word_list : [];
  const items = uniqueAndRank(words.flatMap((raw, index) => {
    const item = asRecord(raw);
    const title = asText(item?.word);
    if (!item || !title) return [];
    const cover = asRecord(item.word_cover);
    const coverUrls = Array.isArray(cover?.url_list) ? cover.url_list : [];
    return [{
      id: asText(item.sentence_id) ?? `douyin-${index}-${title}`,
      title,
      url: `https://www.douyin.com/search/${encodeURIComponent(title)}?type=general`,
      image: asText(coverUrls[0]),
      hot: asNumber(item.hot_value),
      hotLabel: asNumber(item.hot_value)?.toLocaleString("zh-CN"),
      publishedAt: asNumber(item.event_time)
        ? new Date(Number(item.event_time) * 1000).toISOString()
        : undefined,
    }];
  }));
  if (!items.length) throw new Error("抖音公开接口未返回热点");
  return { items, source: "douyin.com 公开接口" };
}

async function fetchBaiduOfficial() {
  const response = await fetchWithTimeout(
    "https://top.baidu.com/api/board?platform=wise&tab=realtime",
    { headers: { Referer: "https://top.baidu.com/board?tab=realtime" } },
  );
  const root = asRecord(await response.json());
  const data = asRecord(root?.data);
  const cards = Array.isArray(data?.cards) ? data.cards : [];
  const rawItems = cards.flatMap((card) => {
    const groups = asRecord(card)?.content;
    if (!Array.isArray(groups)) return [];
    return groups.flatMap((group) => {
      const content = asRecord(group)?.content;
      return Array.isArray(content) ? content : [];
    });
  });
  const items = uniqueAndRank(rawItems.flatMap((raw, index) => {
    const item = asRecord(raw);
    const title = asText(item?.word);
    if (!item || !title) return [];
    return [{
      id: `baidu-${index}-${title}`,
      title,
      description: asText(item.desc),
      url: asText(item.url) ?? `https://www.baidu.com/s?wd=${encodeURIComponent(title)}`,
      image: asText(item.img),
      hot: asNumber(item.hotScore),
      hotLabel: asText(item.hotScore),
    }];
  }));
  if (!items.length) throw new Error("百度公开接口未返回热搜");
  return { items, source: "top.baidu.com 公开接口" };
}

async function fetchCsdnOfficial() {
  const response = await fetchWithTimeout(
    "https://blog.csdn.net/phoenix/web/blog/hotRank?page=0&pageSize=50&type=",
    { headers: { Referer: "https://blog.csdn.net/rank/list" } },
  );
  const root = asRecord(await response.json());
  const rawItems = Array.isArray(root?.data) ? root.data : [];
  const items = uniqueAndRank(rawItems.flatMap((raw, index) => {
    const item = asRecord(raw);
    const title = asText(item?.articleTitle);
    if (!item || !title) return [];
    const pictures = Array.isArray(item.picList) ? item.picList : [];
    return [{
      id: asText(item.productId) ?? `csdn-${index}-${title}`,
      title,
      url: asText(item.articleDetailUrl) ?? platforms.csdn.homepage,
      image: asText(pictures[0]),
      hot: asNumber(item.hotRankScore) ?? asNumber(item.viewCount),
      hotLabel: asText(item.pcHotRankScore),
      author: asText(item.nickName),
    }];
  }));
  if (!items.length) throw new Error("CSDN 公开接口未返回热榜");
  return { items, source: "blog.csdn.net 公开接口" };
}

function readXmlTag(block: string, name: string) {
  const match = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}>`, "i"));
  return match?.[1]
    .replace(/^<!\[CDATA\[|\]\]>$/g, "")
    .replace(/<[^>]+>/g, " ")
    .trim();
}

async function fetchIthomeRss() {
  const response = await fetchWithTimeout("https://www.ithome.com/rss/", {
    headers: { Accept: "application/rss+xml,text/xml" },
  });
  const xml = await response.text();
  const entries = xml.match(/<item>[\s\S]*?<\/item>/gi) ?? [];
  const items = uniqueAndRank(entries.flatMap((entry, index) => {
    const title = readXmlTag(entry, "title");
    const url = readXmlTag(entry, "link");
    if (!title || !url) return [];
    return [{
      id: readXmlTag(entry, "guid") ?? `ithome-${index}-${title}`,
      title: decodeHtml(title),
      description: readXmlTag(entry, "description"),
      url: decodeHtml(url),
      publishedAt: readXmlTag(entry, "pubDate"),
    }];
  }));
  if (!items.length) throw new Error("IT之家 RSS 暂无内容");
  return { items, source: "IT之家 RSS" };
}

async function fetchXiaohongshuPublic() {
  const response = await fetchWithTimeout("https://www.xiaohongshu.com/explore", {
    headers: { Accept: "text/html" },
  });
  const html = await response.text();
  const matches = [...html.matchAll(/"noteId":"([^"]+)"[\s\S]{0,1200}?"displayTitle":"([^"]+)"/g)];
  const items = uniqueAndRank(matches.map((match) => ({
    id: match[1],
    title: decodeHtml(match[2].replace(/\\"/g, "\"")),
    url: `https://www.xiaohongshu.com/explore/${match[1]}`,
  })));
  if (!items.length) throw new Error("公开页面未暴露可解析的榜单数据");
  return { items, source: "xiaohongshu.com（实验性）" };
}

export const domesticAdapters: Partial<Record<PlatformId, SourceAdapter>> = {
  weibo: () => firstSuccessful(
    [fetchWeiboOfficial, () => fetchDailyHot("weibo")],
    (result) => result.items.length > 0,
  ),
  douyin: () => firstSuccessful(
    [fetchDouyinOfficial, () => fetchDailyHot("douyin")],
    (result) => result.items.length > 0,
  ),
  bilibili: () => firstSuccessful(
    [fetchBilibiliOfficial, () => fetchDailyHot("bilibili")],
    (result) => result.items.length > 0,
  ),
  xiaohongshu: fetchXiaohongshuPublic,
  zhihu: () => fetchDailyHot("zhihu"),
  baidu: () => firstSuccessful(
    [fetchBaiduOfficial, () => fetchDailyHot("baidu")],
    (result) => result.items.length > 0,
  ),
  toutiao: () => fetchDailyHot("toutiao"),
  kuaishou: () => fetchDailyHot("kuaishou"),
  juejin: () => fetchDailyHot("juejin"),
  csdn: () => firstSuccessful(
    [fetchCsdnOfficial, () => fetchDailyHot("csdn")],
    (result) => result.items.length > 0,
  ),
  ithome: () => firstSuccessful(
    [fetchIthomeRss, () => fetchDailyHot("ithome")],
    (result) => result.items.length > 0,
  ),
  sspai: () => fetchDailyHot("sspai"),
  v2ex: () => fetchDailyHot("v2ex"),
};
