import { InkMeadow } from "./InkMeadow";
import { SheepVisual } from "./SheepVisual";
import { MAX_RECORDING_SECONDS } from "@/lib/asr/limits";

type MarkTime = {time:number};
type Peak = MarkTime & {height:number};

export function timeLabel(seconds:number) {
  const t=Math.max(0, Math.floor(seconds));
  return [Math.floor(t/60),t%60].map(n=>String(n).padStart(2,"0")).join(":");
}

export function RecordKey({waiting,start}:{waiting:boolean;start:()=>void}){
  return <div className="record-key" data-waiting={waiting}>
    <InkMeadow/>
    <button type="button" className="talk-key" onClick={start} disabled={waiting}
      aria-busy={waiting} aria-label={waiting?"等待麦克风授权":"开始录音"} aria-describedby="record-help">
      <SheepVisual size="md" className="watching" decorative motion="none"/>
      <svg className="print-face" viewBox="0 0 208 64" preserveAspectRatio="none" fill="currentColor" aria-hidden="true">
        <path d="M31 3C65 4 135-1 172 2C191 2 206 11 206 31C207 52 190 62 174 61C142 60 69 65 30 62C11 62 1 48 2 32C2 16 12 4 31 3Z"/>
        <path d="M7 19Q15 1 38 4L158 1Q192-1 201 14Q194 3 154 4L40 6Q18 5 7 19ZM4 44Q8 65 51 63L164 62Q204 63 204 38Q199 65 163 60L49 61Q13 63 4 44Z"/>
      </svg>
      <span className="key-face">
        <svg viewBox="0 0 40 40" aria-hidden="true" fill="currentColor">
          <rect x="13.5" y="3" width="13" height="22" rx="6.5"/>
          <path d="M8.5 18v1a11.5 11.5 0 0 0 23 0v-1M20 31v5m-5 0h10" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round"/>
        </svg>
      </span>
      <span className="caption">{waiting?"等待麦克风授权…":"开始录音"}</span>
    </button>
  </div>
}

// Each fifth-of-a-second tick has a fixed time. At the cursor the last ten
// seconds of microphone measurements move past it, independent of render rate.
export function RecordingTimeline({time,marks,peaks,paused}:{
  time:number;marks:MarkTime[];peaks:Peak[];paused:boolean;
}){
  const start=Math.max(0,Math.floor(time)-10);
  const x=(t:number)=>294+(t-time)*29;
  const progress=Math.min(100,time*100/MAX_RECORDING_SECONDS);
  return <div className="listen-scale" data-frozen={paused} aria-hidden="true">
    <svg viewBox="0 0 384 112" fill="none" className="listen-tape">
      <path d="M0 53.5h384" stroke="#cdcdca" strokeDasharray="1 4"/>
      {Array.from({length:76},(_,i)=>{
        const t=start+i/5,dx=x(t);
        if(dx<0||dx>384)return null;
        return <g key={start*5+i} transform={`translate(${dx} 0)`}>
          <path d={i%5===0?"M0 9v13":"M0 13v5"} stroke={t<=time?"#70706c":"#cdcdca"}/>
          {i%5===0&&(start+i/5)%2===0&&<text x="0" y="102" fill="#70706c" fontFamily="Consolas, monospace" textAnchor="middle" fontSize="12">{timeLabel(t)}</text>}
        </g>;
      })}
      {peaks.map(p=>x(p.time)>=0&&p.time<=time&&
        <path key={p.time} d={`M${x(p.time)} ${53-p.height/2}v${p.height}`} stroke={paused?"#70706c":"#353533"} strokeWidth="1.85" strokeLinecap="round"/>)}
      {marks.map((m,i)=>x(m.time)>=0&&<path key={i} d={`M${x(m.time)} 13v73m0-74h8l-8 6Z`} stroke="var(--ear)" strokeWidth="2" fill="var(--ear)"/>)}
      <path d="M294 11v76" stroke={paused?"#70706c":"#353533"} strokeWidth="1.6"/>
      <path d="M290 3h8l-4 7Z" fill={paused?"#70706c":"#353533"}/>
    </svg>
    <div className="duration-rail"><i style={{width:progress+"%"}}/>
      {marks.map((m,i)=><b key={i} style={{left:Math.min(100,m.time*100/MAX_RECORDING_SECONDS)+"%"}}/>)}
    </div>
  </div>
}
