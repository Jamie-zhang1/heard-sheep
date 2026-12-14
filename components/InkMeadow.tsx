import { memo } from "react";

function Grass({x,y,s=1}:{x:number;y:number;s?:number}){
  return <path transform={`translate(${x} ${y}) scale(${s})`} d="M-7-5q6 3 7 6Q-1-7-2-11M3 0l5-7m3 5 4-1"/>
}

function Blossom({x,y,s=1,r=0}:{x:number;y:number;s?:number;r?:number}){
  return <g transform={`translate(${x} ${y}) rotate(${r}) scale(${s})`}>
    <path d="M0 1Q5-19 0-38"/>
    <path fill="currentColor" stroke="none" d="M1-11Q-15-16-11-24Q-1-24 1-11M3-18Q5-32 15-32Q15-24 3-18"/>
    <g transform="translate(0 -42) rotate(15)">
      {[0,65,130,185,246,310].map((a,i)=><path key={a} transform={`rotate(${a})`} fill="var(--background)" d={i%2?"M-2 0Q-10-14-2-12Q5-12 1 1Z":"M-2 0C-8-12 5-15 4-8L2 1Z"}/>)}
      <ellipse fill="currentColor" rx="3.6" ry="3.3"/>
    </g>
  </g>
}

function InkTree({x,y,s=1}:{x:number;y:number;s?:number}){
  return <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path fill="currentColor" d="M0-32C-19-27-18-54-12-72Q-7-95 2-97C11-101 13-78 13-69S20-35 1-32Z"/>
    <path d="M-1 0Q2-14 0-36m-2 37h8" strokeWidth="3.4"/>
    <path stroke="var(--background)" strokeWidth="1.5" d="M0-32Q2-60-1-75M1-54l6-10M0-44l-8-11M0-63l-4-6"/>
    <path d="M-14-46Q-22-72-4-95M8-93Q20-72 13-48M-11-77L-7-93"/>
  </g>
}

function Cloud({x,y,s=1}:{x:number;y:number;s?:number}){
  return <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path strokeWidth="1.65" d="M6 1C-12 1 3-17 17-13C22-36 54-30 53-15Q71-19 73-6C90-9 92-1 84 0Q66 4 52 2L17 2M19 7l23 1"/>
  </g>
}

function Birds(){
  return <path className="ink-birds" d="M0 8q8-4 14 4Q16 2 24 0M32 21q5-4 10 0q3-8 9-9" strokeWidth="2.7"/>
}

function Woods(){
  return <>
    <path strokeWidth="1.55" d="M-3 129Q128 94 224 123C334 155 348 156 425 149M837 165C936 163 986 104 1064 95Q1143 83 1210 103"/>
    <InkTree x={118} y={109} s={.9}/><InkTree x={147} y={110} s={.66}/>
    <InkTree x={1108} y={93} s={.66}/><InkTree x={1130} y={92} s={.82}/><InkTree x={1148} y={94} s={.47}/>
    <path fill="var(--background)" strokeWidth="2.5" d="M-10 148C207 91 277 194 417 169Q542 129 600 136Q676 132 819 168Q905 193 1010 154Q1140 112 1210 140V233H-10"/>
    <path strokeWidth="1.3" d="M-3 144Q43 133 108 134M294 167Q368 182 425 167M530 140Q582 131 628 135M804 166Q867 179 893 175M1024 150Q1148 111 1204 142"/>
    <path d="M195 140l4-26 3 1-4 26m26 6 4-26 3 1-4 25m25 7 4-27 3 1-5 26m24 6 7-26 3 1-6 26m-94-44q57 12 110 26m-112-16 100 24"/>
    <path strokeWidth="2.7" d="M-5 198Q95 156 213 193Q276 213 354 197M822 202C941 210 966 181 1060 176Q1140 172 1201 204"/>
    <path strokeWidth="1.2" d="M15 194Q90 167 161 184M976 191Q1095 155 1192 203M551 145q48-5 92 0M571 149h48M896 210l29-5"/>
    <Blossom x={70} y={180} r={-14} s={1.05}/><Blossom x={99} y={180} r={15} s={.58}/>
    <Blossom x={1076} y={175} r={-11} s={.88}/><Blossom x={1100} y={176} r={10} s={1.34}/>
    <Blossom x={1025} y={181} r={-15} s={.46}/>
    <Grass x={108} y={178}/><Grass x={88} y={180} s={.9}/><Grass x={18} y={193} s={1.4}/>
    <Grass x={157} y={170} s={.76}/><Grass x={194} y={187} s={.6}/>
    <Grass x={340} y={172}/><Grass x={308} y={198} s={.66}/><Grass x={424} y={190} s={.58}/>
    <Grass x={499} y={147} s={.89}/><Grass x={675} y={143} s={.7}/><Grass x={780} y={175} s={.7}/>
    <Grass x={946} y={169}/><Grass x={986} y={183} s={.9}/><Grass x={1118} y={177}/><Grass x={1150} y={183}/>
    <Cloud x={242} y={50} s={.92}/><Cloud x={933} y={77} s={.63}/>
    <g transform="translate(808 18) rotate(-7)"><Birds/></g>
    <path className="wind" strokeWidth="1.7" d="M175 84C244 57 257 126 355 94C433 69 417 35 394 48C363 66 405 114 485 78"/>
    <path d="M387 95q26 10 58 0m245-4q41 23 93 8q57-17 51-37c-7-18-42 3-6 25q27 16 72 9" strokeWidth="1.2"/>
    <g fill="currentColor" stroke="none">
      {Array.from({length:104},(_,i)=>{
        const x=i%2===0?((i*67)%369):1200-((i*43)%357);
        const y=181+(i*37%33);
        return <ellipse key={i} cx={x} cy={y} rx={i%4===0?2:1.2} ry={.72} transform={`rotate(${i%20-10} ${x} ${y})`}/>;
      })}
    </g>
  </>
}

