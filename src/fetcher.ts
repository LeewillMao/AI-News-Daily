import Parser from "rss-parser";
import type { Article } from "./types.js";
import type { RssSource } from "./sources.js";
import { decodeHtmlEntities } from "./utils.js";

const parser = new Parser();

/**
 * 从 description 或 contentSnippet 中提取原始文本（不去除 HTML 标签）。
 */
function extractDescription(
  item: Parser.Item & { description?: string },
): string {
  return (item.contentSnippet || item.description || item.content || "").trim();
}

/**
 * 从原始描述中截取前 limit 个纯文本字符，作为兜底摘要。
 * 去除 HTML 标签后截取。
 */
function extractFallbackSummary(raw: string, limit = 100): string {
  const plain = raw.replace(/<[^>]*>/g, "").trim();
  if (plain.length <= limit) return plain;
  return plain.slice(0, limit).replace(/\s+\S*$/, "") + "…";
}

/**
 * 抓取并解析单个 RSS 源，返回 Article 数组。
 * 失败时抛出错误，由调用方 allSettled 处理。
 */
async function fetchSource(source: RssSource): Promise<Article[]> {
  const feed = await parser.parseURL(source.url);

  return (feed.items ?? []).map((item) => {
    const pubDate = item.pubDate
      ? new Date(item.pubDate)
      : item.isoDate
        ? new Date(item.isoDate)
        : new Date(0); // 无时间信息时兜底

    const link = item.link ?? "";
    const description = extractDescription(item);

    return {
      title: decodeHtmlEntities(item.title ?? "(无标题)"),
      link,
      pubDate,
      source: source.name,
      description,
      summary: decodeHtmlEntities(extractFallbackSummary(description)),
    };
  });
}

/**
 * 并行抓取所有 RSS 源，返回全部 Article 数组。
 * 单个源失败不阻断其他源，错误信息输出到 stderr。
 */
export async function fetchAll(
  sources: RssSource[],
): Promise<Article[]> {
  const results = await Promise.allSettled(
    sources.map((source) => fetchSource(source)),
  );

  const articles: Article[] = [];

  for (let i = 0; i < results.length; i++) {
    const result = results[i];
    if (result.status === "fulfilled") {
      articles.push(...result.value);
    } else {
      console.warn(`⚠ 警告：无法获取 ${sources[i].name} (${sources[i].url})`);
      console.warn(`  原因：${result.reason?.message ?? result.reason}`);
    }
  }

  return articles;
}
