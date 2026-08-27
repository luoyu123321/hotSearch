import type { SourceAdapter } from "../types";
import { normalizeDaily } from "./domestic";
import {
  asNumber,
  asRecord,
  asText,
  decodeHtml,
  fetchWithTimeout,
  firstSuccessful,
  uniqueAndRank,
} from "./shared";

async function fetchReddit() {
  const urls = [
    "https://www.reddit.com/r/popular/hot.json?raw_json=1&limit=50",
    "https://www.reddit.com/hot.json?raw_json=1&limit=50",
  ];
  return firstSuccessful(
    urls.map((url) => async () => {
      const root = asRecord(await (await fetchWithTimeout(url)).json());
      const data = asRecord(root?.data);
      const children = Array.isArray(data?.children) ? data.children : [];
      const items = uniqueAndRank(children.flatMap((child) => {
        const item = asRecord(asRecord(child)?.data);
        const title = asText(item?.title);
        const permalink = asText(item?.permalink);
        if (!item || !title || !permalink) return [];
        return [{
          id: asText(item.id) ?? permalink,
          title,
          description: asText(item.selftext)?.slice(0, 240),
          url: `https://www.reddit.com${permalink}`,
          image: asText(item.thumbnail)?.startsWith("http") ? asText(item.thumbnail) : undefined,
          hot: asNumber(item.score),
          hotLabel: `${asNumber(item.score)?.toLocaleString("en-US") ?? 0} pts`,
          author: asText(item.subreddit_name_prefixed),
          publishedAt: asNumber(item.created_utc)
            ? new Date(Number(item.created_utc) * 1000).toISOString()
            : undefined,
        }];
      }));
      return { items, source: "Reddit public JSON" };
    }),
    (result) => result.items.length > 0,
  );
}

async function fetchHackerNews() {
  const ids = await (await fetchWithTimeout(
    "https://hacker-news.firebaseio.com/v0/topstories.json",
  )).json() as unknown;
  if (!Array.isArray(ids)) throw new Error("Hacker News 排行响应异常");
  const stories = await Promise.all(
    ids.slice(0, 50).map(async (id) => {
      try {
        return asRecord(await (await fetchWithTimeout(
          `https://hacker-news.firebaseio.com/v0/item/${id}.json`,
        )).json());
      } catch {
        return null;
      }
    }),
  );
  const items = uniqueAndRank(stories.flatMap((item) => {
    const id = asNumber(item?.id);
    const title = asText(item?.title);
    if (!id || !title) return [];
    return [{
      id: String(id),
      title,
      url: asText(item?.url) ?? `https://news.ycombinator.com/item?id=${id}`,
      hot: asNumber(item?.score),
      hotLabel: `${asNumber(item?.score) ?? 0} points`,
      author: asText(item?.by),
      publishedAt: asNumber(item?.time)
        ? new Date(Number(item?.time) * 1000).toISOString()
        : undefined,
    }];
  }));
  if (!items.length) throw new Error("Hacker News 暂无可用条目");
  return { items, source: "Hacker News Firebase API" };
}

async function fetchGitHubTrending() {
  const html = await (await fetchWithTimeout("https://github.com/trending?since=daily", {
    headers: { Accept: "text/html" },
  })).text();
  const articles = html.match(/<article[\s\S]*?<\/article>/g) ?? [];
  const items = uniqueAndRank(articles.flatMap((article) => {
    const repoMatch = article.match(/href="\/([^"/]+\/[^"/]+)"/);
    if (!repoMatch) return [];
    const repo = decodeHtml(repoMatch[1]);
    const description = article.match(/<p[^>]*>([\s\S]*?)<\/p>/)?.[1]
      .replace(/<[^>]+>/g, " ");
    const starsText = article.match(/href="\/[^"]+\/stargazers"[\s\S]*?<\/svg>\s*([\d,]+)/)?.[1];
    return [{
      id: repo,
      title: repo,
      description: description ? decodeHtml(description) : undefined,
      url: `https://github.com/${repo}`,
      hot: starsText ? Number(starsText.replace(/,/g, "")) : undefined,
      hotLabel: starsText ? `${starsText} stars` : undefined,
    }];
  }));
  if (!items.length) throw new Error("GitHub Trending 页面结构已变化");
  return { items, source: "github.com/trending" };
}