function PocketLandscape(){
  return <>
    <path d="M-6 69Q25 56 82 79T158 93M290 94Q388 45 424 66" strokeWidth="1.4"/>
    <path d="M-4 99C66 75 88 103 135 96Q216 69 287 93C337 107 372 83 426 89V147H-3" fill="var(--background)" strokeWidth="2.1"/>
    <path d="M-2 94Q18 87 50 89M99 98q14 4 42-2M180 90q20-3 53-1m-44 4h27M285 95q30 10 50 5M389 91l26-5" strokeWidth="1.15"/>
    <InkTree x={380} y={61} s={.47}/><InkTree x={365} y={63} s={.32}/>
    <Blossom x={40} y={90} r={-16} s={.75}/><Blossom x={52} y={89} r={14} s={.43}/>
    <Grass x={22} y={93} s={.74}/><Grass x={138} y={94} s={.58}/><Grass x={323} y={97} s={.71}/><Grass x={363} y={94} s={.54}/>
    <path d="M-3 131q57-17 96-10M330 123q36-11 93-6M48 129l15-2M370 122h17"/>
    <Cloud x={71} y={26} s={.58}/>
    <g transform="translate(282 10) scale(.64)"><Birds/></g>
    <path className="wind" d="M49 52C84 43 88 79 124 55C149 40 131 31 124 40S137 62 164 49" strokeWidth="1.5"/>
    <path d="M260 56q23 13 46 5q24-9 15-15t-9 6q11 15 31 10" strokeWidth="1.2"/>
    <path d="M80 89l1-15m24 22 2-16m-35-3q15 1 42 9m-42-2 40 8" strokeWidth="1.8"/>
  </>
}

export const InkMeadow=memo(function InkMeadow(){
  return <span className="meadow" aria-hidden="true">
    <svg className="panorama" viewBox="0 0 1200 228" fill="none" preserveAspectRatio="none">
      <defs><filter id="nib" x="-5%" y="-20%" width="110%" height="140%">
        <feTurbulence type="fractalNoise" baseFrequency=".27" numOctaves="2" result="grain" seed="17"/>
        <feDisplacementMap in="SourceGraphic" in2="grain" scale="2.35" xChannelSelector="R" yChannelSelector="G"/>
      </filter></defs>
      <g filter="url(#nib)"><Woods/></g>
    </svg>
    <svg className="pocket" viewBox="0 0 420 144" fill="none" preserveAspectRatio="none">
      <defs><filter id="pocket-nib" x="-5%" y="-20%" width="110%" height="140%">
        <feTurbulence type="fractalNoise" baseFrequency=".27" numOctaves="2" result="grain" seed="4"/>
        <feDisplacementMap in="SourceGraphic" in2="grain" scale="1.55"/>
      </filter></defs>
      <g filter="url(#pocket-nib)"><PocketLandscape/></g>
    </svg>
  </span>
});

export function ToolSketch({kind}:{kind:"audio"|"text"|"image"}){
  return <svg viewBox="0 0 44 42" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true">
    {kind==="audio"?<>
      <path d="M5 15Q19 11 38 14L40 32Q18 35 5 32ZM14 13L26 4Q33 6 34 13M5 27L2 14L16 9"/>
      <path d="M11 23v2m5-5v8m6-11 1 12m5-10v7m5-5v3"/>
    </>:kind==="text"?<>
      <path d="M10 4Q17 6 33 5L35 35Q16 36 9 34ZM9 9l-4 1-2 25 24 4 3-4"/>
      <path d="M15 14l13-2m-13 8q7-2 14-1M15 26l7-1M28 30l9-13 3 3-10 12-4 1Z" fill="var(--background)"/>
    </>:<>
      <path d="M7 9L39 6L40 33L9 36ZM7 12l-4 1 2 18 3 1"/>
      <path d="M12 29l7-10 6 6 4-4 8 6M12 30q13-2 25-2"/>
      <circle cx="29" cy="14" r="2.5" fill="currentColor"/>
    </>}
  </svg>;
}
