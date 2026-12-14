import { promises as fs } from "fs";
import path from "path";
import { randomUUID } from "crypto";
import type {
  AnalyzeResult,
  AnalyzeTask,
  CandidateTaskItem,
  RecordCreateInput,
  RecordItem,
  TaskItem,
  TaskStatus,
  TaskWithRecord
} from "./types";
import { inferTaskLabels } from "./labels";

// A shared deployment must never serve the legacy single-user file.
async function recordPath(): Promise<string | null> {
  if (process.env.SHEEP_PRIVATE_RECORDS !== "1") {
    return path.join(process.cwd(), "data", "records.json");
  }
  const { cookies } = await import("next/headers");
  const session = (await cookies()).get("__Secure-sheep-id")?.value;
  if (!session || !/^[a-f0-9]{64}$/.test(session)) return null;
  const { createHash } = await import("node:crypto");
  const digest = createHash("sha256").update(session).digest("hex");
  return path.join(process.env.SHEEP_DATA_ROOT || path.join(process.cwd(), "data", "visitors"), digest + ".json");
}

export async function readRecords(): Promise<RecordItem[]> {
  const file = await recordPath();
  if (!file) return [];
  let content: string;
  try {
    content = await fs.readFile(file, "utf8");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw err;
  }
  if (!content.trim()) return [];
  const rows=JSON.parse(content) as RecordItem[];
  const normalize=<T extends TaskItem>(t:T)=>({...t,steps:t.steps??[],labels:t.labels??[],confirmQuestions:t.confirmQuestions??[],missingInfo:t.missingInfo??[],sourceEvidence:t.sourceEvidence??""});
  return rows.map(row=>({...row,rawText:row.rawText??row.transcriptText??"",transcriptText:row.transcriptText??row.rawText??"",
    organizedText:{...{keyPoints:[],specialRequirements:[],timeMentions:[],cleanedText:row.transcriptText||row.rawText||""},...row.organizedText},
    globalConfirmQuestions:row.globalConfirmQuestions??[],warnings:row.warnings??[],tasks:(row.tasks??[]).map(normalize),candidateTasks:row.candidateTasks?.map(normalize)}));
}

export async function writeRecords(records: RecordItem[]) {
  const file = await recordPath();
  if (!file) throw new Error("请允许本站使用 Cookie 后刷新再试。");
  await fs.mkdir(path.dirname(file), { recursive: true, mode: 0o700 });
  const tmp = file + "." + randomUUID() + ".tmp";
  try {
    await fs.writeFile(tmp, JSON.stringify(records, null, 2), { flag: "wx", mode: 0o600 });
    await fs.rename(tmp, file);
  } catch (err) {
    await fs.unlink(tmp).catch(() => undefined);
    throw err;
  }
}

export async function listRecords() {
  const records = await readRecords();
  return records.sort((a, b) => +new Date(b.updatedAt) - +new Date(a.updatedAt));
}

export async function getRecord(id: string) {
  const records = await readRecords();
  return records.find((record) => record.id === id) ?? null;
}

export async function createRecord(input: RecordCreateInput) {
  const now = new Date().toISOString();
  const recordId = `record_${randomUUID()}`;
  const record: RecordItem = {
    id: recordId,
    title: input.analysis.title,
    source: input.source,
    rawText: input.rawText,
    transcriptText: input.transcriptText,
    summary: input.analysis.summary,
    audioName: input.audioName,
    audioDuration: input.audioDuration,
    organizedText: toOrganizedText(input.analysis),
    globalConfirmQuestions: input.analysis.global_confirm_questions,
    warnings: input.analysis.warnings,
    aiMeta: input.analysis.meta,
    marks: input.marks,
    candidateTasks: input.analysis.tasks.map((task, index) =>
      toCandidateTask(recordId, input.source, input.transcriptText, task, index)
    ),
    tasks: [],
    createdAt: now,
    updatedAt: now
  };
  const records = await readRecords();
  records.unshift(record);
  await writeRecords(records);
  return record;
}

