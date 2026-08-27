# HotScope

一个零密钥、可部署到 Vercel 的多平台热搜聚合网页。除主流社交与资讯平台外，也覆盖掘金、CSDN、IT之家、少数派、V2EX、DEV Community、Product Hunt、Lobsters、Stack Overflow 等技术社区。

## 功能

- 国内/全球榜单切换，支持平台筛选和跨榜搜索
- 每个平台最多展示 50 条真实数据，不使用重复或模拟内容补数
- 有数据的平台优先排列，榜单卡片内部可滚动查看全部条目
- 支持将常看的平台自定义置顶，顺序保存在当前浏览器
- 全球榜单支持原文/中文切换，中文翻译按需加载并缓存
- 卡片/紧凑视图、深浅色主题和浏览器本地收藏
- 平台级超时、备用来源与故障隔离
- Next.js Data Cache 10 分钟按需更新，上游失败时尽可能继续提供缓存
- 清楚展示实际条数、更新时间、来源和可用状态

## 本地运行

需要 Node.js 20.10 或更高版本。

```bash
npm install
npm run dev
```

打开 <http://localhost:3000>。

常用检查：

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

## 数据来源

- B站：优先使用公开官方接口，失败时切换公开聚合服务
- Hacker News：Firebase 官方公开 API
- Reddit：公开 JSON 接口
- 微博、抖音、知乎、百度、今日头条、快手：公开 DailyHotApi 兼容服务
- GitHub：公开 Trending 页面
- 掘金、IT之家、少数派、V2EX：公开 DailyHotApi 兼容服务
- CSDN：官方公开热榜接口
- DEV Community、Lobsters、Stack Overflow：各站公开 API
- Product Hunt：公开 Feed
- 小红书、YouTube、TikTok：公开页面实验性解析
- 全球标题翻译：MyMemory 公共翻译接口（零密钥，失败时自动保留原文）

匿名翻译额度为每天 5,000 字符，因此零密钥模式会按排名交错处理各平台，优先翻译每榜前 10 条，避免额度被前两个榜单耗尽。若在 `.env.local` 配置有效的 `MYMEMORY_CONTACT_EMAIL`，MyMemory 可将每日免费额度提高至 50,000 字符。

可通过 `DAILY_HOT_API_URL` 切换为自行部署的 DailyHotApi 兼容服务：

```bash
cp .env.example .env.local
```

公开页面和第三方聚合接口可能随时变化。小红书、YouTube、TikTok 在零密钥条件下没有稳定的官方 Top 50 接口，页面会将其标记为“实验”，不可用时不会伪造内容。各平台实际返回不足 50 条时会展示真实条数。

## 部署到 Vercel

1. 将项目推送到 GitHub 仓库。
2. 在 Vercel 选择 **Add New Project**，导入该仓库。
3. Framework Preset 选择 Next.js，保留默认 Build Command。
4. 如需自建聚合后端，在 Environment Variables 添加 `DAILY_HOT_API_URL`。
5. 点击 Deploy；后续推送到主分支会自动重新部署。

GitHub Pages 仅支持静态文件，无法运行本项目的服务端聚合路由，因此不适合作为主部署环境。

## API

获取全部平台：

```http
GET /api/trends
```

按地区或平台过滤：

```http
GET /api/trends?region=china
GET /api/trends?platforms=weibo,bilibili,reddit
```

每个榜单返回 `fresh`、`stale` 或 `unavailable` 状态。HTTP 响应启用 CDN 的 stale-while-revalidate 策略，单个平台失败不会让整个接口失败。

## 后续增强

如果需要长期稳定的历史趋势或严格保证每个平台 50 条，可增加 YouTube Data API、抖音开放平台、付费聚合服务和 Upstash Redis；这些能力需要外部账号或密钥，因此不包含在当前零密钥版本中。
