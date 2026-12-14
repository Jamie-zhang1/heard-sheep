import { recognize } from "@/lib/vision";
import { z } from "zod";
import type { AnalyzeResult } from "@/lib/types";
import { buildAnalyzeMessages, buildRepairMessages } from "./prompts";
import type { AnalyzeInput, AnalyzeProviderResult } from "./provider";
import { formatZodError, validateAnalyzeResult } from "./schema";

const chatCompletionSchema = z.object({
  choices: z
    .array(
      z.object({
        message: z.object({
          content: z.string()
        })
      })
    )
    .min(1)
});

export async function analyzeWithDeepSeek(input: AnalyzeInput): Promise<AnalyzeProviderResult> {
  const baseUrl = "https://api.deepseek.com";
  const model = "deepseek-v4-pro";
  const apiKey = process.env.DEEPSEEK_API_KEY;
  if (!apiKey) throw new Error("分析服务尚未配置。");
  const images = input.images || (input.imageBase64 ? [input.imageBase64] : []);
  if (!Array.isArray(images) || images.length > 6) throw new Error("图片数量超出限制");
  const rawText = [input.rawText, images.length ? await recognize(images) : ""].join("\n").trim();
  const firstOutput = await requestChatCompletion({
    baseUrl, apiKey, model, messages: buildAnalyzeMessages(rawText, input.source)
  });

  const firstParsed = parseAndValidate(firstOutput);
  if (firstParsed.ok) {
    return withMeta(firstParsed.value, model);
  }

  console.warn("[AI] DeepSeek JSON validation failed, retrying repair");

  const repairedOutput = await requestChatCompletion({
    baseUrl,
    apiKey,
    model,
    messages: buildRepairMessages(rawText, firstOutput, firstParsed.error)
  });

  const repairedParsed = parseAndValidate(repairedOutput);
  if (repairedParsed.ok) {
    return withMeta(repairedParsed.value, model);
  }

  throw new Error(`DeepSeek output validation failed: ${repairedParsed.error}`);
}

function withMeta(result: AnalyzeResult, model: string): AnalyzeProviderResult {
  const meta = {
    provider: "deepseek" as const,
    model,
    fallbackUsed: false
  };

  return {
    result: {
      ...result,
      meta
    },
    meta
  };
}

function parseAndValidate(output: string): { ok: true; value: AnalyzeResult } | { ok: false; error: string } {
  try {
    const json = JSON.parse(extractJson(output));
    return { ok: true, value: validateAnalyzeResult(json) };
  } catch (error) {
    if (error instanceof z.ZodError) {
      return { ok: false, error: formatZodError(error) };
    }
    return { ok: false, error: error instanceof Error ? error.message : "Unknown parse error" };
  }
}

function extractJson(output: string) {
  const trimmed = output.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const candidate = fenced?.[1]?.trim() ?? trimmed;
  const first = candidate.indexOf("{");
  const last = candidate.lastIndexOf("}");
  if (first === -1 || last === -1 || last <= first) {
    throw new Error("Model output does not contain a JSON object");
  }
  return candidate.slice(first, last + 1);
}

type ChatMessage = {
  role: string;
  content: string | Array<{ type: string; text?: string; image_url?: { url: string } }>;
};

async function requestChatCompletion({
  baseUrl,
  apiKey,
  model,
  messages
}: {
  baseUrl: string;
  apiKey: string;
  model: string;
  messages: ChatMessage[];
}) {
  const response = await fetch(baseUrl + "/chat/completions", {
    method: "POST", redirect: "error",
    headers: {Authorization: "Bearer " + apiKey, "Content-Type": "application/json"},
    signal: AbortSignal.timeout(75000),
    body: JSON.stringify({model, messages, temperature: 0.2, response_format: { type: "json_object" }, thinking: { type: "disabled" }})
  });
  if (!response.ok) throw new Error("分析请求失败");
  return chatCompletionSchema.parse(await response.json()).choices[0].message.content;
}