export async function updateRecord(id: string, patch: Partial<RecordItem>) {
  const records = await readRecords();
  const index = records.findIndex((record) => record.id === id);
  if (index === -1) return null;
  records[index] = {
    ...records[index],
    ...patch,
    id,
    updatedAt: new Date().toISOString()
  };
  await writeRecords(records);
  return records[index];
}

export async function deleteRecord(id: string) {
  const records = await readRecords();
  const next = records.filter((record) => record.id !== id);
  await writeRecords(next);
  return records.length !== next.length;
}

export async function getTask(taskId: string): Promise<TaskWithRecord | null> {
  const records = await readRecords();
  for (const record of records) {
    const task = record.tasks.find((item) => item.id === taskId);
    if (task) return { task, record };
  }
  return null;
}

export async function updateTask(taskId: string, patch: Partial<TaskItem>) {
  const records = await readRecords();
  for (const record of records) {
    const index = record.tasks.findIndex((task) => task.id === taskId);
    if (index !== -1) {
      record.tasks[index] = {
        ...record.tasks[index],
        ...patch,
        id: taskId,
        recordId: record.id
      };
      record.candidateTasks=record.candidateTasks?.map(c=>c.addedTaskId===taskId?{...c,...patch,id:c.id,recordId:c.recordId,status:"todo"}:c);
      record.updatedAt = new Date().toISOString();
      await writeRecords(records);
      return { task: record.tasks[index], record };
    }
  }
  return null;
}

export async function addTask(recordId: string, input: Partial<TaskItem>) {
  const records = await readRecords();
  const record = records.find((item) => item.id === recordId);
  if (!record) return null;
  const task = buildTask(record, input, "手动添加任务");
  record.tasks.push(task);
  record.updatedAt = new Date().toISOString();
  await writeRecords(records);
  return { task, record };
}

export async function addTaskFromCandidate(
  recordId: string,
  candidateId: string,
  patch: Partial<CandidateTaskItem> = {}
) {
  const result = await addTasksFromCandidates(recordId, [{ id: candidateId, patch }]);
  if (!result) return null;
  return {
    task: result.tasks[0],
    record: result.record,
    candidate: result.candidates[0]
  };
}

// Serialize the JSON read-modify-write cycle for simultaneous single and batch joins.
let pendingJoins:Promise<void>=Promise.resolve();
export function addTasksFromCandidates(
  recordId:string, inputs:Array<{id:string;patch?:Partial<CandidateTaskItem>}>
){
  const result=pendingJoins.then(()=>joinCandidates(recordId,inputs));
  pendingJoins=result.then(()=>undefined,()=>undefined);
  return result;
}

async function joinCandidates(
  recordId: string,
  inputs: Array<{ id: string; patch?: Partial<CandidateTaskItem> }>
) {
  const records = await readRecords();
  const record = records.find((item) => item.id === recordId);
  if (!record) return null;
  const candidateTasks = record.candidateTasks ?? [];
  const createdTasks: TaskItem[] = [];
  const updatedCandidates: CandidateTaskItem[] = [];
  const now = new Date().toISOString();

  for (const input of inputs) {
    const index = candidateTasks.findIndex((candidate) => candidate.id === input.id);
    if (index === -1) continue;

    const current = {
      ...candidateTasks[index],
      ...input.patch,
      id: candidateTasks[index].id,
      recordId,
      candidateStatus: candidateTasks[index].candidateStatus,
      addedTaskId: candidateTasks[index].addedTaskId,
      addedAt: candidateTasks[index].addedAt
    };

    if (current.candidateStatus === "added" && current.addedTaskId) {
      const existingTask = record.tasks.find((task) => task.id === current.addedTaskId);
      if (existingTask) {
        candidateTasks[index] = current;
        createdTasks.push(existingTask);
        updatedCandidates.push(current);
        continue;
      }
    }

    const task = buildTask(record, current, current.title || "未命名任务");
    record.tasks.push(task);
    candidateTasks[index] = {
      ...current,
      candidateStatus: "added",
      addedTaskId: task.id,
      addedAt: now
    };
    createdTasks.push(task);
    updatedCandidates.push(candidateTasks[index]);
  }

  record.candidateTasks = candidateTasks;
  record.updatedAt = now;
  await writeRecords(records);
  return { tasks: createdTasks, candidates: updatedCandidates, record };
}