async function fetchGitHubAggregator() {
  const bases = [
    process.env.DAILY_HOT_API_URL?.replace(/\/$/, ""),
    "https://api-hot.imsyy.top",
    "https://api-hot.thlu.vip",
  ].filter((base, index, all): base is string => Boolean(base) && all.indexOf(base) === index);
  return firstSuccessful(
    bases.map((base) => async () => {
      const payload: unknown = await (await fetchWithTimeout(`${base}/github`)).json();
      return { items: normalizeDaily(payload, "github"), source: new URL(base).hostname };
    }),
    (result) => result.items.length > 0,
  );
}

async function fetchYouTubePublic() {
  const html = await (await fetchWithTimeout(
    "https://www.youtube.com/feed/trending?hl=en&gl=US",
    { headers: { Accept: "text/html", "Accept-Language": "en-US,en;q=0.8" } },
  )).text();
  const matches = [...html.matchAll(
    /"videoId":"([^"]+)"[\s\S]{0,1800}?"title":\{"runs":\[\{"text":"((?:\\.|[^"])*)"/g,
  )];
  const items = uniqueAndRank(matches.map((match) => ({
    id: match[1],
    title: decodeHtml(match[2].replace(/\\"/g, "\"").replace(/\\u0026/g, "&")),
    url: `https://www.youtube.com/watch?v=${match[1]}`,
  })));
  if (!items.length) throw new Error("YouTube 未提供可解析的公开热门列表");
  return { items, source: "YouTube 公开页面（实验性）" };
}

async function fetchTikTokPublic() {
  const html = await (await fetchWithTimeout(
    "https://ads.tiktok.com/business/creativecenter/inspiration/popular/hashtag/pc/en?period=7",
    { headers: { Accept: "text/html", "Accept-Language": "en-US,en;q=0.8" } },
  )).text();
  const names = [...html.matchAll(/"hashtagName":"((?:\\.|[^"])*)"/g)];
  const items = uniqueAndRank(names.map((match) => {
    const title = decodeHtml(match[1].replace(/\\"/g, "\""));
    return {
      id: title,
      title: `#${title}`,
      url: `https://www.tiktok.com/tag/${encodeURIComponent(title)}`,
    };
  }));
  if (!items.length) throw new Error("TikTok Creative Center 暂无可解析数据");
  return { items, source: "TikTok Creative Center（实验性）" };
}

async function fetchDevTo() {
  const response = await fetchWithTimeout("https://dev.to/api/articles?top=7&per_page=50");
  const rawItems = await response.json() as unknown;
  const items = uniqueAndRank((Array.isArray(rawItems) ? rawItems : []).flatMap((raw) => {
    const item = asRecord(raw);
    const title = asText(item?.title);
    const url = asText(item?.url);
    if (!item || !title || !url) return [];
    return [{
      id: asText(item.id) ?? url,
      title,
      description: asText(item.description),
      url,
      image: asText(item.cover_image) ?? asText(item.social_image),
      hot: asNumber(item.public_reactions_count),
      hotLabel: `${asNumber(item.public_reactions_count) ?? 0} reactions`,
      author: asText(asRecord(item.user)?.name),
      publishedAt: asText(item.published_at),
    }];
  }));
  if (!items.length) throw new Error("DEV Community 暂无热门文章");
  return { items, source: "DEV Community API" };
}

