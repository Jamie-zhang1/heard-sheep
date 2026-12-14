import { MAX_RECORDING_SECONDS } from "./limits";

// Convert browser recordings locally. Keep each PCM payload below 4 MiB.
export async function toWavChunks(blob: Blob) {
  const hz = 16000, step = 100 * hz;
  const ctx = new OfflineAudioContext(1, 1, hz);
  const audio = await ctx.decodeAudioData(await blob.arrayBuffer());
  if (!audio.length || audio.duration > MAX_RECORDING_SECONDS + 1) throw new Error("音频时长异常");
  const pcm = audio.getChannelData(0);
  const chunks: {file: Blob; seconds: number}[] = [];
  for (let i = 0; i < pcm.length; i += step) {
    const n = Math.min(step, pcm.length - i);
    const data = new DataView(new ArrayBuffer(44 + n * 2));
    const tag = (offset: number, str: string) => {
      for (let j = 0; j < str.length; j++) data.setUint8(offset + j, str.charCodeAt(j));
    };
    tag(0, "RIFF"); data.setUint32(4, 36 + n * 2, true);
    tag(8, "WAVEfmt "); data.setUint32(16, 16, true);
    data.setUint16(20, 1, true); data.setUint16(22, 1, true);
    data.setUint32(24, hz, true); data.setUint32(28, hz * 2, true);
    data.setUint16(32, 2, true); data.setUint16(34, 16, true);
    tag(36, "data"); data.setUint32(40, n * 2, true);
    for (let j = 0; j < n; j++) {
      const v = Math.min(1, Math.max(-1, pcm[i + j]));
      data.setInt16(44 + j * 2, Math.round(v * 32767), true);
    }
    chunks.push({file: new Blob([data.buffer], {type: "audio/wav"}), seconds: n / hz});
  }
  return chunks;
}
