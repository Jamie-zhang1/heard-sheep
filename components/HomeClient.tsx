"use client";
import { ToolSketch } from "./InkMeadow";
import { RecordKey, RecordingTimeline, timeLabel } from "./RecordingDial";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2, ChevronRight,
  FileAudio,

  Image,

  Pause,
  Play,
  Square,
  Flag,
  X
} from "lucide-react";
import { PwaInstallPrompt } from "./PwaInstallPrompt";
import { SheepVisual } from "./SheepVisual";
import { CloseButton, DeleteConfirmSheet, EmptyState, RecordRow, SelectionToolbar } from "./ui";
import { formatBytes, formatDuration } from "@/lib/format";
import {audioLimitMessage,imageLimitMessage,shortRecording,textState} from "@/lib/intake";
import { MAX_AUDIO_BYTES, MAX_RECORDING_SECONDS } from "@/lib/asr/limits";
import { createSpeechRecognition, isBrowserAsrAvailable } from "@/lib/asr/client";
import { apiPath } from "@/lib/api-path";
import type { AnalyzeResult, Mark, RecordItem, SourceType } from "@/lib/types";

type Overlay =
  | "none"
  | "record"
  | "upload"
  | "paste"
  | "image"
  | "image-text"
  | "understanding-image"
  | "transcribing"
  | "confirm"
  | "analyzing"
  | "mic-error"
  | "short-recording"
  | "transcribe-error"
  | "ai-error"
  | "no-task";

const EXAMPLE_TEXT = "周三前发新版需求说明。演示截图也更新一下。埋点变更先记下来，今天不改。";

type TranscriptDraft = {
  text: string;
  source: SourceType;
  duration?: number;
  audioName?: string;
  asrMeta?: {
    provider: string;
    model?: string;
    fallbackUsed: boolean;
    error?: string;
  };
};

type VisionExtractionResponse = {
  extractedText: string;
  summary?: string;
  meta: {
    provider: "xiaomi-image" | "mock" | "fallback";
    model?: string;
    fallbackUsed: boolean;
    error?: string;
  };
};

