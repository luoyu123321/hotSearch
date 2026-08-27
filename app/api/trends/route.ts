import { NextRequest, NextResponse } from "next/server";
import { defaultPlatformIds, platforms } from "@/lib/trends/platforms";
import { getTrends, isPlatformId } from "@/lib/trends/registry";
import type { PlatformId, PlatformRegion } from "@/lib/trends/types";

export const runtime = "nodejs";
export const maxDuration = 30;

function resolveRequestedPlatforms(request: NextRequest): PlatformId[] {
  const selected = request.nextUrl.searchParams.get("platforms");
  const region = request.nextUrl.searchParams.get("region");
  let ids = selected
    ? selected.split(",").map((id) => id.trim()).filter(isPlatformId)
    : defaultPlatformIds;

  if (region === "china" || region === "global") {
    ids = ids.filter((id) => platforms[id].region === (region as PlatformRegion));
  }
  return ids;
}

export async function GET(request: NextRequest) {
  const ids = resolveRequestedPlatforms(request);
  if (!ids.length) {
    return NextResponse.json(
      { error: "未找到有效平台，请检查 platforms 或 region 参数" },
      { status: 400 },
    );
  }

  const response = await getTrends(ids);
  return NextResponse.json(response, {
    headers: {
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
