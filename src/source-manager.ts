import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import Parser from "rss-parser";
import type { RssSource } from "./sources.js";

/** RSS 源持久化文件路径（项目根目录） */
const SOURCES_FILE = join(process.cwd(), "sources.json");

/** 默认 RSS 源（首次运行 / 文件损坏时使用） */
const DEFAULT_SOURCES: RssSource[] = [
  { name: "健康界", url: "https://www.cn-healthcare.com/api/rss" },
  { name: "雷锋网", url: "https://www.leiphone.com/feed/" },
  { name: "36氪", url: "https://www.36kr.com/feed" },
];

// ═══════════════════════════════════════════════════════════════
//  内部工具
// ═══════════════════════════════════════════════════════════════

/** 同步保存 RSS 源到 JSON 文件 */
function saveSourcesSync(sources: RssSource[]): void {
  writeFileSync(SOURCES_FILE, JSON.stringify(sources, null, 2), "utf-8");
}

// ═══════════════════════════════════════════════════════════════
//  公开 API — 加载
// ═══════════════════════════════════════════════════════════════

/**
 * 从 sources.json 加载 RSS 源列表。
 * 文件不存在时自动创建并写入默认源；文件损坏时回退到默认源。
 */
export function loadSources(): RssSource[] {
  if (!existsSync(SOURCES_FILE)) {
    saveSourcesSync(DEFAULT_SOURCES);
    return [...DEFAULT_SOURCES];
  }

  try {
    const raw = readFileSync(SOURCES_FILE, "utf-8");
    const parsed = JSON.parse(raw);

    if (!Array.isArray(parsed)) {
      throw new Error("sources.json 顶层不是数组");
    }

    // 基础校验：每项必须有 name 和 url
    for (let i = 0; i < parsed.length; i++) {
      const item = parsed[i];
      if (!item || typeof item.name !== "string" || typeof item.url !== "string") {
        throw new Error(`第 ${i + 1} 项缺少 name 或 url 字段`);
      }
      if (item.name.trim() === "" || item.url.trim() === "") {
        throw new Error(`第 ${i + 1} 项的 name 或 url 为空`);
      }
    }

    return parsed as RssSource[];
  } catch (err) {
    console.error("⚠ 读取 sources.json 失败，回退到默认源");
    console.error(`  原因：${err instanceof Error ? err.message : String(err)}`);
    // 损坏的文件做备份，避免数据丢失
    try {
      const backup = readFileSync(SOURCES_FILE, "utf-8");
      writeFileSync(SOURCES_FILE + ".bak", backup, "utf-8");
      console.error(`  已备份原文件到 sources.json.bak`);
    } catch {
      // 备份失败忽略
    }
    saveSourcesSync(DEFAULT_SOURCES);
    return [...DEFAULT_SOURCES];
  }
}

// ═══════════════════════════════════════════════════════════════
//  公开 API — CRUD
// ═══════════════════════════════════════════════════════════════

/** 列出所有 RSS 源（格式化输出到控制台） */
export function listSources(): void {
  const sources = loadSources();

  if (sources.length === 0) {
    console.log("📭 当前没有配置任何 RSS 源。");
    console.log(`   使用 "npx tsx src/index.ts source add <名称> <URL>" 添加一个。\n`);
    return;
  }

  console.log(`📋 共 ${sources.length} 个 RSS 源：\n`);
  sources.forEach((s, i) => {
    console.log(`  [${i}] ${s.name}`);
    console.log(`      ${s.url}`);
  });
  console.log();
}

/** 添加 RSS 源 */
export function addSource(name: string, url: string): void {
  // 校验
  if (!name || !name.trim()) {
    console.error("❌ 名称不能为空");
    process.exit(1);
  }
  if (!url || !url.trim()) {
    console.error("❌ URL 不能为空");
    process.exit(1);
  }

  // URL 格式校验
  try {
    new URL(url);
  } catch {
    console.error(`❌ URL 格式无效：${url}`);
    process.exit(1);
  }

  const sources = loadSources();

  // 检查是否已存在同 URL
  const duplicate = sources.find((s) => s.url === url.trim());
  if (duplicate) {
    console.warn(`⚠ 已存在相同 URL 的源：「${duplicate.name}」，仍将添加。\n`);
  }

  sources.push({ name: name.trim(), url: url.trim() });
  saveSourcesSync(sources);

  console.log(`✅ 已添加 RSS 源：「${name.trim()}」`);
  console.log(`   URL: ${url.trim()}\n`);
}

