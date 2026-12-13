import {MAX_RECORDING_SECONDS} from "@/lib/asr/limits";

type DialProps = {
  live?: boolean;
  seconds?: number;
  marks?: { time: number }[];
  paused?: boolean;
};

/** The dial is a real eight-minute scale. Only elapsed time changes the pointer. */
export function RecordingDial({live=false,seconds=0,marks=[],paused=false}:DialProps){
  const deg=(time:number)=>360*Math.min(1,Math.max(time,0)/MAX_RECORDING_SECONDS);
  const id=live?"running":"idle";
  return <svg className="dial-face" viewBox="0 0 386 300" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id={"ring-"+id} x1=".3" y1="0" x2=".7" y2="1">
        <stop stopColor="#c2c6d1"/><stop offset=".46" stopColor="#f4f5fa"/><stop offset="1" stopColor="#fff"/>
      </linearGradient>
      <linearGradient id={"rim-"+id} x1="0" y1="0" x2=".4" y2="1">
        <stop stopColor="white"/><stop offset=".52" stopColor="#e3e6ec"/><stop offset="1" stopColor="#c7cbd4"/>
      </linearGradient>
      <radialGradient id={"lens-"+id} cx=".34" cy=".16" r=".85">
        <stop stopColor="#778aff"/><stop offset=".38" stopColor="#4c5bff"/><stop offset=".76" stopColor="#3845ee"/><stop offset="1" stopColor="#1c26b6"/>
      </radialGradient>
      <radialGradient id={"shade-"+id}><stop stopColor="#29324c" stopOpacity=".36"/><stop offset=".7" stopColor="#303953" stopOpacity=".15"/><stop offset="1" stopColor="#2f3750" stopOpacity="0"/></radialGradient>
    </defs>
    <g transform="translate(193 149)">
      <g fill="none" stroke="#d9dbe3">
        <path d="M-193 0h39m308 0h39"/><circle r="98"/>
      </g>
      {Array.from({length:120},(_,i)=>{
        const major=i%15===0,medium=i%5===0;
        return <path key={i} transform={"rotate("+i*3+")"} d={"M0 -104v-"+(major?16:medium?11:6)}
          stroke={live&&i*3<deg(seconds)?"#3542ed":major?"#171923":medium?"#70778a":"#b4bac8"} strokeWidth={major?2.2:1.25}/>;
      })}
      {[0,1,2,3,4,5,6,7].map(i=>
        <text key={i} transform={"rotate("+i*45+") translate(0 -136) rotate("+-i*45+")"} textAnchor="middle" y="4" fontSize="13" letterSpacing="-.5" fontFamily="Consolas, monospace" fill={i?"#596073":"#1e2442"}>{i?"0"+i:"00"}</text>
      )}
      <g transform={"rotate("+deg(seconds)+")"}>
        <path d="M-5 -123H5L0 -111Z" fill="#fd6021"/>
        {live&&<path d="M0 -109v15" stroke="#fd6021" strokeWidth="2"/>}
      </g>
      {marks.map((m,i)=><path key={i} transform={"rotate("+deg(m.time)+")"} d="M0 -103v-22" stroke="#3542ed" strokeWidth="3"/>)}
      <circle r="85" cy="11" fill={"url(#shade-"+id+")"}/>
      <circle r="75" fill={"url(#ring-"+id+")"}/>
      <circle r="68" fill={"url(#rim-"+id+")"} stroke="#fff" strokeWidth="1.4"/>
      <circle r="60" fill="#141a62"/>
      <circle r="58.5" cy="-1.8" fill={"url(#lens-"+id+")"} stroke="#4957fc"/>
      <path d="M-48 -34a59 59 0 0 1 96 0" stroke="#a9bdff" strokeWidth="1.6" fill="none"/>
      {live?<g fill="white" className="dial-counter">
        <text y="-9" fontSize="12" textAnchor="middle">{paused?"已暂停":"录音中"}</text>
        <text y="21" fontSize="26" letterSpacing="-1" textAnchor="middle" fontFamily="Consolas,monospace">{String(Math.floor(seconds/60)).padStart(2,"0")+":"+String(seconds%60).padStart(2,"0")}</text>
      </g>:<g stroke="white" fill="none" strokeWidth="3.4" strokeLinecap="round">
        <rect x="-8" y="-25" width="16" height="31" rx="8"/><path d="M-16 -4v2a16 16 0 0 0 32 0v-2M0 14v8m-7 0H7"/>
      </g>}
    </g>
  </svg>
}
