# GetTranscript MCP server

[![GetTranscript MCP server](https://glama.ai/mcp/servers/GetTranscript/gettranscript-mcp/badges/score.svg)](https://glama.ai/mcp/servers/GetTranscript/gettranscript-mcp)

Give Claude, Cursor, VS Code and other MCP clients the transcripts of YouTube videos — **one video or up to 100 at once**.

**Setup guide for Claude, ChatGPT, Cursor and other apps: [gettranscript.app/youtube-transcript-mcp](https://gettranscript.app/youtube-transcript-mcp?utm_source=github&utm_medium=mcp&utm_campaign=gettranscript-mcp)**

Most YouTube transcript MCP servers fetch a single video from your own IP and break as soon as YouTube blocks it. This server uses the [GetTranscript API](https://gettranscript.app/documentation?utm_source=github&utm_medium=mcp&utm_campaign=gettranscript-mcp), so requests come from our infrastructure and you can pass a whole list of videos in one call.

- 📄 Transcripts as clean text, Markdown, JSON, SRT, VTT or CSV
- 📚 Up to 100 videos per call — videos from different channels, a research list, a playlist you already have links for
- 🔗 Accepts any YouTube link (watch, youtu.be, Shorts, embed) or a bare video ID
- 💸 1 credit per video, failed videos are refunded automatically, credits never expire

## Get an API key

1. Sign in at [gettranscript.app](https://gettranscript.app/?utm_source=github&utm_medium=mcp&utm_campaign=gettranscript-mcp) — new accounts get **10 free credits**.
2. Create a key on the [API keys page](https://gettranscript.app/api-keys?utm_source=github&utm_medium=mcp&utm_campaign=gettranscript-mcp).

## Use it without installing (remote server)

Apps that connect to remote MCP servers by URL can use the hosted GetTranscript server (tested with Claude and OpenAI Codex):

```
https://gettranscript.app/mcp
```

Add it as a custom connector and sign in with your GetTranscript account when asked — no API key and no Node.js needed. Developers can send their API key instead (`Authorization: Bearer <key>` or an `x-api-key` header).

The npm package below is for clients that run MCP servers on your computer (Claude Code, Claude Desktop, Cursor, VS Code). It can also save transcripts straight to files (`save_to`).

## Install

The server runs with `npx` and reads the key from `GETTRANSCRIPT_API_KEY`. It needs **[Node.js](https://nodejs.org) 18 or newer** on your computer (check with `node -v`).

> Using Claude or ChatGPT in the browser or on your phone? Use the [remote server](#use-it-without-installing-remote-server) instead — nothing to install.

### Claude Code

```bash
claude mcp add gettranscript --env GETTRANSCRIPT_API_KEY=your_key -- npx -y gettranscript-mcp
```

### Claude Desktop

Add the block below to `claude_desktop_config.json` (create the file if it doesn't exist), save, then fully quit Claude Desktop (including the tray icon) and reopen it.

- **macOS:** `~/Library/Application Support/Claude/claude_desktop_config.json`
- **Windows:** the folder depends on the app version (`%APPDATA%\Claude`, or a `Claude-Data` / `Packages` folder under `%LOCALAPPDATA%` for newer builds). The quickest way to find the file is PowerShell:

  ```powershell
  Get-ChildItem $env:LOCALAPPDATA, $env:APPDATA -Recurse -Filter claude_desktop_config.json -ErrorAction SilentlyContinue | Select-Object FullName
  ```

  If the file already has other settings, add `"mcpServers": { ... },` right after the first `{` and keep the rest.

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

### Cline

In VS Code, open the Cline panel → **MCP Servers** → **Installed** → **Configure MCP Servers**, and add to `cline_mcp_settings.json`:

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

Or ask Cline to install it: it follows [llms-install.md](llms-install.md).

## Tools

| Tool | What it does |
|---|---|
| `get_transcript` | Transcript of one video (URL or ID). |
| `get_transcripts` | Transcripts of up to 100 videos in one job, returned as one document, plus a list of videos that failed and why. |
| `get_job` | Check a job that was still running when `get_transcripts` stopped waiting, and get its transcripts. |
| `list_jobs` | Your recent jobs with status and video counts. |

Common options: `format` (`txt` default, `md`, `json`, `srt`, `vtt`, `csv`), `timestamps` (default `false`) and `save_to`.

**`save_to`** — a folder on your computer (for example `~/Downloads`). The server writes the transcript file there and returns only the file path, its size and a short preview. This is much faster than returning a long transcript into the chat, so ask for it whenever you want a file, or for long videos and batches. A batch is saved as one file; existing files are never overwritten.

 `get_transcripts` also takes `wait_seconds` (default 120): large batches can take a few minutes, and if the time runs out you get a `job_id` to check later.

### Example prompts

- *"Get the transcript of https://www.youtube.com/watch?v=&lt;video-id&gt; and summarize it in five bullet points."*
- *"Save the transcripts of these 20 videos as Markdown to ~/Downloads/research."*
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
