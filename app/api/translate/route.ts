import { createHash } from "node:crypto";
import { unstable_cache } from "next/cache";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 30;

const MAX_TITLES = 50;
const MAX_CHUNK_LENGTH = 450;

function decodeEntities(text: string) {
  return text
    .replace(/&quot;/g, "\"")
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">");
}

function makeChunks(titles: string[]) {
  const chunks: Array<{ indexes: number[]; titles: string[] }> = [];
  for (const [index, rawTitle] of titles.entries()) {
    const title = rawTitle.replace(/\s+/g, " ").slice(0, 280);
    const current = chunks.at(-1);
    const nextLength = (current?.titles.join("\n").length ?? 0) + title.length + 1;
    if (!current || nextLength > MAX_CHUNK_LENGTH) {
      chunks.push({ indexes: [index], titles: [title] });
    } else {
      current.indexes.push(index);
      current.titles.push(title);
    }
  }
  return chunks;
}

async function requestTranslation(titles: string[]) {
  const joined = titles.join("\n");
  const url = new URL("https://api.mymemory.translated.net/get");
  url.searchParams.set("q", joined);
  url.searchParams.set("langpair", "en|zh-CN");
  if (process.env.MYMEMORY_CONTACT_EMAIL) {
    url.searchParams.set("de", process.env.MYMEMORY_CONTACT_EMAIL);
  }

  const response = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": "HotScope/1.0" },
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error(`翻译服务返回 HTTP ${response.status}`);
  const payload = await response.json() as {
    responseData?: { translatedText?: string };
    responseStatus?: number;
  };
  const translated = payload.responseData?.translatedText;
  if (!translated || (payload.responseStatus && payload.responseStatus !== 200)) {
    throw new Error("翻译服务未返回有效结果");
  }
  const lines = decodeEntities(translated).split(/\r?\n/);
  if (lines.length !== titles.length) throw new Error("翻译结果数量不匹配");
  return lines;
}

async function translateCached(titles: string[]) {
  const hash = createHash("sha256").update(titles.join("\n")).digest("hex").slice(0, 24);
  return unstable_cache(
    () => requestTranslation(titles),
    ["title-translation", hash],
    { revalidate: 86_400 },
  )();
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null) as { titles?: unknown } | null;
  if (!Array.isArray(body?.titles) || body.titles.length > MAX_TITLES) {
    return NextResponse.json({ error: `titles 必须是最多 ${MAX_TITLES} 项的数组` }, { status: 400 });
  }
  const titles = body.titles.map((title) => typeof title === "string" ? title : "").filter(Boolean);
  if (!titles.length) return NextResponse.json({ translations: [] });

  const translations = [...titles];
  let failedChunks = 0;
  for (const chunk of makeChunks(titles)) {
    try {
      const translated = await translateCached(chunk.titles);
      chunk.indexes.forEach((originalIndex, translatedIndex) => {
        translations[originalIndex] = translated[translatedIndex] ?? titles[originalIndex];
      });
    } catch {
      failedChunks += 1;
    }
  }

  return NextResponse.json(
    { translations, partial: failedChunks > 0 },
    { headers: { "Cache-Control": "private, max-age=86400" } },
  );
}
