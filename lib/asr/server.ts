import { AsrProviderError, type TranscribeInput, type TranscribeResult } from "./provider";

export async function transcribeAudio(input: TranscribeInput): Promise<TranscribeResult> {
  const key = process.env.DEEPSEEK_API_KEY;
  if (!key || !input.file) throw new AsrProviderError("转写服务尚未配置。");
  const file = input.file instanceof File ? input.file : new Blob([new Uint8Array(input.file)]);
  const data = new FormData();
  data.append("file", file, "audio.wav");
  const res = await fetch("https://api.deepseek.com/v1/tools/asr", {
    method: "POST", body: data, redirect: "error",
    signal: AbortSignal.timeout(90000), headers: {Authorization: "Bearer " + key}
  });
  if (!res.ok) throw new AsrProviderError("转写请求失败。");
  const result = await res.json();
  if (typeof result?.text !== "string") throw new AsrProviderError("转写服务没有返回文字。");
  return {text: result.text.trim(), duration: result.duration_ms / 1000 || input.duration, source: input.source, provider:"deepseek", model:"asr", fallbackUsed:false};
}
