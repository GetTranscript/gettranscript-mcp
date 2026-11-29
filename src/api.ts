// Thin client for the public GetTranscript REST API.
// Docs: https://gettranscript.app/documentation

export type Format = "txt" | "md" | "json" | "srt" | "vtt" | "csv";

export interface TaskStatus {
  video_id: string;
  status: "pending" | "processing" | "completed" | "failed" | string;
  error: string | null;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

export class GetTranscriptClient {
  constructor(
    private apiKey: string,
    private baseUrl = "https://gettranscript.app",
  ) {}

  private async request(path: string, init: RequestInit = {}): Promise<Response> {
    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}${path}`, {
        ...init,
        headers: {
          "x-api-key": this.apiKey,
          "Content-Type": "application/json",
          "User-Agent": "gettranscript-mcp",
          ...(init.headers || {}),
        },
      });
    } catch (e) {
      throw new ApiError(`Could not reach GetTranscript: ${(e as Error).message}`, 0);
    }
    if (!res.ok) {
      throw new ApiError(await readError(res), res.status);
    }
    return res;
  }

  /** Queues a job for up to 100 videos (IDs or any YouTube URL). 1 credit per video. */
  async createJob(videos: string[]): Promise<string> {
    const res = await this.request("/api/transcript", {
      method: "POST",
      body: JSON.stringify({ videos }),
    });
    const data = (await res.json()) as { jobId?: string };
    if (!data.jobId) throw new ApiError("The API did not return a job ID.", res.status);
    return data.jobId;
  }

  async getStatus(jobId: string): Promise<TaskStatus[]> {
    const res = await this.request(`/api/transcript/${encodeURIComponent(jobId)}/status`);
    const data = (await res.json()) as { tasks?: TaskStatus[] };
    return data.tasks ?? [];
  }

  /** Downloads all finished transcripts of a job as one file in the given format. */
  async download(jobId: string, format: Format, timestamps: boolean): Promise<string> {
    const res = await this.request(`/api/transcript/${encodeURIComponent(jobId)}/download`, {
      method: "POST",
      body: JSON.stringify({
        format,
        include_timestamps: timestamps,
        include_video_title: true,
        include_video_id: true,
        include_channel_name: true,
        package_format: "single_file",
      }),
    });
    const text = await res.text();
    if (format === "json") {
      try {
        return JSON.stringify(JSON.parse(text), null, 2);
      } catch {
        return text;
      }
    }
    return text.replace(/^\uFEFF/, "");
  }

  async listJobs(page: number, limit: number): Promise<unknown> {
    const res = await this.request(`/api/transcript?page=${page}&limit=${limit}`);
    return res.json();
  }
}

async function readError(res: Response): Promise<string> {
  const body = await res.text().catch(() => "");
  let detail = body;
  try {
    const j = JSON.parse(body);
    detail = j.detail || j.error || j.message || body;
    if (typeof detail !== "string") detail = JSON.stringify(detail);
  } catch {
    /* plain text */
  }
  switch (res.status) {
    case 401:
      return `Invalid, revoked or missing API key (${detail}). Create a key at https://gettranscript.app/api-keys and set GETTRANSCRIPT_API_KEY.`;
    case 429:
      return "Rate limit reached (60 requests per minute). Wait a minute and try again.";
    default:
      return `GetTranscript API error ${res.status}: ${detail || res.statusText}`;
  }
}
