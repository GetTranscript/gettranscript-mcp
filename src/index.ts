#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { ApiError, Format, GetTranscriptClient, TaskStatus } from "./api.js";

const VERSION = "0.1.0";
const MAX_OUTPUT_CHARS = 200_000;
const POLL_MS = Number(process.env.GETTRANSCRIPT_POLL_MS || 3000);

const apiKey = process.env.GETTRANSCRIPT_API_KEY || "";
const client = new GetTranscriptClient(
  apiKey,
  (process.env.GETTRANSCRIPT_BASE_URL || "https://gettranscript.app").replace(/\/+$/, ""),
);

const formatSchema = z
  .enum(["txt", "md", "json", "srt", "vtt", "csv"])
  .default("txt")
  .describe("Output format. txt or md read best for an AI model; json keeps segments with timestamps.");

const timestampsSchema = z
  .boolean()
  .default(false)
  .describe("Include timestamps for every line (default false: clean paragraphs).");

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

const server = new McpServer({ name: "gettranscript", version: VERSION });

// ---------------------------------------------------------------- tools

server.registerTool(
  "get_transcript",
  {
    title: "Get a YouTube transcript",
    description:
      "Get the transcript (captions) of one YouTube video. Accepts a video URL (watch, youtu.be, " +
      "Shorts, embed) or an 11-character video ID. Uses 1 GetTranscript credit; failed videos are refunded.",
    inputSchema: {
      video: z.string().min(1).describe("YouTube URL or video ID"),
      format: formatSchema,
      timestamps: timestampsSchema,
    },
  },
  async ({ video, format, timestamps }) =>
    run(() => transcribe([video], format as Format, timestamps, 120)),
);

server.registerTool(
  "get_transcripts",
  {
    title: "Get transcripts for a list of YouTube videos",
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
    },
  },
  async ({ videos, format, timestamps, wait_seconds }) =>
    run(() => transcribe(dedupe(videos), format as Format, timestamps, wait_seconds)),
);

server.registerTool(
  "get_job",
  {
    title: "Check a transcript job",
    description:
      "Check a GetTranscript job created earlier (for example when get_transcripts ran out of wait time). " +
      "Returns the transcripts once the job has finished, otherwise its progress.",
    inputSchema: {
      job_id: z.string().min(1).describe("The job_id returned by get_transcripts"),
      format: formatSchema,
      timestamps: timestampsSchema,
      wait_seconds: waitSchema.default(0),
    },
  },
  async ({ job_id, format, timestamps, wait_seconds }) =>
    run(() => finishJob(job_id, format as Format, timestamps, wait_seconds)),
);

server.registerTool(
  "list_jobs",
  {
    title: "List recent transcript jobs",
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

async function transcribe(videos: string[], format: Format, timestamps: boolean, waitSeconds: number) {
  const jobId = await client.createJob(videos);
  return finishJob(jobId, format, timestamps, waitSeconds);
}

async function finishJob(jobId: string, format: Format, timestamps: boolean, waitSeconds: number) {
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
      `Call get_job with job_id "${jobId}" in a minute to get the transcripts.`,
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
  if (completed.length) {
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
