# 🤖 AI News Daily

A CLI tool that aggregates AI/tech news from multiple RSS sources, deduplicates by URL, generates AI-powered summaries via DeepSeek, and outputs a clean Markdown report. Supports scheduled daily runs.

## Features

- **Multi-source fetching** — Fetches articles in parallel from a configurable list of RSS feeds
- **URL deduplication** — Detects and merges duplicate articles across sources (with tracking-parameter stripping)
- **24-hour filter** — Keeps only articles published within the last 24 hours
- **AI summaries** — Uses the DeepSeek API to generate a one-sentence Chinese summary per article
- **Markdown report** — Outputs a time-sorted daily digest with stats to the `output/` directory
- **Scheduled runs** — Cron mode: runs automatically every day at 8:07 AM
- **Source management** — Add, edit, delete, and test RSS sources via CLI subcommands

## Prerequisites

- [Node.js](https://nodejs.org/) ≥ 18
- [DeepSeek API Key](https://platform.deepseek.com/api_keys) (for AI summaries; optional)

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Configure your API key
cp .env.example .env
# Edit .env and set your DEEPSEEK_API_KEY

# 3. Run once
npx tsx src/index.ts
```

The daily report is written to `output/YYYY-MM-DD-ai-news.md`.

## Configuration

### Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `DEEPSEEK_API_KEY` | No | DeepSeek API key. If unset, AI summarization is skipped and the first 100 characters of the article description are used as a fallback. |

### RSS Source Management

RSS sources are stored in `sources.json` at the project root (auto-created with defaults on first run).

#### List all sources

```bash
npx tsx src/index.ts source list
```

Example output:

```
📋 3 RSS sources:

  [0] 健康界
      https://www.cn-healthcare.com/api/rss
  [1] 雷锋网
      https://www.leiphone.com/feed/
  [2] 36氪
      https://www.36kr.com/feed
```

#### Add a source

```bash
npx tsx src/index.ts source add "Source Name" "https://example.com/rss"
```

#### Edit a source

Modify an existing source by its index (0-based):

```bash
npx tsx src/index.ts source edit 1 "New Name" "https://example.com/new-rss"
```

#### Remove a source

```bash
npx tsx src/index.ts source remove 2
```

#### Test connectivity

Test a saved source by index:

```bash
npx tsx src/index.ts source test 0
```

Test an arbitrary URL (no need to save it first):

```bash
npx tsx src/index.ts source test-url "https://example.com/rss"
```

On success, the site title, article count, and latest article are displayed. On failure, the error message and likely causes are shown.

#### Shortcuts

`list` can be shortened to `ls`, and `remove` to `rm`.

## Usage

### Run once

```bash
npx tsx src/index.ts
```

Runs the full pipeline immediately and writes the report to `output/`.

### Cron mode

```bash
npx tsx src/index.ts --cron
```

- Runs once on startup, then automatically every day at **8:07 AM**
- Prints a heartbeat log every hour so you can confirm the process is alive
- Log file: `output/cron.log`
- Press `Ctrl+C` to exit

## Project Structure

```
.
├── src/
│   ├── index.ts             # CLI entry point (daily run + source subcommands)
│   ├── sources.ts           # RssSource type & loadSources re-export
│   ├── source-manager.ts    # RSS source CRUD + connectivity tests
│   ├── fetcher.ts           # RSS fetching & parsing
│   ├── dedup.ts             # URL-based deduplication (with tracking-param cleanup)
│   ├── filter.ts            # 24-hour recency filter
│   ├── summarizer.ts        # DeepSeek AI summarization
│   ├── formatter.ts         # Markdown report rendering & file naming
│   ├── types.ts             # Article type definition
│   └── utils.ts             # HTML entity decoding & other helpers
├── output/                  # Generated reports
├── sources.json             # Persisted RSS source list (gitignored)
├── .env                     # Environment variables (gitignored)
├── package.json
└── tsconfig.json
```

## Pipeline

```
Load sources  →  Parallel fetch  →  URL dedup  →  24h filter  →  AI summarize  →  Markdown output
(sources.json)   (fetcher)          (dedup)       (filter)        (summarizer)     (formatter)
```

1. **Load sources** — Reads the RSS source list from `sources.json`
2. **Parallel fetch** — Fetches all feeds concurrently; a single failure does not block the others
3. **URL dedup** — Normalizes URLs (strips tracking params, lowercases) and merges descriptions of duplicates
4. **24-hour filter** — Keeps articles published within the last 24 hours (articles with unparseable dates are retained as a fallback)
5. **AI summarize** — Calls the DeepSeek API to produce a one-sentence Chinese summary per article (≤80 characters), with a concurrency limit of 3
6. **Markdown output** — Renders a time-descending report with statistics, written to the `output/` directory

## Sample Output

```markdown
# 🤖 AI News Daily — 2026-07-09

A total of **31** articles from **2** sources (健康界、36氪)

---

## 📰 Articles

- **2026/7/9 08:03:11** [36氪] [Xiaomi to launch Pengcheng-series EREV SUV](https://...)
  > Xiaomi's auto division will release an all-new extended-range SUV series, further expanding its new energy lineup.

- **2026/7/8 17:55:00** [健康界] [Provincial Health Commission holds flood control work meeting](https://...)
  > The Provincial Health Commission convened a meeting to deploy medical and health support for flood control and drought relief.
```