export function HomeClient({ records }: { records: RecordItem[] }) {
  const router = useRouter();
  const [recordItems, setRecordItems] = useState(records);
  const [overlay, setOverlay] = useState<Overlay>("none");
  const [selectingRecent, setSelectingRecent] = useState(false);
  const [selectedRecentIds, setSelectedRecentIds] = useState<string[]>([]);
  const [deleteRecentOpen, setDeleteRecentOpen] = useState(false);
  const [deletingRecent, setDeletingRecent] = useState(false);
  const [recorder, setRecorder] = useState<MediaRecorder | null>(null);
  const [recordingStatus, setRecordingStatus] = useState<"recording" | "paused">("recording");
  const [seconds, setSeconds] = useState(0);
  const [interimDisplay, setInterimDisplay] = useState("");
  const [shortBlob, setShortBlob] = useState<Blob | null>(null);
  const [shortDuration, setShortDuration] = useState(0);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploadError, setUploadError] = useState("");
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [imagePreviews, setImagePreviews] = useState<string[]>([]);
  const [imageError, setImageError] = useState("");
  const [imageDebugInfo, setImageDebugInfo] = useState("");
  const [imageText, setImageText] = useState("");
  const [pasteText, setPasteText] = useState("");
  const [pasteError, setPasteError] = useState("");
  const [allowShortAudio,setAllowShortAudio]=useState(false);
  const [allowShortPaste, setAllowShortPaste] = useState(false);
  const [transcript, setTranscript] = useState<TranscriptDraft | null>(null);
  const [confirmedText, setConfirmedText] = useState("");
  const [waiting, setWaiting] = useState(false);
  const [audioDuration,setAudioDuration] = useState<number>();
  const [meter,setMeter] = useState<Array<{time:number;height:number}>>([]);
  const [photoBusy,setPhotoBusy] = useState(false);
  const [photoChanged,setPhotoChanged] = useState(false);
  const [stage,setStage] = useState("");
  const [leave,setLeave] = useState(false);
  const alive=useRef(true);
  const elapsed=useRef(0), started=useRef(0), pausedOnce=useRef(false);
  const totalSeconds=()=> (elapsed.current+(started.current ? performance.now()-started.current : 0))/1000;
  const locked=useRef(false);

  useEffect(()=>{
    if(!uploadFile)return;
    const audio=new Audio(), url=URL.createObjectURL(uploadFile);
    audio.onloadedmetadata=()=>{if(Number.isFinite(audio.duration))setAudioDuration(audio.duration)};
    audio.preload="metadata"; audio.src=url;
    return ()=>{audio.onloadedmetadata=null;URL.revokeObjectURL(url)};
  },[uploadFile]);

  useEffect(()=>{
    if(overlay!=="record"||!recorder||recordingStatus==="paused"||!window.AudioContext)return;
    let ctx:AudioContext|undefined,interval:number|undefined;
    try {
      ctx=new AudioContext();
      const analyser=ctx.createAnalyser();analyser.fftSize=512;
      ctx.createMediaStreamSource(recorder.stream).connect(analyser);
      const buf=new Uint8Array(analyser.fftSize);
      interval=window.setInterval(()=>{
        if(ctx?.state!=="running")return;
        analyser.getByteTimeDomainData(buf);
        const peak=buf.reduce((max,v)=>Math.max(max,Math.abs(v-128)),0);
        const sample={time:totalSeconds(),height:Math.min(60,3+peak*1.1)};
        setMeter(old=>[...old.slice(-111),sample]);
      },100);
    }catch {setMeter([])}
    return ()=>{clearInterval(interval);void ctx?.close()};
  },[overlay,recorder,recordingStatus]);

  useEffect(()=>{
    if(overlay==="none")return;
    const previous=document.activeElement as HTMLElement|null;
    const panel=document.querySelector<HTMLElement>(".mobile-overlay");
    (panel?.querySelector<HTMLElement>("textarea,button:not(:disabled)")||panel)?.focus();
    const key=(e:KeyboardEvent)=>{
      if(e.key==="Escape"){
        if(overlay==="record")setLeave(true);
        else if(!["transcribing","analyzing","understanding-image"].includes(overlay))setOverlay("none");
      }
      if(e.key==="Tab"&&panel){
        const all=Array.from(panel.querySelectorAll<HTMLElement>("button:not(:disabled),input,textarea")).filter(x=>x.offsetWidth);
        if(e.shiftKey&&document.activeElement===all[0]){e.preventDefault();all.at(-1)?.focus()}
        else if(!e.shiftKey&&document.activeElement===all.at(-1)){e.preventDefault();all[0]?.focus()}
      }
    };
    const protect=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=true};
    const back=()=>{history.pushState(history.state,"",location.href);setLeave(true)};
    if(overlay==="record"){history.pushState(history.state,"",location.href);window.addEventListener("popstate",back);window.addEventListener("beforeunload",protect)}
    window.addEventListener("keydown",key);
    return ()=>{window.removeEventListener("keydown",key);window.removeEventListener("popstate",back);window.removeEventListener("beforeunload",protect);previous?.focus()};
  },[overlay]);
  const [lastError, setLastError] = useState("");
  const [transcribeErrorMode, setTranscribeErrorMode] = useState<"retry" | "record" | "upload">("retry");
  const [noTaskRecordId, setNoTaskRecordId] = useState<string | null>(null);
  const [marks, setMarks] = useState<Mark[]>([]);
  const chunksRef = useRef<Blob[]>([]);
  const streamRef = useRef<MediaStream | null>(null);
  const stoppingRef = useRef(false);
  const secondsRef = useRef(0);
  const retryAudioRef = useRef<{ blob: Blob; source: SourceType; duration?: number; audioName?: string } | null>(null);
  const speechRecognitionRef = useRef<ReturnType<typeof createSpeechRecognition> | null>(null);
  const interimTextRef = useRef("");
  const browserAsrRef = useRef(isBrowserAsrAvailable());

  // Start SpeechRecognition when recording starts
  useEffect(() => {
    if (overlay !== "record" || recordingStatus==="paused" || pausedOnce.current) {
      // Cleanup if we leave recording state
      speechRecognitionRef.current?.abort();
      speechRecognitionRef.current = null;
      interimTextRef.current = "";
      return;
    }
    if (!browserAsrRef.current) return;

    interimTextRef.current = "";
    const sr = createSpeechRecognition({
      lang: "zh-CN",
      onInterim: (text) => {
        interimTextRef.current = text;
      }
    });
    speechRecognitionRef.current = sr;
    sr.start();

    return () => {
      sr.abort();
      speechRecognitionRef.current = null;
      interimTextRef.current = "";
    };
  }, [overlay, recordingStatus]);

  useEffect(() => {
    setRecordItems(records);
  }, [records]);

  const recentRecords = useMemo(() => recordItems.slice(0, 3), [recordItems]);
  const selectedRecentVisibleIds = selectedRecentIds.filter((id) => recentRecords.some((record) => record.id === id));
  const allRecentSelected = recentRecords.length > 0 && selectedRecentVisibleIds.length === recentRecords.length;

  useEffect(() => {
    if (overlay !== "record" || recordingStatus !== "recording") return;
    const id = window.setInterval(() => {
      secondsRef.current=totalSeconds();
      setSeconds(secondsRef.current);
    }, 100);
    // Poll interim text for display
    const interimId = window.setInterval(() => {
      const text = interimTextRef.current;
      setInterimDisplay(text);
    }, 300);
    return () => {
      window.clearInterval(id);
      window.clearInterval(interimId);
    };
  }, [overlay, recordingStatus]);

  useEffect(() => {
    alive.current=true;
    return () => {
      alive.current=false; stoppingRef.current=true;
      streamRef.current?.getTracks().forEach(track=>track.stop());
    };
  }, []);

  async function startRecording() {
    if(waiting||recorder)return;
    if (!("MediaRecorder" in window) || !navigator.mediaDevices?.getUserMedia) {
      setLastError("当前浏览器不支持录音，请改用粘贴文字。");
      setOverlay("mic-error");
      return;
    }

    setWaiting(true);setLastError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if(!alive.current){stream.getTracks().forEach(t=>t.stop());return}
      streamRef.current=stream;
      setMarks([]);setLeave(false);setMeter([]);setInterimDisplay("");pausedOnce.current=false;
      const mimeType = pickRecordingMimeType();
      const mediaRecorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      chunksRef.current = [];
      streamRef.current = stream;
      stoppingRef.current = false;
      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      mediaRecorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: mediaRecorder.mimeType || mimeType || "audio/webm" });
        stream.getTracks().forEach((track) => track.stop());
        setRecorder(null);
        if (stoppingRef.current) return;
      const finalDuration = secondsRef.current;
      if(audioLimitMessage(blob,finalDuration)){
        void transcribeAudio(blob,"recording",finalDuration,recordingFileName(blob.type));return;
      }
        if (shortRecording(finalDuration)) {
          speechRecognitionRef.current?.abort();
          speechRecognitionRef.current = null;
          setShortBlob(blob);
          setShortDuration(finalDuration);
          setOverlay("short-recording");
          return;
        }
        // Try to use browser SpeechRecognition result first
        void finishRecordingWithSpeechRecognition(blob, finalDuration);
      };
      mediaRecorder.start();
      started.current=performance.now();elapsed.current=0;
      setRecorder(mediaRecorder);setAllowShortAudio(false);
      setRecordingStatus("recording");
      secondsRef.current = 0;
      setSeconds(0);
      setOverlay("record");
    } catch {
      streamRef.current?.getTracks().forEach(t=>t.stop());
      setLastError("未获得麦克风权限。可以上传录音或粘贴文字。");
      setOverlay("mic-error");
    } finally {setWaiting(false)}
  }



  function togglePause() {
    if (!recorder) return;
    if (recordingStatus === "recording") {
      recorder.pause();
      elapsed.current+=performance.now()-started.current;started.current=0;
      pausedOnce.current=true;setInterimDisplay("");setSeconds(elapsed.current/1000);
      setRecordingStatus("paused");
    } else {
      recorder.resume();started.current=performance.now();
      setRecordingStatus("recording");
    }
  }

  function addMark() {
    if(recorder?.state!=="recording")return;
    const time=Number(totalSeconds().toFixed(3));
    const label = `标记 ${marks.reduce((max,m)=>Math.max(max,Number(m.label?.split(" ")[1])||0),0)+1}`;
    const newMark: Mark = {
      id: `mark_${Date.now()}`,
      time,
      label,
      createdAt: new Date().toISOString()
    };
    setSeconds(time);
    setMarks((prev) => [...prev, newMark]);
  }

  function removeMark(id: string) {
    setMarks((prev) => prev.filter((m) => m.id !== id));
  }

  function finishRecording() {
    if(!recorder || recorder.state==="inactive")return;
    secondsRef.current=totalSeconds();
    recorder.stop();
    recorder.stream.getTracks().forEach(track=>track.stop());
  }

  async function finishRecordingWithSpeechRecognition(blob: Blob, duration: number) {
    const sr = speechRecognitionRef.current;
    speechRecognitionRef.current = null;
    interimTextRef.current = "";

    // Try browser ASR first
    const audioName = recordingFileName(blob.type);
    retryAudioRef.current={blob,source:"recording",duration,audioName};
    if (sr && !pausedOnce.current) {
      try {
        const browserText = await sr.stop();
        if (browserText && browserText.trim().length > 0) {
          const trimmed = browserText.trim();
          const draft: TranscriptDraft = {
            text: trimmed,
            source: "recording",
            duration,
            audioName,
            asrMeta: {
              provider: "browser-web-speech",
              fallbackUsed: false
            }
          };
          setTranscript(draft);
          setConfirmedText(trimmed);
          setOverlay("confirm");
          return;
        }
      } catch (err) {
        console.warn("[ASR] Browser SpeechRecognition failed, falling back to server:", err);
      }
    }

    // Fall back to server-side transcription
    await transcribeAudio(blob, "recording", duration, audioName);
  }

  async function transcribeAudio(blob: Blob, source: SourceType, duration?: number, audioName?: string) {
    const limitMessage = audioLimitMessage(blob, duration);
    if (limitMessage) {
      retryAudioRef.current = null;
      setTranscribeErrorMode(source === "upload" ? "upload" : "record");
      setLastError(limitMessage);
      setOverlay("transcribe-error");
      return;
    }

    setStage("正在转写音频");setOverlay("transcribing");
    setLastError("");
    setTranscribeErrorMode("retry");
    retryAudioRef.current = { blob, source, duration, audioName };
    const formData = new FormData();
    formData.append("audio", blob, audioName ?? "recording.webm");
    formData.append("source", source);
    if (duration) formData.append("duration", String(duration));

    try {
      const response = await fetch(apiPath("/api/transcribe"), {
        method: "POST",
        body: formData
      });
      if (!response.ok) {
        const errorBody = (await response.json().catch(() => null)) as { message?: string } | null;
        setTranscribeErrorMode(response.status === 413 ? (source === "upload" ? "upload" : "record") : "retry");
        setLastError(errorBody?.message || "转写失败，可以重试或手动粘贴文本。");
        setOverlay("transcribe-error");
        return;
      }
      const data = (await response.json()) as {
        text: string;
        duration?: number;
        source: SourceType;
        meta?: {
          provider: string;
          model?: string;
          fallbackUsed: boolean;
          error?: string;
        };
      };
      const draft = {
        text: data.text,
        source: data.source,
        duration: data.duration,
        audioName,
        asrMeta: data.meta
      };
      setTranscript(draft);
      setConfirmedText(data.text);
      setOverlay("confirm");
    } catch {
      setTranscribeErrorMode("retry");
      setLastError("转写失败，可以重试或手动粘贴文本。");
      setOverlay("transcribe-error");
    }
  }

  function handleUploadFile(file: File | null) {
    setUploadError("");setAudioDuration(undefined);setAllowShortAudio(false);
    if (!file) {
      setUploadFile(null);
      return;
    }
    const allowed = ["mp3", "wav", "m4a", "webm", "mp4", "ogg", "aac"];
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    if (!allowed.includes(ext)&&!file.type.startsWith("audio/")) {
      setUploadError("仅支持 mp3 / wav / m4a / webm / mp4 / ogg / aac 格式。");
      setUploadFile(null);
      return;
    }
    const sizeError=audioLimitMessage(file);
    if(sizeError){
      setUploadError(sizeError);
      setUploadFile(null);
      return;
    }
    setUploadFile(file);
  }

  async function startUploadTranscribe() {
    if (!uploadFile) {
      setUploadError("请先选择音频文件。");
      return;
    }
    await transcribeAudio(uploadFile, "upload", audioDuration, uploadFile.name);
  }

  async function submitPaste(force = false) {
    const text = pasteText.trim();
    setPasteError("");
    if (textState(text)==="empty") {
      setPasteError("请输入一段口头交代内容。");
      return;
    }
    if (textState(text)==="long") {
      setPasteError("已超出 "+(text.length-8000)+" 字，请缩短后再试。");
      return;
    }
    if (textState(text)==="short" && !force && !allowShortPaste) {
      setAllowShortPaste(true);
      setPasteError("内容较短，可能无法生成完整任务。可以补充内容，或再次点击继续生成。");
      return;
    }
    const draft = { text, source: "paste" as const };
    setTranscript(draft);
    setConfirmedText(text);
    await analyzeAndSave(draft, text);
  }

  async function handleImageFiles(files:FileList|null) {
    if(!files?.length||photoBusy)return;
    setPhotoBusy(true);
    const valid:File[]=[], errors:string[]=[], previews:string[]=[];
    for(const f of Array.from(files)){
      const issue=imageLimitMessage(f,imageFiles.length+valid.length);
      if(issue){errors.push(issue);continue}
      try{
        const url=await new Promise<string>((resolve,reject)=>{
          const r=new FileReader();r.onload=()=>resolve(String(r.result));r.onerror=reject;r.readAsDataURL(f);
        });
        const image=new window.Image();image.src=url;await image.decode();
        valid.push(f);previews.push(url);
      }catch{errors.push(f.name+" 无法读取")}
    }
    setImageFiles(prev=>[...prev,...valid]);setImagePreviews(prev=>[...prev,...previews]);
    if(valid.length)setPhotoChanged(true);
    setImageError(errors.join("。"));setPhotoBusy(false);
  }
  function removeImageFile(index:number) {
    setImageFiles(prev=>prev.filter((_,i)=>i!==index));
    setImagePreviews(prev=>prev.filter((_,i)=>i!==index));setPhotoChanged(true);
  }
  async function submitImage(){
    if(!imageFiles.length||photoBusy)return;
    if(imageText&&!window.confirm("重新识别会替换当前核对文字。继续吗？"))return;
    setOverlay("understanding-image");setImageError("");
    const parts:string[]=[],errors:string[]=[];let mock=false;
    for(const [i,url] of imagePreviews.entries()){
      setStage("正在识别第 "+(i+1)+" / "+imageFiles.length+" 张");
      try{
        const file=imageFiles[i];
        const r=await fetch(apiPath("/api/vision/extract-text"),{
          method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({imageBase64:url,mimeType:file.type,filename:file.name})
        });
        if(!r.ok)throw Error();
        const data:VisionExtractionResponse=await r.json();
        if(!data.extractedText?.trim())throw Error();
        mock ||= data.meta?.provider==="mock"||!!data.meta?.fallbackUsed;
        parts.push("【图片 "+(i+1)+"】\n"+data.extractedText.trim());
      }catch{errors.push("第 "+(i+1)+" 张未能识别，请手动补充。")}
    }
    setImageDebugInfo(mock?"示例结果 · 请核对后再使用":"");
    if(parts.length){setImageText(parts.join("\n\n"));setPhotoChanged(false)}
    setImageError(errors.join(" "));setOverlay("image-text");
  }

  async function submitImageText(force = false) {
    const text = imageText.trim();
    setImageError("");
    if (textState(text)==="empty") {
      setImageError("请输入从图片中看到的文字内容。");
      return;
    }
    if (textState(text)==="long") {
      setImageError("已超出 "+(text.length-8000)+" 字，请缩短后再试。");
      return;
    }
    if (textState(text)==="short" && !force) {
      setImageError("内容较短，可能无法生成完整任务。再次点击可继续生成。");
      return;
    }
    const draft = {
      text,
      source: "image" as const,
      audioName: imageFiles.map((file) => file.name).join(", ")
    };
    setTranscript(draft);
    setConfirmedText(text);
    await analyzeAndSave(draft, text);
  }

  async function analyzeAndSave(draft = transcript, text = confirmedText) {
    if (!draft || !text.trim()||locked.current) return;
    if((draft.source==="recording"||draft.source==="upload")&&textState(text)==="short"&&!allowShortAudio){
      setAllowShortAudio(true);setLastError("内容较短，可以补充文字或再次确认生成。");return;
    }
    if(textState(text)==="long"){setLastError("已超出 "+(text.trim().length-8000)+" 字");return}
    locked.current=true;setStage("正在生成候选任务");setOverlay("analyzing");
    setLastError("");
    try {
      const analysisResponse = await fetch(apiPath("/api/analyze"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ raw_text: text.trim(), source: draft.source })
      });
      if (!analysisResponse.ok) throw new Error("analyze failed");
      const analysis = (await analysisResponse.json()) as AnalyzeResult;
      setStage("正在保存记录");
      const saveResponse = await fetch(apiPath("/api/records"), {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source: draft.source,
          rawText: text.trim(),
          transcriptText: text.trim(),
          audioName: draft.audioName,
          audioDuration: draft.duration,
          analysis,
          marks: draft.source==="recording" && marks.length ? marks : undefined
        })
      });
      if (!saveResponse.ok) throw new Error("save failed");
      const { record } = (await saveResponse.json()) as { record: RecordItem };
      if (analysis.tasks.length === 0) {
        setNoTaskRecordId(record.id);
        setOverlay("no-task");
        router.refresh();
        return;
      }
      router.push(`/result/${record.id}?tab=tasks`);
    } catch {
      setLastError("任务计划生成失败，请稍后重试。");
      setOverlay("ai-error");
    } finally {locked.current=false}
  }

  async function addManualTask() {
    if (!noTaskRecordId) return;
    const response = await fetch(apiPath("/api/tasks"), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        recordId: noTaskRecordId,
        title: "手动添加任务",
        description: "请补充任务描述。",
        priority: "medium",
        sourceEvidence: "未识别出明确待办，用户手动添加。",
        needConfirm: true,
        confidence: "medium",
        status: "todo",
        steps: [],
        missingInfo: ["任务目标需要补充"],
        confirmQuestions: ["这条任务的交付物和截止时间是什么？"],
        labels: ["note", "sheep_warn"]
      })
    });
    if (!response.ok) return;
    const { task } = (await response.json()) as { task: { id: string } };
    router.push(`/task/${task.id}`);
  }

  function toggleRecentSelected(id: string) {
    setSelectedRecentIds((items) => (items.includes(id) ? items.filter((item) => item !== id) : [...items, id]));
  }

  function toggleAllRecent() {
    setSelectedRecentIds(allRecentSelected ? [] : recentRecords.map((record) => record.id));
  }

  async function deleteSelectedRecentRecords() {
    if (!selectedRecentVisibleIds.length) return;
    setDeletingRecent(true);
    try {
      for (const id of selectedRecentVisibleIds) {
        const r=await fetch(apiPath(`/api/records/${id}`),{method:"DELETE"});if(!r.ok)throw Error();
      }
      setRecordItems((items) => items.filter((record) => !selectedRecentVisibleIds.includes(record.id)));
      setSelectedRecentIds([]);
      setSelectingRecent(false);
      setDeleteRecentOpen(false);
      router.refresh();
    } catch {router.refresh();window.alert('删除未完成，请重新核对记录。')} finally {
      setDeletingRecent(false);
    }
  }

  return (
    <>
      <main className="safe-scroll px-5 recorder-home" inert={overlay!=="none"}>
        <header className="home-head">
          <div className="brandname">
            <svg viewBox="0 0 36 30" width="32" height="28" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M2 20C4 12 11 7 13 10C16 15 7 21 8 14C9 7 19 2 22 7C25 12 14 22 15 15C17 6 31 7 29 15C27 23 11 27 10 22C10 18 20 16 27 23" stroke="currentColor" strokeWidth="2.7"/>
              <path d="M28 6l3-4m.8 7 3.2-1" stroke="currentColor" strokeWidth="2.8"/>
            </svg>
            听到了咩
          </div>
          <button onClick={()=>router.push("/tasks?filter=todo")}><CheckCircle2 size={17}/>待办 <strong>{recordItems.flatMap(item=>item.tasks).filter(t=>t.status!=="done").length}</strong></button>
        </header>
        <div className="home-grid">
          <section className="capture" aria-labelledby="start-title">
            <h1 id="start-title">有什么要记下来？<svg viewBox="0 0 113 9" fill="currentColor" aria-hidden="true">
              <path d="M2 7C18 1 82-2 112 5Q58 3 3 8ZM44 8Q62 5 103 7Q68 7 44 9Z"/>
            </svg></h1>
            <RecordKey waiting={waiting} start={startRecording}/>
            <p id="record-help" role="status">{waiting?"允许使用麦克风后开始录音":"最长 8 分钟，结束后可以先改文字"}</p>
            <div className="secondary">
              <button disabled={waiting} onClick={()=>setOverlay("upload")}><ToolSketch kind="audio"/>上传音频</button>
              <button disabled={waiting} onClick={()=>setOverlay("paste")}><ToolSketch kind="text"/>粘贴文字</button>
              <button disabled={waiting} onClick={()=>setOverlay("image")}><ToolSketch kind="image"/>识别图片</button>
            </div>
          </section>
          <section className="recent" aria-labelledby="recent-heading">
            <header className="recent-head">
              <h2 id="recent-heading">最近记录</h2>
              {recentRecords.length>0&&<button onClick={()=>{setSelectingRecent(v=>!v);setSelectedRecentIds([])}}>{selectingRecent?"完成":"管理"}</button>}
              <button onClick={()=>router.push("/history")}>查看全部 <ChevronRight size={14}/></button>
            </header>
        {selectingRecent && recentRecords.length > 0 && (
          <SelectionToolbar
            selectedCount={selectedRecentVisibleIds.length}
            allSelected={allRecentSelected}
            deleting={deletingRecent}
            onToggleAll={toggleAllRecent}
            onDelete={() => setDeleteRecentOpen(true)}
          />
        )}
        <div>
          {recentRecords.length ? (
            recentRecords.map((record) => (
              <RecordRow
                key={record.id}
                record={record}
                href={`/result/${record.id}`}
                showProgress
                selectionMode={selectingRecent}
                selected={selectedRecentIds.includes(record.id)}
                onSelect={() => toggleRecentSelected(record.id)}
              />
            ))
          ) : (
            <p className="recent-empty">录完第一段，这里会留下原话和整理结果。</p>
          )}
        </div>
          <PwaInstallPrompt />
          </section>
        </div>
        <p className="privacy">转写与分析可能调用外部模型，记录保存在服务端。请勿提交敏感信息。</p>
      </main>

      {overlay==="record" && (
        <div className="mobile-overlay live-layer" role="dialog" aria-modal="true" aria-label="录音">
          <section className="record-state recording-live" data-paused={recordingStatus==="paused"}>
            <header className="listen-head">
              <div className="brandname"><SheepVisual size="sm" decorative motion="none"/>听到了咩</div>
              <button aria-label="退出录音" onClick={()=>setLeave(true)}><X size={21}/></button>
            </header>
            <div className="listen-layout">
              <div className="listen-primary">
                <span role="status" className={recordingStatus==="paused"?"pause-flag":"live"}>{recordingStatus==="paused"?"已暂停":"录音中"}</span>
                <div className="listen-clock" role="timer">{timeLabel(seconds)}</div>
                <RecordingTimeline time={seconds} peaks={meter} marks={marks} paused={recordingStatus==="paused"}/>
                <div className="limit-hint">
                  <span className={seconds>=MAX_RECORDING_SECONDS-30?"near-limit":""}>{seconds>=MAX_RECORDING_SECONDS-30?"接近或已达上限，请结束录音":"上限 8 分钟 · 4 MiB"}</span>
                  <span>{marks.length} 个标记</span>
                </div>
              </div>
              <section className="listen-notes" aria-label="录音内容">
                <h2>实时文字</h2>
                <p className={interimDisplay?"has-words":""}>{interimDisplay||(recordingStatus==="paused"?"已暂停":pausedOnce.current?"结束后统一转写":"等待语音输入，结束后可核对")}</p>
                {marks.length>0&&<div className="listen-marks">{marks.map(m=>
                  <button type="button" className="mark" key={m.id} aria-label={"删除"+m.label+" "+timeLabel(m.time)} onClick={()=>removeMark(m.id)}>
                    <Flag size={14}/>{timeLabel(m.time)}<X size={13}/>
                  </button>)}</div>}
              </section>
            </div>
            <div className="controls" data-leaving={leave}>
              {leave?<><button onClick={()=>setLeave(false)}>继续录制</button><button className="finish" onClick={finishRecording}>结束录音</button></>:<>
                <button onClick={togglePause}>{recordingStatus==="paused"?<><Play/>继续</>:<><Pause/>暂停</>}</button>
                <button className="finish" onClick={finishRecording}><span><Square size={21} fill="currentColor"/></span>结束</button>
                <button disabled={recordingStatus==="paused"} onClick={addMark}><Flag/>标记</button>
              </>}
            </div>
          </section>
        </div>
      )}
      {overlay === "upload" && (
        <FullOverlay>
          <PanelHeader title="上传音频" subtitle="支持 mp3 / wav / m4a / webm / mp4 / ogg / aac 格式" onClose={() => setOverlay("none")} />
          <div className="px-6">
            <label className="block cursor-pointer rounded-2xl border-2 border-dashed border-brand/40 bg-white px-5 py-10 text-center shadow-card transition hover:bg-brand-light/40 active:scale-[0.99] active:border-brand">
              <input
                type="file"
                accept=".mp3,.wav,.m4a,.webm,.mp4,.ogg,.aac,audio/*"
                className="hidden"
                onChange={(event) => handleUploadFile(event.target.files?.[0] ?? null)}
              />
              <FileAudio className="mx-auto mb-2 text-neutral-400" size={42} />
              <p className="text-sm font-semibold text-muted">选择音频文件</p>
              <p className="mt-1 text-[11px] text-neutral-400">单个音频不超过 {formatBytes(MAX_AUDIO_BYTES)}，失败时可粘贴文字</p>
            </label>
            {uploadFile && (
              <div className="mt-4 rounded-2xl border border-brand-light bg-brand-light/45 p-4">
                <div>{uploadFile.name} {audioDuration!=null?formatDuration(Math.round(audioDuration)):""}</div>
                <div className="mt-1 text-xs text-neutral-400">{formatBytes(uploadFile.size)}</div>
              </div>
            )}
            {uploadError && <p className="mt-3 text-xs font-semibold text-ink">{uploadError}</p>}
          </div>
          <div className="flex-1" />
          <div className="safe-bottom-pad flex gap-2 px-6">
            <button onClick={() => setOverlay("none")} className="rounded-xl px-4 py-3 text-sm font-semibold text-muted transition active:bg-surface-2">
              取消
            </button>
            <button onClick={startUploadTranscribe} className="flex-1 rounded-xl bg-brand px-4 py-3 text-sm font-bold text-white shadow-btn transition active:scale-[0.99]">
              开始转写
            </button>
          </div>
        </FullOverlay>
      )}

      {overlay === "paste" && (
        <FullOverlay>
          <PanelHeader title="粘贴文字" subtitle="粘贴微信转文字、会议转写稿或口头交代内容" onClose={() => setOverlay("none")} />
          <div className="px-6">
            <textarea
              value={pasteText}
              onChange={(event) => {
                setPasteText(event.target.value);
                setPasteError("");
                setAllowShortPaste(false);
              }}
              className="h-[210px] w-full resize-none rounded-2xl border border-line bg-white p-3.5 text-sm leading-7 outline-none transition focus:border-brand"
              placeholder="在这里粘贴或输入内容..."
            />
            <div className="text-sm text-muted">{pasteText.trim().length} / 8000 字</div>
            {pasteError && <div className="mt-2 text-xs font-semibold leading-5 text-ink">{pasteError}</div>}
          </div>
          <div className="mt-3 flex gap-2 px-6">
            <button
              onClick={() => {
                setPasteText(EXAMPLE_TEXT);
                setPasteError("");
                setAllowShortPaste(false);
              }}
              className="rounded-full border border-line bg-white px-3.5 py-1.5 text-xs font-semibold text-muted"
            >
              示例文本
            </button>
            <button
              onClick={() => {
                setPasteText("");
                setPasteError("");
                setAllowShortPaste(false);
              }}
              className="rounded-full border border-line bg-white px-3.5 py-1.5 text-xs font-semibold text-muted"
            >
              清空
            </button>
          </div>
          <div className="flex-1" />
          <div className="safe-bottom-pad flex gap-2 px-6">
            <button onClick={() => setOverlay("none")} className="rounded-xl px-4 py-3 text-sm font-semibold text-muted transition active:bg-surface-2">
              取消
            </button>
            <button
              onClick={() => submitPaste(allowShortPaste)}
              className="flex-1 rounded-xl bg-brand px-4 py-3 text-sm font-bold text-white shadow-btn transition active:scale-[0.99]"
            >
              生成候选任务
            </button>
          </div>
        </FullOverlay>
      )}

      {overlay === "image" && (
        <FullOverlay>
          <PanelHeader title="识别图片" subtitle="上传聊天截图、会议截图等，AI 自动识别内容" onClose={() => setOverlay("none")} />
          <div className="px-6">
            <label className="block cursor-pointer rounded-2xl border-2 border-dashed border-brand/40 bg-white px-5 py-8 text-center shadow-card transition hover:bg-brand-light/40 active:scale-[0.99] active:border-brand">
              <input
                type="file"
                accept=".png,.jpg,.jpeg,.webp,image/*"
                multiple
                className="hidden"
                disabled={photoBusy} onChange={e=>{void handleImageFiles(e.currentTarget.files);e.currentTarget.value=""}}
              />
              <Image className="mx-auto mb-2 text-neutral-400" size={42} />
              <p className="text-sm font-semibold text-muted">选择或继续添加图片</p>
              <p className="mt-1 text-[11px] text-neutral-400">支持多选，最多 9 张，PNG / JPG / WebP</p>
            </label>
            <label className="mt-2 inline-flex min-h-10 cursor-pointer items-center justify-center rounded-full border border-line bg-white px-4 text-xs font-bold text-muted transition active:bg-surface-2">
              手机拍照上传
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                disabled={photoBusy} onChange={e=>{void handleImageFiles(e.currentTarget.files);e.currentTarget.value=""}}
              />
            </label>
            {imagePreviews.length > 0 && (
              <div className="mt-4 grid grid-cols-3 gap-2">
                {imagePreviews.map((preview, index) => (
                  <div key={index} className="relative">
                    <img
                      src={preview}
                      alt={`预览 ${index + 1}`}
                      className="h-24 w-full rounded-xl object-cover"
                    />
                    <button
                      aria-label={"删除第 "+(index+1)+" 张图片"} onClick={() => removeImageFile(index)}
                      className="absolute -right-1 -top-1 flex !h-5 !min-h-5 !w-5 !min-w-5 items-center justify-center rounded-full bg-red-500 p-0 text-white"
                    >
                      <X size={12} />
                    </button>
                    <div className="mt-1 truncate text-[10px] text-neutral-400">
                      {index+1}. {imageFiles[index]?.name}
                    </div>
                  </div>
                ))}
              </div>
            )}
            {imageError && <p className="mt-3 text-xs font-semibold text-ink">{imageError}</p>}
            {imageText&&<button className="text-brand" onClick={()=>setOverlay("image-text")}>{photoChanged?"图片有变动，已保留原文字 · ":""}继续核对文字</button>}
          </div>
          <div className="flex-1" />
          <div className="safe-bottom-pad flex gap-2 px-6">
            <button onClick={()=>setOverlay("none")} className="px-4">
              取消
            </button>
            <button
              onClick={submitImage} disabled={!imageFiles.length||photoBusy} className="bg-brand text-white px-3">
              {photoBusy?"正在读取…":"识别 "+imageFiles.length+" 张图片"}
            </button>
          </div>
        </FullOverlay>
      )}

      {overlay === "image-text" && (
        <FullOverlay>
          <PanelHeader
            title="确认图片文字"
              subtitle="按图号核对，删除重复句并补充遗漏"
            onClose={() => setOverlay("none")}
          />
          <div className="space-y-3 px-6">
            {imagePreviews.length > 0 && (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {imagePreviews.map((preview, index) => (
                  <img
                    key={index}
                    src={preview}
                    alt={`图片 ${index + 1}`}
                    className="h-20 w-20 shrink-0 rounded-2xl border border-line object-cover"
                  />
                ))}
              </div>
            )}
            <textarea
              value={imageText}
              onChange={e=>{setImageText(e.target.value);setImageError("")}}
              placeholder="把截图里的聊天记录、会议纪要或口头交代文字粘贴到这里..."
              className="h-[300px] w-full resize-none rounded-2xl border border-line bg-white p-4 text-[13px] leading-7 outline-none transition focus:border-brand"
            />
            {imageError && <p className="text-xs font-semibold leading-5 text-ink">{imageError}</p>}
            {imageDebugInfo && (
              <p className="rounded-xl bg-surface-2 px-3 py-2 text-[11px] font-semibold leading-5 text-muted">
                {imageDebugInfo}
              </p>
            )}
          </div>
          <div className="flex-1" />
          <div className="safe-bottom-pad flex gap-2 px-6">
            <button
              onClick={() => setOverlay("image")}
              className="rounded-xl px-4 py-3 text-sm font-semibold text-muted transition active:bg-surface-2"
            >
              返回图片
            </button>
            <button
              onClick={()=>submitImageText(imageError.startsWith("内容较短"))}
              className="flex-1 rounded-xl bg-brand px-4 py-3 text-sm font-bold text-white shadow-btn transition active:scale-[0.99]"
            >
              用文字生成候选任务
            </button>
          </div>
        </FullOverlay>
      )}

      {overlay === "transcribing" && (
        <ProcessingOverlay title={stage}/>
      )}

      {overlay === "understanding-image" && (
        <ProcessingOverlay title={stage}/>
      )}

      {overlay === "confirm" && transcript && (
        <FullOverlay>
          <PanelHeader title="核对原话" subtitle="你可以先检查和修改转写内容" onClose={() => setOverlay("none")} />
          <div className="transcript-info flex flex-wrap gap-2 px-6 pb-3">
            <span className="rounded-full border border-line px-2.5 py-1 text-[11px] font-semibold text-muted">
              {transcript.source === "recording" ? "录音" : "上传"}
            </span>
            {transcript.duration && (
              <span className="rounded-full border border-line px-2.5 py-1 text-[11px] font-semibold text-muted">
                {formatDuration(Math.round(transcript.duration))}
              </span>
            )}
            {transcript.source==="recording"&&marks.length>0&&<span className="marked-count"><Flag size={14}/>{marks.length} 个标记</span>}
            {(transcript.asrMeta?.fallbackUsed||transcript.asrMeta?.provider==="mock")&&<span className="mark">示例结果</span>}
          </div>
          <div className="px-6">
            <textarea
              aria-label="核对原话"
              value={confirmedText}
              onChange={(event) => {setConfirmedText(event.target.value);setAllowShortAudio(false);setLastError("")}}
              className="h-[260px] w-full resize-none rounded-2xl border border-line bg-white p-3.5 text-[13px] leading-7 outline-none transition focus:border-brand"
            />
            {lastError&&<p role="alert">{lastError}</p>}
          </div>
          <div className="flex-1" />
          <div className="safe-bottom-pad space-y-2 px-6">
            <button disabled={!confirmedText.trim()} onClick={() => analyzeAndSave()} className="w-full rounded-xl bg-brand px-4 py-3 text-sm font-bold text-white shadow-btn transition active:scale-[0.99]">
              生成候选任务
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => {
                  const retry = retryAudioRef.current;
                  if(retry)void transcribeAudio(retry.blob, retry.source, retry.duration, retry.audioName);
                  else setConfirmedText(transcript.text);
                }}
                className="rounded-xl border border-line bg-white px-4 py-3 text-sm font-bold transition active:bg-surface-2"
              >
                {retryAudioRef.current?"重新转写":"恢复原话"}
              </button>
              <button onClick={() => setOverlay("none")} className="rounded-xl px-4 py-3 text-sm font-semibold text-muted transition active:bg-surface-2">
                返回
              </button>
            </div>
          </div>
        </FullOverlay>
      )}

      {overlay === "analyzing" && (
        <ProcessingOverlay title={stage}/>
      )}

      {overlay === "mic-error" && (
        <FullOverlay>
          <PanelHeader title="无法访问麦克风" subtitle={lastError} onClose={()=>setOverlay("none")}/>
          <div className="p-6 grid gap-4">
            <button className="bg-brand text-white" disabled={waiting} onClick={startRecording}>{waiting?"等待授权…":"重新授权"}</button>
            <button onClick={()=>setOverlay("paste")}>粘贴文字</button>
            <button onClick={()=>setOverlay("upload")}>上传音频</button>
          </div>
        </FullOverlay>
      )}

      {overlay === "short-recording" && (
        <ErrorOverlay
          title="录音内容较短"
          description="录音内容较短，可能无法识别完整任务。"
          primaryLabel="重新录音"
          onPrimary={() => {
            setShortBlob(null);
            void startRecording();
          }}
          secondaryLabel="继续处理"
          onSecondary={() => shortBlob && transcribeAudio(shortBlob, "recording", shortDuration, recordingFileName(shortBlob.type))}
          icon="warn"
        />
      )}

      {overlay === "transcribe-error" && (
        <ErrorOverlay
          title="转写失败了"
          description={lastError || "可以重试或手动粘贴文本。"}
          primaryLabel={transcribeErrorMode === "record" ? "重新录音" : transcribeErrorMode === "upload" ? "重新选择音频" : "重新转写"}
          onPrimary={() => {
            if (transcribeErrorMode === "record") {
              void startRecording();
              return;
            }
            if (transcribeErrorMode === "upload") {
              setOverlay("upload");
              return;
            }
            const retry = retryAudioRef.current;
            if (retry) void transcribeAudio(retry.blob, retry.source, retry.duration, retry.audioName);
          }}
          secondaryLabel="粘贴文字"
          onSecondary={() => setOverlay("paste")}
          icon="fail"
        />
      )}

      {overlay === "ai-error" && (
        <ErrorOverlay
          title="任务计划生成失败"
          description={lastError || "请稍后重试。"}
          primaryLabel="重新生成"
          onPrimary={() => analyzeAndSave()}
          secondaryLabel="返回转写确认页"
          onSecondary={() => setOverlay("confirm")}
          icon="warn"
        />
      )}

      {overlay === "no-task" && (
        <ErrorOverlay
          title="未发现明确待办"
          description="这段内容里没有发现明确待办，你可以手动添加任务，或返回修改文本。"
          primaryLabel="手动添加任务"
          onPrimary={addManualTask}
          secondaryLabel="返回修改文本"
          onSecondary={() => setOverlay(transcript?.source === "paste" ? "paste" : "confirm")}
          icon="ok"
        />
      )}

      {deleteRecentOpen && (
        <DeleteConfirmSheet
          title="删除所选记录"
          description={`会删除 ${selectedRecentVisibleIds.length} 条分析记录、候选任务和已加入任务，历史页与任务页也会同步移除。`}
          deleting={deletingRecent}
          onCancel={() => setDeleteRecentOpen(false)}
          onConfirm={deleteSelectedRecentRecords}
        />
      )}
    </>
  );
}

