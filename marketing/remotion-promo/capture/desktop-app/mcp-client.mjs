// Minimal MCP client over Streamable HTTP (JSON-RPC in POST bodies), enough to
// call the desktop app's tools at CRAVFTED_MCP_PORT. No SDK needed.
const url = process.env.CRAVFTED_MCP_URL ?? "http://127.0.0.1:47899/mcp";
let session = "";
let nextId = 1;

async function rpc({ method, params, notify = false }) {
  const body = { jsonrpc: "2.0", method, params, ...(notify ? {} : { id: nextId++ }) };
  const res = await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      accept: "application/json, text/event-stream",
      ...(session ? { "mcp-session-id": session } : {}),
    },
    body: JSON.stringify(body),
  });
  session = res.headers.get("mcp-session-id") ?? session;
  if (notify) return null;
  const text = await res.text();
  // The server may answer as an SSE stream: the JSON sits on the data: line.
  const json = text.startsWith("{")
    ? text
    : text
        .split("\n")
        .filter((line) => line.startsWith("data:"))
        .map((line) => line.slice(5))
        .join("");
  const reply = JSON.parse(json);
  if (reply.error) throw new Error(`${method}: ${reply.error.message}`);
  return reply.result;
}

export async function connect() {
  await rpc({
    method: "initialize",
    params: {
      protocolVersion: "2025-06-18",
      capabilities: {},
      clientInfo: { name: "promo-capture", version: "1" },
    },
  });
  await rpc({ method: "notifications/initialized", notify: true });
}

/** Calls one tool and returns its structured result; throws on a tool error. */
export async function callTool({ name, args }) {
  const result = await rpc({ method: "tools/call", params: { name, arguments: args } });
  if (result.isError) throw new Error(`${name}: ${result.content?.[0]?.text}`);
  return result.structuredContent ?? result.content;
}
