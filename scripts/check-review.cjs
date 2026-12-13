// Run with node scripts/check-review.cjs from the project root. Uses a new temporary data directory.
const assert=require("node:assert/strict");
const fs=require("node:fs"), path=require("node:path"), os=require("node:os"),ts=require("typescript");
const sandbox=fs.mkdtempSync(path.join(os.tmpdir(),"sheep-review-"));
const root=process.cwd();
require.extensions[".ts"]=(mod,file)=>{
  const src=fs.readFileSync(file,"utf8").replaceAll('from "@/lib/','from "' + root.replaceAll("\\","/") + '/lib/');
  mod._compile(ts.transpileModule(src,{compilerOptions:{esModuleInterop:true,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);
};
process.chdir(sandbox);
const store=require("../lib/store.ts");
const {buildMockAnalysis}=require("../lib/mock-ai.ts");
const {validateAnalyzeResult}=require("../lib/ai/schema.ts");
(async()=>{
  const {audioLimitMessage,shortRecording,textState,imageLimitMessage}=require("../lib/intake.ts");
  const {recordsFile}=require("../lib/records-export.ts");
  assert(shortRecording(4));assert(!shortRecording(5));
  assert.equal(audioLimitMessage({size:4194304},480),"");
  assert(audioLimitMessage({size:4194305},480).includes("1 字节"));
  assert(audioLimitMessage({size:1024},480.01));
  for(const [length,state] of [[0,"empty"],[1,"short"],[19,"short"],[20,"ready"],[8000,"ready"],[8001,"long"]]){
    assert.equal(textState("  "+"事".repeat(length)+" "),state);
  }
  const image={name:"示例图",type:"image/png",size:10485760};
  for(let i=0;i<9;i++)assert.equal(imageLimitMessage(image,i),"");
  assert.match(imageLimitMessage(image,9),/9 张/);
  assert.match(imageLimitMessage({...image,size:image.size+1},1),/10 MiB/);
  assert.match(imageLimitMessage({...image,type:"text/plain"},0),/格式/);
  console.log("audio, image and text boundaries passed");
  const input="周三前发新版需求说明。演示截图也更新一下。埋点变更先记下来，今天不改。";
  const analysis=validateAnalyzeResult(buildMockAnalysis(input,"paste"));
  const r=await store.createRecord({rawText:input,transcriptText:input,source:"paste",analysis});
  assert.equal(r.candidateTasks.length,2);
  assert.equal(r.tasks.length,0);
  assert.equal(r.candidateTasks[0].deadlineText,"周三前");
  const c=r.candidateTasks[0];
  await Promise.all([1,2].map(()=>store.addTaskFromCandidate(r.id,c.id,{title:"发新版需求说明给项目组"})));
  const after=await store.getRecord(r.id);
  assert.equal(after.tasks.length,1);
  assert.equal(after.tasks[0].title,"发新版需求说明给项目组");
  assert.equal(after.candidateTasks[1].candidateStatus,"candidate");
  assert.equal(after.rawText,input);
  await store.updateTask(after.tasks[0].id,{status:"doing"});
  await store.updateTask(after.tasks[0].id,{status:"done"});
  assert.equal((await store.getRecord(r.id)).tasks[0].status,"done");
  const exports=await store.listRecords();
  for(const kind of ["json","markdown"]){
    const file=recordsFile(exports,kind);
    const saved=path.join(sandbox,file.name);
    fs.writeFileSync(saved,file.content,"utf8");
    const text=fs.readFileSync(saved,"utf8");
    assert(text.includes(input));assert(text.includes("发新版需求说明给项目组"));
    if(kind==="json"){
      const [only]=JSON.parse(text);
      assert.equal(only.tasks.length,1);
      assert.equal(only.candidateTasks.length,2);
      assert.equal(only.tasks[0].status,"done");
    }else{
      assert.match(text,/## 原文[\s\S]*## 候选任务[\s\S]*## 已加入任务[\s\S]*已完成/);
    }
  }
  console.log("UTF-8 JSON and Markdown round trips passed");
  await store.deleteTask(after.tasks[0].id);
  assert.equal((await store.getRecord(r.id)).candidateTasks[0].candidateStatus,"candidate");
  const rejoined=await store.addTaskFromCandidate(r.id,c.id,{});
  await store.deleteRecord(r.id);
  assert.equal(await store.getTask(rejoined.task.id),null);
  await store.writeRecords([{...r,candidateTasks:undefined,organizedText:undefined,legacy:"keep"}]);
  const old=await store.getRecord(r.id);
  assert.equal(old.legacy,"keep");assert.equal(old.organizedText.cleanedText,input);
  console.log("review, partial selection, duplicate join, edit, rejoin, cascade and legacy read passed");
})().catch(e=>{console.error(e);process.exitCode=1}).finally(()=>process.chdir(root));