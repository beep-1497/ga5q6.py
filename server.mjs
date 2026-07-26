import express from "express";
import crypto from "crypto";

const app = express();
app.use(express.json());

// ---- CONFIG: change this to YOUR registered exam email ----
const EMAIL = "23f1001497@ds.study.iitm.ac.in";
const TOOL_NAME = "solve_challenge";
// -------------------------------------------------------------

function computeAnswer(challenge) {
  // sha256("${challenge}:${normalizedEmail}"), first 16 hex chars
  return crypto
    .createHash("sha256")
    .update(`${challenge}:${EMAIL}`)
    .digest("hex")
    .slice(0, 16);
}

app.post("/mcp", (req, res) => {
  const { method, id, params } = req.body || {};
  res.setHeader("Content-Type", "application/json");

  // 1. Handshake step 1: client says hello
  if (method === "initialize") {
    const sessionId = crypto.randomUUID();
    res.setHeader("Mcp-Session-Id", sessionId);
    return res.json({
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion: "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "exam-mcp-server", version: "1.0.0" },
      },
    });
  }

  // 2. Handshake step 2: client confirms it's ready (no reply needed)
  if (method === "notifications/initialized") {
    return res.status(202).end();
  }

  // 3. Client asks: "what tools do you have?"
  if (method === "tools/list") {
    return res.json({
      jsonrpc: "2.0",
      id,
      result: {
        tools: [
          {
            name: TOOL_NAME,
            description: "Solves the exam challenge from request headers.",
            inputSchema: {
              type: "object",
              properties: {},
              required: [],
            },
          },
        ],
      },
    });
  }

  // 4. Client actually calls the tool
  if (method === "tools/call") {
    const challenge = req.headers["x-exam-challenge"];

    if (!challenge) {
      return res.json({
        jsonrpc: "2.0",
        id,
        error: { code: -32602, message: "Missing X-Exam-Challenge header" },
      });
    }

    const answer = computeAnswer(challenge);

    return res.json({
      jsonrpc: "2.0",
      id,
      result: {
        content: [{ type: "text", text: answer }],
      },
    });
  }

  // Unknown method
  return res.json({
    jsonrpc: "2.0",
    id,
    error: { code: -32601, message: `Method not found: ${method}` },
  });
});

// Some MCP clients probe with GET — reply politely instead of crashing
app.get("/mcp", (req, res) => {
  res.status(405).json({ error: "Use POST for MCP requests" });
});

app.get("/", (req, res) => {
  res.send("MCP server is running. POST to /mcp");
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`MCP server listening on port ${PORT}`));
