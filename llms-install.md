# Installing the GetTranscript MCP server

These steps are for an AI agent (such as Cline) setting up this server for a user.

## 1. Get an API key

The server needs a GetTranscript API key in the `GETTRANSCRIPT_API_KEY` environment variable.

- Ask the user for their key. If they don't have one, tell them to sign in at https://gettranscript.app and create a key at https://gettranscript.app/api-keys. New accounts get 10 free credits.
- Never invent a key or commit it to a repository.

## 2. Add the server

No clone or build is needed: the server runs from npm with `npx` (Node.js 18 or newer).

Add this entry to the MCP settings file (for Cline: `cline_mcp_settings.json`, opened from the Cline panel via **MCP Servers → Installed → Configure MCP Servers**). Keep any servers that are already there.

```json
{
  "mcpServers": {
    "gettranscript": {
      "command": "npx",
      "args": ["-y", "gettranscript-mcp"],
      "env": { "GETTRANSCRIPT_API_KEY": "<the user's key>" }
    }
  }
}
```

Optional: `GETTRANSCRIPT_BASE_URL` (default `https://gettranscript.app`).

## 3. Check that it works

The server should show four tools: `get_transcript`, `get_transcripts`, `get_job`, `list_jobs`.

Test with one short public video that has captions, for example:

> Use get_transcript for https://www.youtube.com/watch?v=WhNzhnXO16c

This uses 1 credit from the user's balance (videos without captions are refunded). A `401` error means the key is missing or wrong.

## Notes

- `get_transcripts` takes up to 100 video links or IDs per call; for long batches it may return a `job_id` to check later with `get_job`.
- Formats: `txt`, `md`, `srt`, `vtt`, `csv`, `json`.
- Clients that connect by URL can use the hosted server instead of npm: `https://gettranscript.app/mcp` (Streamable HTTP, sign in with a GetTranscript account or send the API key as a Bearer token).
