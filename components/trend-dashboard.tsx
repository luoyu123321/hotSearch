"use client";

import {
  AlertTriangle,
  Clock3,
  ExternalLink,
  Flame,
  Globe2,
  Grid2X2,
  Languages,
  List,
  Moon,
  Pin,
  RefreshCw,
  Search,
  Star,
  Sun,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { platforms } from "@/lib/trends/platforms";
import type {
  PlatformId,
  PlatformRegion,
  TrendBoard,
  TrendItem,
  TrendsResponse,
} from "@/lib/trends/types";

type ViewMode = "cards" | "compact";
type PlatformFilter = PlatformId | "all";
type LanguageMode = "original" | "zh";

const FAVORITES_KEY = "hotscope:favorites";
const PINNED_KEY = "hotscope:pinned-platforms";
const THEME_KEY = "hotscope:theme";
const TRANSLATION_ITEMS_PER_BOARD = 10;

function itemKey(platform: PlatformId, item: TrendItem) {
  return `${platform}:${item.id}`;
}

function formatHeat(item: TrendItem) {
  if (item.hotLabel) return item.hotLabel;
  if (!item.hot) return null;
  return new Intl.NumberFormat("zh-CN", { notation: "compact", maximumFractionDigits: 1 })
    .format(item.hot);
}

function formatTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "刚刚更新";
  return new Intl.DateTimeFormat("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    month: "short",
    day: "numeric",
  }).format(date);
}

