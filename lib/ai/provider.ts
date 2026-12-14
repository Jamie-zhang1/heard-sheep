import type { AnalyzeMeta, AnalyzeResult, SourceType } from "@/lib/types";
import { analyzeWithDeepSeek } from "./deepseek-provider";


export type AnalyzeInput = {
  rawText: string;
  source: SourceType;
  imageBase64?: string;
  images?: string[];
};

export type AnalyzeProviderResult = {
  result: AnalyzeResult;
  meta: AnalyzeMeta;
};

export class AnalyzeProviderError extends Error {
  constructor(
    message: string,
    public readonly code = "AI_PROVIDER_FAILED",
    public readonly causeDetail?: unknown
  ) {
    super(message);
    this.name = "AnalyzeProviderError";
  }
}

export async function analyzeText(input: AnalyzeInput): Promise<AnalyzeProviderResult> {
  if (!process.env.DEEPSEEK_API_KEY) throw new AnalyzeProviderError("分析服务尚未配置。");
  try {
    return await analyzeWithDeepSeek(input);
  } catch {
    throw new AnalyzeProviderError("暂时无法完成分析，请稍后重试。");
  }
}
