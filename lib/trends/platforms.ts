import type { Platform, PlatformId } from "./types";

export const platforms: Record<PlatformId, Platform> = {
  weibo: {
    id: "weibo", name: "微博热搜", shortName: "微博", region: "china",
    accent: "#ff8200", homepage: "https://s.weibo.com/top/summary",
  },
  douyin: {
    id: "douyin", name: "抖音热点", shortName: "抖音", region: "china",
    accent: "#161823", homepage: "https://www.douyin.com/hot",
  },
  bilibili: {
    id: "bilibili", name: "B站热门", shortName: "B站", region: "china",
    accent: "#00aeec", homepage: "https://www.bilibili.com/v/popular/rank/all",
  },
  xiaohongshu: {
    id: "xiaohongshu", name: "小红书热榜", shortName: "小红书", region: "china",
    accent: "#ff2442", homepage: "https://www.xiaohongshu.com/explore", experimental: true,
  },
  zhihu: {
    id: "zhihu", name: "知乎热榜", shortName: "知乎", region: "china",
    accent: "#1772f6", homepage: "https://www.zhihu.com/hot",
  },
  baidu: {
    id: "baidu", name: "百度热搜", shortName: "百度", region: "china",
    accent: "#315efb", homepage: "https://top.baidu.com/board?tab=realtime",
  },
  toutiao: {
    id: "toutiao", name: "头条热榜", shortName: "头条", region: "china",
    accent: "#f04142", homepage: "https://www.toutiao.com/hot-event/hot-board/",
  },
  kuaishou: {
    id: "kuaishou", name: "快手热榜", shortName: "快手", region: "china",
    accent: "#ff4906", homepage: "https://www.kuaishou.com/brilliant",
  },
  juejin: {
    id: "juejin", name: "掘金热榜", shortName: "掘金", region: "china",
    accent: "#1e80ff", homepage: "https://juejin.cn/hot/articles",
  },
  csdn: {
    id: "csdn", name: "CSDN 热榜", shortName: "CSDN", region: "china",
    accent: "#fc5531", homepage: "https://blog.csdn.net/rank/list",
  },
  ithome: {
    id: "ithome", name: "IT之家资讯", shortName: "IT之家", region: "china",
    accent: "#d22222", homepage: "https://www.ithome.com/",
  },
  sspai: {
    id: "sspai", name: "少数派热榜", shortName: "少数派", region: "china",
    accent: "#d71a1b", homepage: "https://sspai.com/",
  },
  v2ex: {
    id: "v2ex", name: "V2EX 热议", shortName: "V2EX", region: "china",
    accent: "#778087", homepage: "https://www.v2ex.com/?tab=hot",
  },
  youtube: {
    id: "youtube", name: "YouTube 热门", shortName: "YouTube", region: "global",
    accent: "#ff0033", homepage: "https://www.youtube.com/feed/trending", experimental: true,
  },
  tiktok: {
    id: "tiktok", name: "TikTok 热门", shortName: "TikTok", region: "global",
    accent: "#25f4ee", homepage: "https://www.tiktok.com/explore", experimental: true,
  },
  reddit: {
    id: "reddit", name: "Reddit 热门", shortName: "Reddit", region: "global",
    accent: "#ff4500", homepage: "https://www.reddit.com/r/popular/",
  },
  hackernews: {
    id: "hackernews", name: "Hacker News", shortName: "Hacker News", region: "global",
    accent: "#ff6600", homepage: "https://news.ycombinator.com/",
  },
  github: {
    id: "github", name: "GitHub Trending", shortName: "GitHub", region: "global",
    accent: "#24292f", homepage: "https://github.com/trending",
  },
  devto: {
    id: "devto", name: "DEV Community", shortName: "DEV", region: "global",
    accent: "#3b49df", homepage: "https://dev.to/top/week",
  },
  producthunt: {
    id: "producthunt", name: "Product Hunt", shortName: "Product Hunt", region: "global",
    accent: "#da552f", homepage: "https://www.producthunt.com/",
  },
  lobsters: {
    id: "lobsters", name: "Lobsters 热门", shortName: "Lobsters", region: "global",
    accent: "#ac130d", homepage: "https://lobste.rs/hottest",
  },
  stackoverflow: {
    id: "stackoverflow", name: "Stack Overflow", shortName: "Stack Overflow", region: "global",
    accent: "#f48024", homepage: "https://stackoverflow.com/questions?tab=hot",
  },
};

export const defaultPlatformIds = Object.keys(platforms) as PlatformId[];
