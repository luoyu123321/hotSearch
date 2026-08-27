import { describe, expect, it, vi } from "vitest";
import { normalizeDaily } from "./domestic";
import { firstSuccessful, uniqueAndRank } from "./shared";

describe("uniqueAndRank", () => {
  it("去重、重新编号并限制为 50 条", () => {
    const items = Array.from({ length: 55 }, (_, index) => ({
      id: String(index),
      title: `热点 ${index}`,
      url: `https://example.com/${index}`,
    }));
    items.splice(3, 0, { ...items[0] });

    const result = uniqueAndRank(items);

    expect(result).toHaveLength(50);
    expect(result[0].rank).toBe(1);
    expect(result.at(-1)?.rank).toBe(50);
    expect(new Set(result.map((item) => item.url)).size).toBe(50);
  });
});

describe("normalizeDaily", () => {
  it("兼容聚合接口字段并过滤无标题条目", () => {
    const result = normalizeDaily({
      data: [
        {
          id: 7,
          title: "示例 &amp; 热点",
          desc: "摘要",
          url: "https://example.com/hot",
          hot: "12,345",
          author: "来源",
        },
        { id: 8, url: "https://example.com/empty" },
      ],
    }, "weibo");

    expect(result).toEqual([expect.objectContaining({
      id: "7",
      rank: 1,
      title: "示例 & 热点",
      hot: 12345,
      author: "来源",
    })]);
  });

  it("缺少链接时回退到平台主页", () => {
    const [item] = normalizeDaily({ data: [{ title: "无链接热点" }] }, "baidu");
    expect(item.url).toContain("top.baidu.com");
  });
});

describe("firstSuccessful", () => {
  it("在上游报错或空响应后使用备用源", async () => {
    const unavailable = vi.fn().mockRejectedValue(new Error("timeout"));
    const empty = vi.fn().mockResolvedValue([]);
    const fallback = vi.fn().mockResolvedValue(["ok"]);

    await expect(firstSuccessful<string[]>(
      [unavailable, empty, fallback],
      (items) => items.length > 0,
    )).resolves.toEqual(["ok"]);
    expect(fallback).toHaveBeenCalledOnce();
  });

  it("所有来源失败时返回最后一个明确错误", async () => {
    await expect(firstSuccessful([
      () => Promise.reject(new Error("primary failed")),
      () => Promise.reject(new Error("fallback failed")),
    ])).rejects.toThrow("fallback failed");
  });
});
