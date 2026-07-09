import OpenAI from "openai";
import type { Article } from "./types.js";

/** 并发调用限制，避免触发速率限制 */
const CONCURRENCY = 3;

/** DeepSeek 客户端（惰性初始化） */
let client: OpenAI | null = null;

function getClient(): OpenAI {
  if (!client) {
    const apiKey = process.env.DEEPSEEK_API_KEY;
    client = new OpenAI({
      apiKey,
      baseURL: "https://api.deepseek.com",
    });
  }
  return client;
}

/**
 * 对单篇文章调用 DeepSeek，生成一句话中文摘要。
 * 返回新的 summary 字符串，失败时返回 null。
 */
async function summarizeOne(article: Article): Promise<string | null> {
  const prompt = [
    "你是一个新闻编辑。请用一句简洁的中文总结以下 AI 相关文章的核心内容（不超过 80 字）。",
    "只返回总结本身，不要加任何前缀或引号。",
    "",
    `标题：${article.title}`,
    `描述：${article.description || "(无描述)"}`,
  ].join("\n");

  try {
    const resp = await getClient().chat.completions.create({
      model: "deepseek-chat",
      max_tokens: 150,
      messages: [
        {
          role: "system",
          content: "你是一个专业的科技新闻编辑，擅长用一句话精准概括文章要点。",
        },
        { role: "user", content: prompt },
      ],
    });

    const text = resp.choices[0]?.message?.content?.trim() ?? "";
    if (!text) return null;

    // 清理可能的引号包裹
    return text.replace(/^["'「]|["'」]$/g, "").trim();
  } catch (err) {
    console.warn(`  ⚠ AI 摘要失败 [${article.source}] ${article.title.slice(0, 40)}…`);
    console.warn(`    原因：${err instanceof Error ? err.message : String(err)}`);
    return null;
  }
}

/**
 * 对文章列表调用 DeepSeek API 生成 AI 摘要。
 * - 如果未设置 DEEPSEEK_API_KEY 环境变量，跳过并保留原始摘要。
 * - 每篇文章独立调用，单篇失败不影响其他。
 * - 限制并发数，避免撞速率限制。
 */
export async function summarizeArticles(
  articles: Article[],
): Promise<Article[]> {
  const apiKey = process.env.DEEPSEEK_API_KEY;

  if (!apiKey) {
    console.warn("⚠ 未设置 DEEPSEEK_API_KEY 环境变量，跳过 AI 摘要，使用原始摘要。\n");
    return articles;
  }

  console.log(`🤖 正在用 DeepSeek 为 ${articles.length} 篇文章生成 AI 摘要…\n`);

  // 分批并发处理
  const results: (string | null)[] = [];

  for (let i = 0; i < articles.length; i += CONCURRENCY) {
    const batch = articles.slice(i, i + CONCURRENCY);
    const batchResults = await Promise.all(
      batch.map((a) => summarizeOne(a)),
    );
    results.push(...batchResults);

    // 进度提示
    const done = Math.min(i + CONCURRENCY, articles.length);
    const succeeded = results.filter((r) => r !== null).length;
    process.stdout.write(`  📝 ${done}/${articles.length} 篇完成，${succeeded} 篇成功\r`);
  }

  const succeeded = results.filter((r) => r !== null).length;
  console.log(`\n✅ AI 摘要完成：${succeeded}/${articles.length} 篇成功\n`);

  // 将 AI 摘要写回 articles
  return articles.map((a, idx) => {
    const aiSummary = results[idx];
    if (aiSummary) {
      return { ...a, summary: aiSummary };
    }
    return a; // 失败则保留原始兜底摘要
  });
}