export function TrendDashboard() {
  const [response, setResponse] = useState<TrendsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [region, setRegion] = useState<PlatformRegion>("china");
  const [selected, setSelected] = useState<PlatformFilter>("all");
  const [view, setView] = useState<ViewMode>("cards");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const [pinnedPlatforms, setPinnedPlatforms] = useState<Set<PlatformId>>(new Set());
  const [dark, setDark] = useState(false);
  const [languageMode, setLanguageMode] = useState<LanguageMode>("original");
  const [translations, setTranslations] = useState<Record<string, string>>({});
  const [translating, setTranslating] = useState(false);
  const [translationProgress, setTranslationProgress] = useState({ done: 0, total: 0 });
  const [translationMessage, setTranslationMessage] = useState<string | null>(null);

  const loadTrends = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const result = await fetch(`/api/trends${manual ? `?refresh=${Date.now()}` : ""}`);
      if (!result.ok) throw new Error(`数据接口返回 ${result.status}`);
      setResponse(await result.json() as TrendsResponse);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "加载失败，请稍后重试");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const storedFavorites = localStorage.getItem(FAVORITES_KEY);
    const storedPinned = localStorage.getItem(PINNED_KEY);
    let savedFavorites: string[] = [];
    let savedPinned: PlatformId[] = [];
    if (storedFavorites) {
      try {
        savedFavorites = JSON.parse(storedFavorites) as string[];
      } catch {
        localStorage.removeItem(FAVORITES_KEY);
      }
    }
    if (storedPinned) {
      try {
        savedPinned = (JSON.parse(storedPinned) as PlatformId[])
          .filter((id) => id in platforms);
      } catch {
        localStorage.removeItem(PINNED_KEY);
      }
    }
    const shouldUseDark = localStorage.getItem(THEME_KEY) === "dark"
      || (!localStorage.getItem(THEME_KEY) && matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.dataset.theme = shouldUseDark ? "dark" : "light";
    const hydrationTimer = window.setTimeout(() => {
      setFavorites(new Set(savedFavorites));
      setPinnedPlatforms(new Set(savedPinned));
      setDark(shouldUseDark);
      void loadTrends();
    }, 0);
    return () => window.clearTimeout(hydrationTimer);
  }, [loadTrends]);

  const toggleTheme = () => {
    const next = !dark;
    setDark(next);
    document.documentElement.dataset.theme = next ? "dark" : "light";
    localStorage.setItem(THEME_KEY, next ? "dark" : "light");
  };

  const toggleFavorite = (key: string) => {
    setFavorites((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      localStorage.setItem(FAVORITES_KEY, JSON.stringify([...next]));
      return next;
    });
  };

  const togglePinned = (platformId: PlatformId) => {
    setPinnedPlatforms((current) => {
      const next = new Set(current);
      if (next.has(platformId)) next.delete(platformId);
      else next.add(platformId);
      localStorage.setItem(PINNED_KEY, JSON.stringify([...next]));
      return next;
    });
  };

  const switchLanguage = async (mode: LanguageMode) => {
    setLanguageMode(mode);
    setTranslationMessage(null);
    if (mode === "original" || !response) return;

    const globalBoards = response.boards.filter(
      (board) => board.platform.region === "global" && board.items.length > 0,
    );
    const targets = Array.from(
      { length: TRANSLATION_ITEMS_PER_BOARD },
      (_, rank) => globalBoards.flatMap((board) => {
        const item = board.items[rank];
        return item
          ? [{
            key: itemKey(board.platform.id, item),
            title: item.title,
          }]
          : [];
      }),
    ).flat().filter((target) => !translations[target.key]);
    if (!targets.length) {
      setTranslationMessage(`零密钥模式优先翻译每榜前 ${TRANSLATION_ITEMS_PER_BOARD} 条`);
      return;
    }

    setTranslating(true);
    try {
      const batches = Array.from(
        { length: Math.ceil(targets.length / 50) },
        (_, index) => targets.slice(index * 50, index * 50 + 50),
      );
      setTranslationProgress({ done: 0, total: batches.length });
      const nextTranslations: Record<string, string> = {};
      let partial = false;
      for (const [batchIndex, batch] of batches.entries()) {
        try {
          const result = await fetch("/api/translate", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ titles: batch.map((target) => target.title) }),
          });
          if (!result.ok) throw new Error(`翻译接口返回 ${result.status}`);
          const payload = await result.json() as { translations: string[]; partial?: boolean };
          partial ||= Boolean(payload.partial);
          batch.forEach((target, index) => {
            nextTranslations[target.key] = payload.translations[index] ?? target.title;
          });
        } catch {
          partial = true;
        } finally {
          setTranslationProgress({ done: batchIndex + 1, total: batches.length });
        }
      }
      setTranslations((current) => ({ ...current, ...nextTranslations }));
      setTranslationMessage(partial
        ? "部分标题翻译失败，已保留原文"
        : `零密钥模式优先翻译每榜前 ${TRANSLATION_ITEMS_PER_BOARD} 条`);
    } catch {
      setTranslationMessage("翻译服务暂不可用，已保留原文");
    } finally {
      setTranslating(false);
    }
  };

  const regionPlatforms = useMemo(
    () => Object.values(platforms).filter((platform) => platform.region === region),
    [region],
  );

  const visibleBoards = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    return (response?.boards ?? [])
      .filter((board) => board.platform.region === region)
      .filter((board) => selected === "all" || board.platform.id === selected)
      .sort((first, second) => {
        const pinOrder = Number(pinnedPlatforms.has(second.platform.id))
          - Number(pinnedPlatforms.has(first.platform.id));
        return pinOrder || Number(second.items.length > 0) - Number(first.items.length > 0);
      })
      .map((board) => ({
        ...board,
        items: board.items.filter((item) => {
          const translatedTitle = translations[itemKey(board.platform.id, item)];
          const matchesQuery = !normalizedQuery
            || item.title.toLocaleLowerCase().includes(normalizedQuery)
            || translatedTitle?.toLocaleLowerCase().includes(normalizedQuery)
            || item.description?.toLocaleLowerCase().includes(normalizedQuery);
          return matchesQuery
            && (!favoritesOnly || favorites.has(itemKey(board.platform.id, item)));
        }),
      }))
      .filter((board) => !favoritesOnly || board.items.length > 0);
  }, [favorites, favoritesOnly, pinnedPlatforms, query, region, response, selected, translations]);

  const availableCount = (response?.boards ?? []).filter((board) => board.items.length).length;

  return (
    <main className="site-shell">
      <header className="topbar">
        <a className="brand" href="#" aria-label="HotScope 首页">
          <span className="brand-mark"><Flame size={19} fill="currentColor" /></span>
          <span>HotScope</span>
        </a>
        <div className="topbar-meta">
          <span className="live-indicator"><span />{availableCount || "—"} 个信源在线</span>
          <button className="icon-button" onClick={toggleTheme} aria-label="切换主题">
            {dark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
        </div>
      </header>

      <section className="hero">
        <div className="search-box">
          <Search size={20} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索所有热榜关键词…"
            aria-label="搜索热榜"
          />
          {query && <kbd>{visibleBoards.reduce((sum, board) => sum + board.items.length, 0)} 条</kbd>}
        </div>
      </section>

      <section className="content">
        <div className="region-tabs" role="tablist" aria-label="地区">
          <button
            className={region === "china" ? "active" : ""}
            onClick={() => { setRegion("china"); setSelected("all"); }}
          >
            <Flame size={16} /> 国内热榜
          </button>
          <button
            className={region === "global" ? "active" : ""}
            onClick={() => { setRegion("global"); setSelected("all"); }}
          >
            <Globe2 size={16} /> 全球趋势
          </button>
        </div>

        <div className="platform-row">
          <button
            className={`platform-chip ${selected === "all" ? "active" : ""}`}
            onClick={() => setSelected("all")}
          >
            全部
          </button>
          {regionPlatforms.map((platform) => (
            <button
              key={platform.id}
              className={`platform-chip ${selected === platform.id ? "active" : ""}`}
              style={{ "--platform-color": platform.accent } as React.CSSProperties}
              onClick={() => setSelected(platform.id)}
            >
              <i />{platform.shortName}
              {platform.experimental && <sup>实验</sup>}
            </button>
          ))}
        </div>

        <div className="toolbar">
          <div>
            <h2>{selected === "all" ? (region === "china" ? "国内热点概览" : "全球趋势概览") : platforms[selected].name}</h2>
            <span>{response ? `聚合于 ${formatTime(response.generatedAt)}` : "正在连接各平台…"}</span>
          </div>
          <div className="toolbar-actions">
            {region === "global" && (
              <div className="language-switch" aria-label="标题语言">
                <Languages size={15} />
                <button
                  className={languageMode === "original" ? "active" : ""}
                  onClick={() => void switchLanguage("original")}
                >
                  原文
                </button>
                <button
                  className={languageMode === "zh" ? "active" : ""}
                  onClick={() => void switchLanguage("zh")}
                  disabled={translating}
                >
                  {translating
                    ? `翻译 ${translationProgress.done}/${translationProgress.total || "…"}`
                    : "中文"}
                </button>
              </div>
            )}
            <button
              className={`tool-button ${favoritesOnly ? "selected" : ""}`}
              onClick={() => setFavoritesOnly((value) => !value)}
            >
              <Star size={16} fill={favoritesOnly ? "currentColor" : "none"} /> 收藏
            </button>
            <div className="view-switch">
              <button className={view === "cards" ? "active" : ""} onClick={() => setView("cards")} aria-label="卡片视图"><Grid2X2 size={16} /></button>
              <button className={view === "compact" ? "active" : ""} onClick={() => setView("compact")} aria-label="紧凑视图"><List size={17} /></button>
            </div>
            <button className="tool-button" onClick={() => void loadTrends(true)} disabled={refreshing}>
              <RefreshCw size={16} className={refreshing ? "spin" : ""} /> 刷新
            </button>
          </div>
        </div>

        {error && (
          <div className="global-error">
            <AlertTriangle size={18} /><span>{error}</span>
            <button onClick={() => void loadTrends()}>重试</button>
          </div>
        )}
        {translationMessage && <div className="translation-notice">{translationMessage}</div>}

        {loading ? (
          <LoadingGrid />
        ) : visibleBoards.length ? (
          <div className={`boards-grid ${view === "compact" ? "compact-grid" : ""}`}>
            {visibleBoards.map((board) => (
              <TrendBoardCard
                key={board.platform.id}
                board={board}
                compact={view === "compact"}
                favorites={favorites}
                pinned={pinnedPlatforms.has(board.platform.id)}
                languageMode={languageMode}
                translations={translations}
                onToggleFavorite={toggleFavorite}
                onTogglePinned={togglePinned}
              />
            ))}
          </div>
        ) : !error ? (
          <div className="empty-state">
            <Search size={28} />
            <h3>没有匹配的热点</h3>
            <p>换一个关键词，或关闭“只看收藏”后再试。</p>
          </div>
        ) : null}
      </section>

      <footer>
        <span><Flame size={15} /> HotScope</span>
        <p>公开数据聚合 · 不代表平台官方排名 · 不使用虚构内容补足数量</p>
        <a href="https://github.com" target="_blank" rel="noreferrer">GitHub <ExternalLink size={13} /></a>
      </footer>
    </main>
  );
}

