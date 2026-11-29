# GetTranscript MCP server

[![GetTranscript MCP server](https://glama.ai/mcp/servers/GetTranscript/gettranscript-mcp/badges/score.svg)](https://glama.ai/mcp/servers/GetTranscript/gettranscript-mcp)

Give Claude, Cursor, VS Code and other MCP clients the transcripts of YouTube videos — **one video or up to 100 at once**.

Most YouTube transcript MCP servers fetch a single video from your own IP and break as soon as YouTube blocks it. This server uses the [GetTranscript API](https://gettranscript.app/documentation?utm_source=github&utm_medium=mcp&utm_campaign=gettranscript-mcp), so requests come from our infrastructure and you can pass a whole list of videos in one call.

- 📄 Transcripts as clean text, Markdown, JSON, SRT, VTT or CSV
- 📚 Up to 100 videos per call — videos from different channels, a research list, a playlist you already have links for
- 🔗 Accepts any YouTube link (watch, youtu.be, Shorts, embed) or a bare video ID
- 💸 1 credit per video, failed videos are refunded automatically, credits never expire

## Get an API key

1. Sign in at [gettranscript.app](https://gettranscript.app/?utm_source=github&utm_medium=mcp&utm_campaign=gettranscript-mcp) — new accounts get **10 free credits**.
2. Create a key on the [API keys page](https://gettranscript.app/api-keys?utm_source=github&utm_medium=mcp&utm_campaign=gettranscript-mcp).

## Install

The server runs with `npx` and reads the key from `GETTRANSCRIPT_API_KEY`. It needs **[Node.js](https://nodejs.org) 18 or newer** on your computer (check with `node -v`).

> Using ChatGPT or Claude in the browser? Those apps connect only to remote MCP servers by URL; a hosted GetTranscript endpoint is planned. Until then, use one of the desktop clients below.

### Claude Code

```bash
claude mcp add gettranscript --env GETTRANSCRIPT_API_KEY=your_key -- npx -y gettranscript-mcp
```

### Claude Desktop

Open `claude_desktop_config.json` (create it if it doesn't exist) — on Windows press Win+R and enter `%APPDATA%\Claude`, on macOS it's in `~/Library/Application Support/Claude/`. Add the block below, save, then fully quit and reopen Claude Desktop:

```json
{
  "mcpServers": {
    "gettranscript": {
      "command": "npx",
      "args": ["-y", "gettranscript-mcp"],
      "env": { "GETTRANSCRIPT_API_KEY": "your_key" }
    }
  }
}
```

### Cursor

[![Install in Cursor](https://cursor.com/deeplink/mcp-install-dark.svg)](https://cursor.com/en/install-mcp?name=gettranscript&config=eyJjb21tYW5kIjoibnB4IiwiYXJncyI6WyIteSIsImdldHRyYW5zY3JpcHQtbWNwIl0sImVudiI6eyJHRVRUUkFOU0NSSVBUX0FQSV9LRVkiOiJ5b3VyX2tleSJ9fQ%3D%3D)

After installing, replace `your_key` with your API key in Cursor's MCP settings. Or add manually to `~/.cursor/mcp.json` (or `.cursor/mcp.json` in a project — keep it out of version control):

```json
{
  "mcpServers": {
    "gettranscript": {
      "command": "npx",
      "args": ["-y", "gettranscript-mcp"],
      "env": { "GETTRANSCRIPT_API_KEY": "your_key" }
    }
  }
}
```

### VS Code

[![Install in VS Code](https://img.shields.io/badge/VS_Code-Install_Server-0098FF?style=flat-square&logo=visualstudiocode&logoColor=white)](https://insiders.vscode.dev/redirect/mcp/install?name=gettranscript&inputs=%5B%7B%22type%22%3A%22promptString%22%2C%22id%22%3A%22gettranscript_api_key%22%2C%22description%22%3A%22GetTranscript%20API%20key%22%2C%22password%22%3Atrue%7D%5D&config=%7B%22command%22%3A%22npx%22%2C%22args%22%3A%5B%22-y%22%2C%22gettranscript-mcp%22%5D%2C%22env%22%3A%7B%22GETTRANSCRIPT_API_KEY%22%3A%22%24%7Binput%3Agettranscript_api_key%7D%22%7D%7D) [![Install in VS Code Insiders](https://img.shields.io/badge/VS_Code_Insiders-Install_Server-24bfa5?style=flat-square&logo=visualstudiocode&logoColor=white)](https://insiders.vscode.dev/redirect/mcp/install?name=gettranscript&inputs=%5B%7B%22type%22%3A%22promptString%22%2C%22id%22%3A%22gettranscript_api_key%22%2C%22description%22%3A%22GetTranscript%20API%20key%22%2C%22password%22%3Atrue%7D%5D&config=%7B%22command%22%3A%22npx%22%2C%22args%22%3A%5B%22-y%22%2C%22gettranscript-mcp%22%5D%2C%22env%22%3A%7B%22GETTRANSCRIPT_API_KEY%22%3A%22%24%7Binput%3Agettranscript_api_key%7D%22%7D%7D&quality=insiders)

VS Code asks for your API key when the server starts and stores it securely. Or add manually to `.vscode/mcp.json`:

```json
{
  "servers": {
    "gettranscript": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "gettranscript-mcp"],
      "env": { "GETTRANSCRIPT_API_KEY": "your_key" }
    }
  }
}
```

## Tools

| Tool | What it does |
|---|---|
| `get_transcript` | Transcript of one video (URL or ID). |
| `get_transcripts` | Transcripts of up to 100 videos in one job, returned as one document, plus a list of videos that failed and why. |
| `get_job` | Check a job that was still running when `get_transcripts` stopped waiting, and get its transcripts. |
| `list_jobs` | Your recent jobs with status and video counts. |

Common options: `format` (`txt` default, `md`, `json`, `srt`, `vtt`, `csv`) and `timestamps` (default `false`). `get_transcripts` also takes `wait_seconds` (default 120): large batches can take a few minutes, and if the time runs out you get a `job_id` to check later.

### Example prompts

- *"Get the transcript of https://youtu.be/dQw4w9WgXcQ and summarize it in five bullet points."*
- *"Here are 30 conference talks — get all their transcripts and list the tools each speaker mentions."*
- *"Fetch transcripts for these videos as Markdown and build a FAQ from them."*

## Environment variables

| Variable | Required | Default |
|---|---|---|
| `GETTRANSCRIPT_API_KEY` | yes | — |
| `GETTRANSCRIPT_BASE_URL` | no | `https://gettranscript.app` |

## Limits

- Up to 100 videos per call, 60 API requests per minute per key.
- Only videos with captions (creator-provided or YouTube auto-generated) can be transcribed. Private, removed or caption-less videos fail and their credits are refunded.
- Very long results are cut at 200,000 characters; the full result stays available in your [dashboard](https://gettranscript.app/usage?utm_source=github&utm_medium=mcp&utm_campaign=gettranscript-mcp).

Need a whole channel or playlist without code? Use the [bulk YouTube transcript extractor](https://gettranscript.app/bulk-transcript?utm_source=github&utm_medium=mcp&utm_campaign=gettranscript-mcp) on the website.

## Development

```bash
npm install
npm run build
GETTRANSCRIPT_API_KEY=your_key node dist/index.js
```

## License

MIT

---
*GetTranscript is an independent tool and is not affiliated with YouTube or Google LLC.*