async function fetchLobsters() {
  const response = await fetchWithTimeout("https://lobste.rs/hottest.json");
  const rawItems = await response.json() as unknown;
  const items = uniqueAndRank((Array.isArray(rawItems) ? rawItems : []).flatMap((raw) => {
    const item = asRecord(raw);
    const title = asText(item?.title);
    const shortId = asText(item?.short_id);
    if (!item || !title || !shortId) return [];
    const submitter = asRecord(item.submitter_user);
    return [{
      id: shortId,
      title,
      description: Array.isArray(item.tags) ? item.tags.join(" · ") : undefined,
      url: asText(item.url) ?? `https://lobste.rs/s/${shortId}`,
      hot: asNumber(item.score),
      hotLabel: `${asNumber(item.score) ?? 0} points`,
      author: asText(submitter?.username),
      publishedAt: asText(item.created_at),
    }];
  }));
  if (!items.length) throw new Error("Lobsters 暂无热门内容");
  return { items, source: "Lobsters public JSON" };
}

async function fetchStackOverflow() {
  const response = await fetchWithTimeout(
    "https://api.stackexchange.com/2.3/questions?pagesize=50&order=desc&sort=hot&site=stackoverflow",
  );
  const root = asRecord(await response.json());
  const rawItems = Array.isArray(root?.items) ? root.items : [];
  const items = uniqueAndRank(rawItems.flatMap((raw) => {
    const item = asRecord(raw);
    const title = asText(item?.title);
    const url = asText(item?.link);
    if (!item || !title || !url) return [];
    const owner = asRecord(item.owner);
    return [{
      id: asText(item.question_id) ?? url,
      title: decodeHtml(title),
      description: Array.isArray(item.tags) ? item.tags.join(" · ") : undefined,
      url,
      hot: asNumber(item.score),
      hotLabel: `${asNumber(item.score) ?? 0} votes`,
      author: asText(owner?.display_name),
      publishedAt: asNumber(item.creation_date)
        ? new Date(Number(item.creation_date) * 1000).toISOString()
        : undefined,
    }];
  }));
  if (!items.length) throw new Error("Stack Overflow 暂无热门问题");
  return { items, source: "Stack Exchange API" };
}

function xmlTag(block: string, name: string) {
  const match = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${name}>`, "i"));
  return match?.[1]
    .replace(/^<!\[CDATA\[|\]\]>$/g, "")
    .replace(/<[^>]+>/g, " ")
    .trim();
}

async function fetchProductHunt() {
  const response = await fetchWithTimeout("https://www.producthunt.com/feed", {
    headers: { Accept: "application/atom+xml,application/rss+xml,text/xml" },
  });
  const xml = await response.text();
  const entries = xml.match(/<(?:entry|item)>[\s\S]*?<\/(?:entry|item)>/gi) ?? [];
  const items = uniqueAndRank(entries.flatMap((entry, index) => {
    const title = xmlTag(entry, "title");
    const href = entry.match(/<link[^>]+href=["']([^"']+)["']/i)?.[1] ?? xmlTag(entry, "link");
    if (!title || !href) return [];
    return [{
      id: xmlTag(entry, "id") ?? `producthunt-${index}-${title}`,
      title: decodeHtml(title),
      description: xmlTag(entry, "content") ?? xmlTag(entry, "description"),
      url: decodeHtml(href),
      author: xmlTag(entry, "name") ?? xmlTag(entry, "author"),
      publishedAt: xmlTag(entry, "published") ?? xmlTag(entry, "pubDate"),
    }];
  }));
  if (!items.length) throw new Error("Product Hunt Feed 暂无可解析产品");
  return { items, source: "Product Hunt Feed" };
}

export const globalAdapters: Partial<Record<string, SourceAdapter>> = {
  youtube: fetchYouTubePublic,
  tiktok: fetchTikTokPublic,
  reddit: fetchReddit,
  hackernews: fetchHackerNews,
  github: () => firstSuccessful(
    [fetchGitHubTrending, fetchGitHubAggregator],
    (result) => result.items.length > 0,
  ),
  devto: fetchDevTo,
  producthunt: fetchProductHunt,
  lobsters: fetchLobsters,
  stackoverflow: fetchStackOverflow,
};
