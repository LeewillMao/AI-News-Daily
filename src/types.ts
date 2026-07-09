export interface Article {
  /** 文章标题 */
  title: string;
  /** 文章链接 */
  link: string;
  /** 发布时间 */
  pubDate: Date;
  /** 来源名称 */
  source: string;
  /** 文章原始描述文本（供 AI 摘要使用） */
  description: string;
  /** 文章摘要（AI 生成或兜底截取） */
  summary: string;
}
