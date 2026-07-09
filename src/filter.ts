import type { Article } from "./types.js";

/**
 * 筛选近 24 小时内发布的文章。
 * pubDate 为无效时间的文章会被保留（兜底策略）。
 */
export function filterLast24h(articles: Article[]): Article[] {
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);

  return articles.filter((a) => {
    // 如果 pubDate 是 epoch（即无法解析时间），保留该文章
    if (a.pubDate.getTime() === 0) return true;
    return a.pubDate >= cutoff;
  });
}
