import "dotenv/config";
import { appendFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import cron from "node-cron";
import { loadSources } from "./sources.js";
import {
  listSources,
  addSource,
  editSource,
  removeSource,
  testSourceByIndex,
  testSourceByUrl,
} from "./source-manager.js";
import { fetchAll } from "./fetcher.js";
import { deduplicate } from "./dedup.js";
import { filterLast24h } from "./filter.js";
import { summarizeArticles } from "./summarizer.js";
import { generateFilename, renderMarkdown } from "./formatter.js";

const OUTPUT_DIR = join(process.cwd(), "output");
const LOG_FILE = join(OUTPUT_DIR, "cron.log");

/** 写入运行日志（同时输出到控制台和文件） */
function log(msg: string) {
  const timestamp = new Date().toLocaleString("zh-CN", { hour12: false });
  const line = `[${timestamp}] ${msg}`;
  console.log(line);
  try {
    if (!existsSync(OUTPUT_DIR)) mkdirSync(OUTPUT_DIR, { recursive: true });
    appendFileSync(LOG_FILE, line + "\n", "utf-8");
  } catch {
    // 日志写失败不影响主流程
  }
}

async function runDaily() {
  log("📡 开始抓取 AI 新闻…");

  // 1. 抓取 RSS 源
  const sources = loadSources();
  let allArticles = await fetchAll(sources).catch((err) => {
    log(`⚠ RSS 抓取出错：${err.message}`);
    return [];
  });
  log(`📥 共抓取 ${allArticles.length} 篇文章（未过滤）`);

  // 2. URL 去重
  const beforeDedup = allArticles.length;
  allArticles = deduplicate(allArticles);
  const deduped = beforeDedup - allArticles.length;
  if (deduped > 0) {
    log(`🔄 去重：移除 ${deduped} 篇重复文章，剩余 ${allArticles.length} 篇`);
  }

  // 3. 过滤近 24h
  const recent = filterLast24h(allArticles);
  log(`⏳ 近 24 小时：${recent.length} 篇`);

  // 4. AI 摘要
  const summarized = await summarizeArticles(recent);

  // 5. 渲染 Markdown
  const markdown = renderMarkdown(summarized);

  // 6. 写入文件
  const filename = generateFilename();
  const filepath = join(OUTPUT_DIR, filename);
  writeFileSync(filepath, markdown, "utf-8");

  log(`✅ 日报已生成：${filename}`);
  log(`📄 共收录 ${summarized.length} 篇，来自 ${new Set(summarized.map((a) => a.source)).size} 个源`);
  log("───");
}

// ═══════════════════════════════════════════════════════════════
//  source 管理子命令
// ═══════════════════════════════════════════════════════════════

async function handleSourceCommand(sub: string, rest: string[]) {
  switch (sub) {
    case "list":
    case "ls":
      listSources();
      break;

    case "add": {
      if (rest.length < 2) {
        console.error("❌ 用法：npx tsx src/index.ts source add <名称> <URL>");
        process.exit(1);
      }
      addSource(rest[0], rest[1]);
      break;
    }

    case "edit": {
      if (rest.length < 3) {
        console.error("❌ 用法：npx tsx src/index.ts source edit <索引> <名称> <URL>");
        process.exit(1);
      }
      const idx = parseInt(rest[0], 10);
      if (isNaN(idx)) {
        console.error(`❌ 索引必须是数字：${rest[0]}`);
        process.exit(1);
      }
      editSource(idx, rest[1], rest[2]);
      break;
    }

    case "remove":
    case "rm": {
      if (rest.length < 1) {
        console.error("❌ 用法：npx tsx src/index.ts source remove <索引>");
        process.exit(1);
      }
      const idx = parseInt(rest[0], 10);
      if (isNaN(idx)) {
        console.error(`❌ 索引必须是数字：${rest[0]}`);
        process.exit(1);
      }
      removeSource(idx);
      break;
    }

    case "test": {
      if (rest.length < 1) {
        console.error("❌ 用法：npx tsx src/index.ts source test <索引>");
        console.error("   或：npx tsx src/index.ts source test-url <URL>");
        process.exit(1);
      }
      const idx = parseInt(rest[0], 10);
      if (isNaN(idx)) {
        console.error(`❌ 索引必须是数字：${rest[0]}`);
        process.exit(1);
      }
      const ok = await testSourceByIndex(idx);
      process.exit(ok ? 0 : 1);
    }

    case "test-url": {
      if (rest.length < 1) {
        console.error("❌ 用法：npx tsx src/index.ts source test-url <URL>");
        process.exit(1);
      }
      const ok = await testSourceByUrl(rest[0]);
      process.exit(ok ? 0 : 1);
    }

    default:
      console.error(`❌ 未知的 source 子命令：${sub}`);
      console.error("   可用子命令：list, add, edit, remove, test, test-url");
      console.error("   示例：");
      console.error("     npx tsx src/index.ts source list");
      console.error("     npx tsx src/index.ts source add \"我的源\" \"https://example.com/rss\"");
      console.error("     npx tsx src/index.ts source edit 0 \"新名称\" \"https://example.com/new-rss\"");
      console.error("     npx tsx src/index.ts source remove 0");
      console.error("     npx tsx src/index.ts source test 0");
      console.error("     npx tsx src/index.ts source test-url \"https://example.com/rss\"");
      process.exit(1);
  }
}

// ─── CLI 入口 ───────────────────────────────────────────────
const args = process.argv.slice(2);

// source 管理子命令
if (args[0] === "source") {
  handleSourceCommand(args[1], args.slice(2));
} else {
  // 日报生成
  const isCron = args.includes("--cron");

  if (isCron) {
    // 用 8:07 而非 8:00，避免整点扎堆
    const CRON_EXPR = "7 8 * * *";

    console.log("⏰ 已开启定时模式（cron: 每天早上 8:07）");
    console.log(`   日志文件：${LOG_FILE}`);
    console.log("   按 Ctrl+C 退出\n");

    // 每小时打印一次心跳，方便确认进程存活
    cron.schedule("0 * * * *", () => {
      log("💓 心跳 — 进程正常运行中");
    });

    // 启动时先立即运行一次
    runDaily().catch((err) => log(`❌ 运行失败：${err}`));

    // 每天 8:07 定时运行
    cron.schedule(CRON_EXPR, () => {
      runDaily().catch((err) => log(`❌ 运行失败：${err}`));
    });
  } else {
    runDaily().catch((err) => {
      console.error("❌ 运行失败：", err);
      process.exit(1);
    });
  }
}