/** 编辑 RSS 源（按索引） */
export function editSource(index: number, name: string, url: string): void {
  const sources = loadSources();

  if (index < 0 || index >= sources.length) {
    console.error(`❌ 索引 ${index} 超出范围（共 ${sources.length} 个源，有效索引 0～${sources.length - 1}）`);
    process.exit(1);
  }

  if (!name || !name.trim()) {
    console.error("❌ 名称不能为空");
    process.exit(1);
  }
  if (!url || !url.trim()) {
    console.error("❌ URL 不能为空");
    process.exit(1);
  }

  try {
    new URL(url);
  } catch {
    console.error(`❌ URL 格式无效：${url}`);
    process.exit(1);
  }

  const old = sources[index];
  sources[index] = { name: name.trim(), url: url.trim() };
  saveSourcesSync(sources);

  console.log(`✅ 已编辑 RSS 源 [${index}]：`);
  console.log(`   名称：${old.name} → ${name.trim()}`);
  console.log(`   URL：${old.url} → ${url.trim()}\n`);
}

/** 删除 RSS 源（按索引） */
export function removeSource(index: number): void {
  const sources = loadSources();

  if (index < 0 || index >= sources.length) {
    console.error(`❌ 索引 ${index} 超出范围（共 ${sources.length} 个源，有效索引 0～${sources.length - 1}）`);
    process.exit(1);
  }

  const removed = sources[index];
  sources.splice(index, 1);
  saveSourcesSync(sources);

  console.log(`✅ 已删除 RSS 源：「${removed.name}」`);
  console.log(`   URL: ${removed.url}\n`);
}

// ═══════════════════════════════════════════════════════════════
//  公开 API — 测试连接
// ═══════════════════════════════════════════════════════════════

/** 测试单个 URL 是否可成功抓取并解析 RSS */
export async function testSourceByUrl(url: string): Promise<boolean> {
  // URL 格式校验
  try {
    new URL(url);
  } catch {
    console.error(`❌ URL 格式无效：${url}`);
    return false;
  }

  console.log(`🔍 正在测试 RSS 源…`);
  console.log(`   URL: ${url}\n`);

  const parser = new Parser({ timeout: 15000 });

  try {
    const feed = await parser.parseURL(url);
    const itemCount = feed.items?.length ?? 0;
    const title = feed.title ?? "(无标题)";

    console.log(`✅ 连接成功！`);
    console.log(`   站点标题：${title}`);
    console.log(`   文章数：${itemCount}`);
    if (itemCount > 0 && feed.items) {
      const latest = feed.items[0];
      console.log(`   最新文章：${latest.title ?? "(无标题)"}`);
      if (latest.pubDate) {
        console.log(`   发布时间：${new Date(latest.pubDate).toLocaleString("zh-CN", { hour12: false })}`);
      }
    }
    console.log();
    return true;
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`❌ 连接失败：${message}`);
    console.error(`   可能原因：网络不通、URL 不是有效的 RSS/Atom 源、或站点需要特殊请求头。\n`);
    return false;
  }
}

/** 按索引测试已保存的 RSS 源 */
export async function testSourceByIndex(index: number): Promise<boolean> {
  const sources = loadSources();

  if (index < 0 || index >= sources.length) {
    console.error(`❌ 索引 ${index} 超出范围（共 ${sources.length} 个源，有效索引 0～${sources.length - 1}）`);
    return false;
  }

  console.log(`📡 测试源 [${index}]：「${sources[index].name}」`);
  return testSourceByUrl(sources[index].url);
}
