#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { mkdir, stat, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { z } from "zod";
import { ApiError, Format, GetTranscriptClient, TaskStatus } from "./api.js";

const VERSION = "0.1.4";
const MAX_OUTPUT_CHARS = 200_000;
const POLL_MS = Number(process.env.GETTRANSCRIPT_POLL_MS || 3000);
const PREVIEW_CHARS = 600;

const apiKey = process.env.GETTRANSCRIPT_API_KEY || "";
const client = new GetTranscriptClient(
  apiKey,
  (process.env.GETTRANSCRIPT_BASE_URL || "https://gettranscript.app").replace(/\/+$/, ""),
);

const formatSchema = z
  .enum(["txt", "md", "json", "srt", "vtt", "csv"])
  .default("txt")
  .describe(
    "Output format. txt: plain text, best for reading or summarizing. md: Markdown with the title and short " +
      "paragraphs; with timestamps each paragraph starts with a clickable link to that moment on YouTube " +
      "(good for notes and documents). srt / vtt: subtitle files with timings. json / csv: structured data, " +
      "json keeps segments with timestamps. If the user wants one of these formats, request it here instead of " +
      "converting another format yourself.",
  );

const timestampsSchema = z
  .boolean()
  .default(false)
  .describe("Include timestamps: [mm:ss] in txt, clickable links to that moment on YouTube in md (default false: clean paragraphs).");

const waitSchema = z
  .number()
  .int()
  .min(0)
  .max(600)
  .default(120)
  .describe(
    "How long to wait for the job to finish, in seconds. Large batches can take a few minutes; " +
      "if the time runs out you get a job_id to check later with get_job.",
  );

const saveToSchema = z
  .string()
  .min(1)
  .optional()
  .describe(
    "Folder on the user's computer to save the transcript file to (e.g. ~/Downloads or C:\\Users\\me\\Documents). " +
      "When set, the file is written there and only its path, size and a short preview are returned — much faster " +
      "and lighter than returning the full text. Use it whenever the user wants a file, and for long videos or batches.",
  );

const server = new McpServer({ name: "gettranscript", version: VERSION });

// ---------------------------------------------------------------- tools

server.registerTool(
  "get_transcript",
  {
    title: "Get a YouTube transcript",
    // Spends a credit and can write a file (save_to); never deletes anything.
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    description:
      "Get the transcript (captions) of one YouTube video. Accepts a video URL (watch, youtu.be, " +
      "Shorts, embed) or an 11-character video ID. Uses 1 GetTranscript credit; failed videos are refunded.",
    inputSchema: {
      video: z.string().min(1).describe("YouTube URL or video ID"),
      format: formatSchema,
      timestamps: timestampsSchema,
      save_to: saveToSchema,
    },
  },
  async ({ video, format, timestamps, save_to }) =>
    run(() => transcribe([video], format as Format, timestamps, 120, save_to)),
);

server.registerTool(
  "get_transcripts",
  {
    title: "Get transcripts for a list of YouTube videos",
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: true },
    description:
      "Get transcripts for up to 100 YouTube videos in one job — for example videos from different " +
      "channels, a research list or a playlist you already have the links for. Accepts URLs or video IDs. " +
      "Uses 1 credit per video; videos that fail (no captions, private) are refunded automatically. " +
      "Returns all transcripts in one document, plus a list of videos that failed.",
    inputSchema: {
      videos: z
        .array(z.string().min(1))
        .min(1)
        .max(100)
        .describe("YouTube URLs or video IDs (max 100 per call)"),
      format: formatSchema,
      timestamps: timestampsSchema,
      wait_seconds: waitSchema,
      save_to: saveToSchema,
    },
  },
  async ({ videos, format, timestamps, wait_seconds, save_to }) =>
    run(() => transcribe(dedupe(videos), format as Format, timestamps, wait_seconds, save_to)),
);

server.registerTool(
  "get_job",
  {
    title: "Check a transcript job",
    // No credits; can write a file (save_to).
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    description:
      "Check a GetTranscript job created earlier (for example when get_transcripts ran out of wait time). " +
      "Returns the transcripts once the job has finished, otherwise its progress.",
    inputSchema: {
      job_id: z.string().min(1).describe("The job_id returned by get_transcripts"),
      format: formatSchema,
      timestamps: timestampsSchema,
      wait_seconds: waitSchema.default(0),
      save_to: saveToSchema,
    },
  },
  async ({ job_id, format, timestamps, wait_seconds, save_to }) =>
    run(() => finishJob(job_id, format as Format, timestamps, wait_seconds, save_to)),
);

server.registerTool(
  "list_jobs",
  {
    title: "List recent transcript jobs",
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    description: "List your recent GetTranscript jobs with their status and video counts.",
    inputSchema: {
      page: z.number().int().min(1).default(1),
      limit: z.number().int().min(1).max(100).default(10),
    },
  },
  async ({ page, limit }) =>
    run(async () => JSON.stringify(await client.listJobs(page, limit), null, 2)),
);

// ---------------------------------------------------------------- logic