function TrendBoardCard({
  board,
  compact,
  favorites,
  pinned,
  languageMode,
  translations,
  onToggleFavorite,
  onTogglePinned,
}: {
  board: TrendBoard;
  compact: boolean;
  favorites: Set<string>;
  pinned: boolean;
  languageMode: LanguageMode;
  translations: Record<string, string>;
  onToggleFavorite: (key: string) => void;
  onTogglePinned: (platformId: PlatformId) => void;
}) {
  return (
    <article
      className={`board-card ${compact ? "compact" : ""}`}
      style={{ "--accent": board.platform.accent } as React.CSSProperties}
    >
      <div className="board-head">
        <div className="platform-symbol">{board.platform.shortName.slice(0, 1)}</div>
        <div>
          <h3>{board.platform.name}</h3>
          <p>
            <span className={`status-dot ${board.status}`} />
            {board.status === "fresh" ? "实时数据" : board.status === "stale" ? "缓存数据" : "暂不可用"}
            <b>·</b>{board.items.length} 条{board.items.length > 10 ? " · 可滚动" : ""}
          </p>
        </div>
        <button
          className={`pin-button ${pinned ? "pinned" : ""}`}
          onClick={() => onTogglePinned(board.platform.id)}
          aria-label={pinned ? `取消置顶${board.platform.name}` : `置顶${board.platform.name}`}
          title={pinned ? "取消置顶" : "置顶"}
        >
          <Pin size={15} fill={pinned ? "currentColor" : "none"} />
        </button>
        <a href={board.platform.homepage} target="_blank" rel="noreferrer" aria-label={`打开${board.platform.name}`}>
          <ExternalLink size={16} />
        </a>
      </div>

      {board.message && <div className={`source-note ${board.status}`}>{board.message}</div>}
      {board.items.length ? (
        <ol className="trend-list">
          {board.items.map((item) => {
            const key = itemKey(board.platform.id, item);
            const saved = favorites.has(key);
            const displayTitle = languageMode === "zh"
              ? translations[key] ?? item.title
              : item.title;
            return (
              <li key={key}>
                <span className={`rank rank-${item.rank}`}>{item.rank}</span>
                <a href={item.url} target="_blank" rel="noreferrer">
                  <strong>{displayTitle}</strong>
                  {!compact && item.description && <small>{item.description}</small>}
                  <span className="item-meta">
                    {item.author && <em>{item.author}</em>}
                    {formatHeat(item) && <span><Flame size={12} />{formatHeat(item)}</span>}
                  </span>
                </a>
                <button
                  className={`favorite-button ${saved ? "saved" : ""}`}
                  onClick={() => onToggleFavorite(key)}
                  aria-label={saved ? "取消收藏" : "收藏"}
                >
                  <Star size={15} fill={saved ? "currentColor" : "none"} />
                </button>
              </li>
            );
          })}
        </ol>
      ) : (
        <div className="board-empty"><AlertTriangle size={20} />等待该平台恢复数据</div>
      )}

      <div className="board-foot">
        <span><Clock3 size={13} /> {formatTime(board.fetchedAt)}</span>
        <span>来源：{board.source}</span>
      </div>
    </article>
  );
}

function LoadingGrid() {
  return (
    <div className="boards-grid">
      {Array.from({ length: 6 }, (_, index) => (
        <div className="board-card skeleton-card" key={index}>
          <div className="skeleton skeleton-title" />
          {Array.from({ length: 7 }, (_, row) => <div className="skeleton skeleton-row" key={row} />)}
        </div>
      ))}
    </div>
  );
}
