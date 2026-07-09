import type { Article } from "./types.js";

/** 需要从 URL 中清除的追踪参数 */
const TRACKING_PARAMS = [
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "ref",
  "fbclid",
  "gclid",
];

/**
 * 规范化 URL，用于去重比较：
 * - 统一小写
 * - 移除追踪参数
 * - 去除末尾斜杠
 */
function normalizeUrl(raw: string): string {
  try {
    const u = new URL(raw.toLowerCase());
    for (const param of TRACKING_PARAMS) {
      u.searchParams.delete(param);
    }
    // 排序剩余参数，避免顺序不同导致的误判
    u.searchParams.sort();
    u.pathname = u.pathname.replace(/\/+$/, "") || "/";
    return u.toString();
  } catch {
    // 无法解析的 URL 直接小写去尾斜杠
    return raw.toLowerCase().replace(/\/+$/, "");
  }
}

/**
 * 基于 URL 去重。
 * - 同 URL 只保留第一篇，后续丢弃。
 * - 去重之间合并 description：保留篇的 description 会追加被丢弃篇的 description，
 *   让 AI 摘要获得更丰富的信息。
 */
export function deduplicate(articles: Article[]): Article[] {
  const seen = new Map<string, Article>();

  for (const a of articles) {
    const key = normalizeUrl(a.link);
    const existing = seen.get(key);

    if (existing) {
      // 合并 description，给 AI 更多上下文
      if (a.description && a.description !== existing.description) {
        existing.description = [existing.description, a.description]
          .filter(Boolean)
          .join(" | ");
      }
      // 如果重复篇的 summary 更长，用它替换
      if (a.summary.length > existing.summary.length) {
        existing.summary = a.summary;
      }
    } else {
      seen.set(key, { ...a });
    }
  }

  return [...seen.values()];
}