async function transcribe(
  videos: string[],
  format: Format,
  timestamps: boolean,
  waitSeconds: number,
  saveTo?: string,
) {
  const jobId = await client.createJob(videos);
  return finishJob(jobId, format, timestamps, waitSeconds, saveTo);
}

async function finishJob(
  jobId: string,
  format: Format,
  timestamps: boolean,
  waitSeconds: number,
  saveTo?: string,
) {
  const deadline = Date.now() + waitSeconds * 1000;
  let tasks: TaskStatus[] = await client.getStatus(jobId);
  while (!isDone(tasks) && Date.now() < deadline) {
    await sleep(Math.min(POLL_MS, Math.max(0, deadline - Date.now())));
    tasks = await client.getStatus(jobId);
  }

  const completed = tasks.filter((t) => t.status === "completed");
  const failed = tasks.filter((t) => t.status === "failed");
  const pending = tasks.length - completed.length - failed.length;

  if (!isDone(tasks)) {
    return [
      `Job ${jobId} is still running: ${completed.length} done, ${failed.length} failed, ${pending} in progress (of ${tasks.length}).`,
      `Call get_job with job_id "${jobId}" in a minute to get the transcripts` +
        (saveTo ? ` (pass the same save_to to save the file).` : "."),
    ].join("\n");
  }

  const parts: string[] = [];
  parts.push(
    `Job ${jobId}: ${completed.length} of ${tasks.length} transcripts ready` +
      (failed.length ? `, ${failed.length} failed (credits refunded).` : "."),
  );
  if (failed.length) {
    parts.push(
      "Failed videos:\n" + failed.map((t) => `- ${t.video_id}: ${t.error || "unknown error"}`).join("\n"),
    );
  }
  if (completed.length && saveTo) {
    const body = await client.download(jobId, format, timestamps);
    const base = completed.length === 1 && tasks.length === 1 ? completed[0].video_id : `gettranscript-${jobId}`;
    const file = await saveFile(saveTo, `${safeName(base)}${timestamps ? "-timestamps" : ""}.${format}`, body);
    const words = body.trim() ? body.trim().split(/\s+/).length : 0;
    parts.push(
      `Saved to: ${file}\n` +
        `Size: ${words.toLocaleString("en-US")} words, ${(Buffer.byteLength(body) / 1024).toFixed(1)} KB, format ${format}` +
        (completed.length > 1 ? `, ${completed.length} transcripts in one file.` : "."),
    );
    parts.push(
      "Preview:\n" + body.slice(0, PREVIEW_CHARS) + (body.length > PREVIEW_CHARS ? "\n[…]" : ""),
    );
    parts.push("The full text is in the file; read it from there only if the user needs its content.");
  } else if (completed.length) {
    let body = await client.download(jobId, format, timestamps);
    if (body.length > MAX_OUTPUT_CHARS) {
      body =
        body.slice(0, MAX_OUTPUT_CHARS) +
        `\n\n[Output truncated at ${MAX_OUTPUT_CHARS} characters. Use fewer videos per call, or download ` +
        `the full result at https://gettranscript.app/usage.]`;
    }
    parts.push(body);
  }
  return parts.join("\n\n");
}

async function saveFile(dir: string, name: string, body: string): Promise<string> {
  let folder = dir.trim();
  if (folder === "~" || folder.startsWith("~/") || folder.startsWith("~\\")) {
    folder = path.join(homedir(), folder.slice(1));
  }
  folder = path.resolve(homedir(), folder);
  await mkdir(folder, { recursive: true });
  const ext = path.extname(name);
  const stem = name.slice(0, name.length - ext.length);
  let target = path.join(folder, name);
  for (let i = 1; await exists(target); i++) target = path.join(folder, `${stem}-${i}${ext}`);
  await writeFile(target, body, "utf8");
  return target;
}

async function exists(p: string) {
  try {
    await stat(p);
    return true;
  } catch {
    return false;
  }
}

function safeName(s: string) {
  return s.replace(/[^A-Za-z0-9._-]+/g, "_").slice(0, 80) || "transcript";
}

function isDone(tasks: TaskStatus[]) {
  return tasks.length > 0 && tasks.every((t) => t.status === "completed" || t.status === "failed");
}

function dedupe(videos: string[]) {
  return [...new Set(videos.map((v) => v.trim()).filter(Boolean))];
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

async function run(fn: () => Promise<string>) {
  if (!apiKey) {
    return errorResult(
      "GETTRANSCRIPT_API_KEY is not set. Create a free API key at https://gettranscript.app/api-keys " +
        "and add it to this MCP server's environment.",
    );
  }
  try {
    return { content: [{ type: "text" as const, text: await fn() }] };
  } catch (e) {
    let msg = e instanceof ApiError || e instanceof Error ? e.message : String(e);
    if (/insufficient credits/i.test(msg)) {
      msg += " Top up at https://gettranscript.app/pricing (new accounts get 10 free credits).";
    }
    return errorResult(msg);
  }
}

function errorResult(text: string) {
  return { content: [{ type: "text" as const, text }], isError: true };
}

// ---------------------------------------------------------------- start

const transport = new StdioServerTransport();
await server.connect(transport);
console.error(`GetTranscript MCP server ${VERSION} running on stdio`);
