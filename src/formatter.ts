import type { Article } from "./types.js";

/**
 * 生成当日报纸文件名，格式：YYYY-MM-DD-ai-news.md
 */
export function generateFilename(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}-ai-news.md`;
}

/**
 * 将文章列表渲染为 Markdown 日报字符串。
 * 包含统计信息、按时间倒序排列的文章列表及摘要。
 */
export function renderMarkdown(articles: Article[]): string {
  // 按 pubDate 降序排列
  const sorted = [...articles].sort(
    (a, b) => b.pubDate.getTime() - a.pubDate.getTime(),
  );

  // 统计来源数
  const sourceSet = new Set(sorted.map((a) => a.source));
  const stats = `共收录 **${sorted.length}** 篇文章，来自 **${sourceSet.size}** 个源（${[...sourceSet].join("、")}）`;

  const now = new Date();
  const dateStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

  let body = "";

  if (sorted.length === 0) {
    body = "> ⚠ 近 24 小时内暂无新文章。\n";
  } else {
    for (const a of sorted) {
      const time = a.pubDate.getTime() !== 0
        ? a.pubDate.toLocaleString("zh-CN", { hour12: false })
        : "未知时间";

      body += `- **${time}** [${a.source}] [${a.title}](${a.link})\n`;
      if (a.summary) {
        body += `  > ${a.summary}\n`;
      }
      body += "\n";
    }
  }

  return [
    `# 🤖 AI 新闻日报 — ${dateStr}`,
    "",
    stats,
    "",
    "---",
    "",
    "## 📰 文章列表",
    "",
    body,
  ].join("\n");
}