function FullOverlay({children}:{children:React.ReactNode}){
  return <div className="mobile-overlay" role="dialog" aria-modal="true" tabIndex={-1}><div className="panel">{children}</div></div>
}

function PanelHeader({ title, subtitle, onClose }: { title: string; subtitle?: string; onClose: () => void }) {
  return (
    <div className="relative shrink-0 px-16 pb-4 pt-5 text-center">
      <CloseButton onClick={onClose} className="absolute right-6 top-5" />
      <h2 className="truncate text-lg font-black">{title}</h2>
      {subtitle && <p className="mx-auto mt-1 max-w-[240px] text-xs leading-5 text-muted">{subtitle}</p>}
    </div>
  );
}

function ProcessingOverlay({title}:{title:string}){
  return <FullOverlay><div className="m-auto p-8" role="status">{title}…</div></FullOverlay>
}

function ErrorOverlay({
  title,
  description,
  primaryLabel,
  onPrimary,
  secondaryLabel,
  onSecondary,
  icon
}: {
  title: string;
  description: string;
  primaryLabel: string;
  onPrimary: () => void;
  secondaryLabel: string;
  onSecondary: () => void;
  icon: "mic" | "warn" | "fail" | "ok";
}) {
  return (
    <FullOverlay>
      <div className="flex flex-1 flex-col items-center justify-center px-8 text-center">
        <SheepVisual variant={icon === "ok" ? "success" : icon === "mic" ? "question" : "error"} size="lg" className="mb-5" motion={icon === "ok" ? "bounce" : "soft"} />
        <div className="text-base font-bold">{title}</div>
        <p className="mb-6 mt-2 max-w-[280px] text-[13px] leading-6 text-muted">{description}</p>
        <div className="w-full max-w-[260px] space-y-2">
          <button onClick={onPrimary} className="w-full rounded-xl bg-brand px-4 py-3 text-sm font-bold text-white shadow-btn transition active:scale-[0.99]">
            {primaryLabel}
          </button>
          <button onClick={onSecondary} className="w-full rounded-xl border border-line bg-white px-4 py-3 text-sm font-bold transition active:bg-surface-2">
            {secondaryLabel}
          </button>
        </div>
      </div>
    </FullOverlay>
  );
}

function pickRecordingMimeType() {
  if (typeof MediaRecorder === "undefined" || typeof MediaRecorder.isTypeSupported !== "function") {
    return "";
  }

  return (
    [
      "audio/webm;codecs=opus",
      "audio/webm",
      "audio/mp4",
      "audio/ogg;codecs=opus",
      "audio/ogg"
    ].find((type) => MediaRecorder.isTypeSupported(type)) ?? ""
  );
}

function recordingFileName(mimeType?: string) {
  const type = mimeType?.toLowerCase() ?? "";
  if (type.includes("mp4")) return "recording.mp4";
  if (type.includes("ogg")) return "recording.ogg";
  if (type.includes("mpeg")) return "recording.mp3";
  if (type.includes("wav")) return "recording.wav";
  return "recording.webm";
}