export async function deleteTasksForRecord(recordId: string) {
  const records = await readRecords();
  const record = records.find((item) => item.id === recordId);
  if (!record) return null;

  const deletedTasks = record.tasks;
  if (!deletedTasks.length) return { tasks: [], record };

  const deletedTaskIds = new Set(deletedTasks.map((task) => task.id));
  record.tasks = [];
  record.candidateTasks = record.candidateTasks?.map((candidate) =>
    candidate.addedTaskId && deletedTaskIds.has(candidate.addedTaskId)
      ? {
          ...candidate,
          candidateStatus: "candidate",
          addedTaskId: undefined,
          addedAt: undefined
        }
      : candidate
  );
  record.updatedAt = new Date().toISOString();
  await writeRecords(records);
  return { tasks: deletedTasks, record };
}

export async function deleteTask(taskId: string) {
  const records = await readRecords();
  for (const record of records) {
    const task = record.tasks.find((item) => item.id === taskId);
    if (!task) continue;

    record.tasks = record.tasks.filter((task) => task.id !== taskId);
    record.candidateTasks = record.candidateTasks?.map((candidate) =>
      candidate.addedTaskId === taskId
        ? {
            ...candidate,
            candidateStatus: "candidate",
            addedTaskId: undefined,
            addedAt: undefined
          }
        : candidate
    );
    record.updatedAt = new Date().toISOString();
    await writeRecords(records);
    return { task, record };
  }
  return null;
}

function toOrganizedText(analysis: AnalyzeResult) {
  return {
    cleanedText: analysis.organized_text.cleaned_text,
    keyPoints: analysis.organized_text.key_points,
    timeMentions: analysis.organized_text.time_mentions,
    specialRequirements: analysis.organized_text.special_requirements
  };
}

function toCandidateTask(
  recordId: string,
  source: RecordItem["source"],
  transcriptText: string,
  task: AnalyzeTask,
  index: number
): CandidateTaskItem {
  return {
    id: `candidate_${randomUUID()}`,
    recordId,
    candidateStatus: "candidate",
    title: task.title || `候选任务 ${index + 1}`,
    description: task.description,
    priority: task.priority,
    priorityReason: task.priority_reason,
    deadlineText: task.deadline_text,
    deadlineDate: task.deadline_date,
    deliverable: task.deliverable,
    assignee: task.assignee,
    dependencies: task.dependencies,
    sourceEvidence: task.source_evidence,
    steps: task.steps,
    missingInfo: task.missing_info,
    confirmQuestions: task.confirm_questions,
    risk: task.risk,
    needConfirm: task.need_confirm,
    confirmationAnswers: [],
    confidence: task.confidence,
    status: task.status,
    labels: task.labels?.length
      ? task.labels
      : inferTaskLabels(source, `${task.title} ${task.description} ${transcriptText}`)
  };
}

function buildTask(record: Pick<RecordItem, "id" | "source">, input: Partial<TaskItem>, fallbackTitle: string): TaskItem {
  return {
    id: `task_${randomUUID()}`,
    recordId: record.id,
    title: input.title || fallbackTitle,
    description: input.description || "",
    priority: input.priority || "medium",
    priorityReason: input.priorityReason,
    deadlineText: input.deadlineText,
    deadlineDate: input.deadlineDate ?? null,
    deliverable: input.deliverable,
    assignee: input.assignee,
    dependencies: input.dependencies ?? [],
    sourceEvidence: input.sourceEvidence || "用户手动添加，暂无原文依据。",
    steps: input.steps ?? [],
    missingInfo: input.missingInfo ?? [],
    confirmQuestions: input.confirmQuestions ?? [],
    risk: input.risk,
    needConfirm: input.needConfirm ?? false,
    confirmationAnswers: input.confirmationAnswers ?? [],
    confidence: input.confidence || "medium",
    status: (input.status as TaskStatus) || "todo",
    labels: input.labels?.length ? input.labels : inferTaskLabels(record.source, `${input.title ?? ""} ${input.description ?? ""}`)
  };
}
