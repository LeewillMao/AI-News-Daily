export interface RssSource {
  /** 来源名称，用于日报中的来源标识 */
  name: string;
  /** RSS 订阅地址 */
  url: string;
}

/** 从持久化文件加载 RSS 源列表（sources.json） */
export { loadSources } from "./source-manager.js";
