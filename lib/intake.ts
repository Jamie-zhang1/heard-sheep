import { MAX_AUDIO_BYTES, MAX_RECORDING_SECONDS, formatDurationLimit } from "./asr/limits";
import {formatBytes,formatDuration} from "./format";

export function audioLimitMessage(blob: Pick<Blob,'size'>, duration?: number) {
  if (blob.size > MAX_AUDIO_BYTES) {
    return `音频文件 ${formatBytes(blob.size)}，超过 4 MiB 上限 ${blob.size - MAX_AUDIO_BYTES} 字节。请缩短录音、压缩音频，或改用粘贴文字。`;
  }
  if (duration && duration > MAX_RECORDING_SECONDS) {
    return `录音时长 ${formatDuration(duration)}，超过当前上限 ${formatDurationLimit()}。请分段录音，或改用粘贴文字。`;
  }
  return "";
}

export function shortRecording(seconds:number) {
  return seconds < 5;
}

export function imageLimitMessage(file:Pick<File,"type"|"name"|"size">,count:number) {
  if(!/^image\/(png|jpe?g|webp)$/.test(file.type))return file.name+" 格式不支持";
  if(file.size>10*1024*1024)return file.name+" 超过 10 MiB";
  if(count>=9)return file.name+" 超过 9 张上限";
  return "";
}

export function textState(value:string){
  const n=value.trim().length;
  return !n?"empty":n<20?"short":n>8000?"long":"ready";
}
