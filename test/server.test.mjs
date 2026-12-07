// Starts the built server over stdio, like Claude Desktop or Cursor would.
// No network: only tool listing, input validation and the missing-key message.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

async function connect(env = {}) {
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ["dist/index.js"],
    env: { PATH: process.env.PATH, ...env },
  });
  const client = new Client({ name: "test", version: "1.0.0" });
  await client.connect(transport);
  return client;
}

test("lists four tools, each with safety annotations", async () => {
  const client = await connect();
  try {
    const { tools } = await client.listTools();
    const byName = Object.fromEntries(tools.map((t) => [t.name, t]));
    assert.deepEqual(Object.keys(byName).sort(), ["get_job", "get_transcript", "get_transcripts", "list_jobs"]);
    for (const t of tools) {
      assert.equal(typeof t.annotations?.readOnlyHint, "boolean", `${t.name} readOnlyHint`);
      assert.equal(t.annotations?.destructiveHint, false, `${t.name} destructiveHint`);
    }
    assert.equal(byName.list_jobs.annotations.readOnlyHint, true);
    assert.equal(byName.get_transcripts.inputSchema.properties.videos.maxItems, 100);
  } finally {
    await client.close();
  }
});

test("without an API key the tools explain how to get one", async () => {
  const client = await connect();
  try {
    const res = await client.callTool({ name: "get_transcript", arguments: { video: "dQw4w9WgXcQ" } });
    assert.equal(res.isError, true);
    assert.match(res.content[0].text, /GETTRANSCRIPT_API_KEY/);
    assert.match(res.content[0].text, /api-keys/);
  } finally {
    await client.close();
  }
});

test("rejects more than 100 videos before calling the API", async () => {
  const client = await connect({ GETTRANSCRIPT_API_KEY: "test" });
  try {
    const videos = Array.from({ length: 101 }, () => "dQw4w9WgXcQ");
    const res = await client.callTool({ name: "get_transcripts", arguments: { videos } });
    assert.equal(res.isError, true);
  } catch (e) {
    // Some SDK versions raise a protocol error for invalid input instead.
    assert.match(String(e), /100|too_big|Invalid/i);
  } finally {
    await client.close();
  }
});
