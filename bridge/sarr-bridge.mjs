#!/usr/bin/env node
// Sarr Voice bridge: phone app <-> OpenCode session + Edge TTS.
// HTTP server on the LAN: POST /chat {text} -> {reply, spokenText, audioBase64, mime, duration}
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";
import { EdgeTTS } from "@andresaya/edge-tts";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const CONFIG_PATH = path.join(DIR, "config.json");
const BRIDGE_PATH = path.join(DIR, "bridge.json");
const SERVICE_PATH = joinHome(".config", "opencode", "service.json");
const SERVICE_STATE_PATH = joinHome(".local", "state", "opencode", "service.json");
// Local working folder for the OpenCode session and phone attachments (works on Windows and Linux).
const WORK_DIR = process.env.SARR_VOICE_WORKDIR || path.join(DIR, "workspace");
const ATTACHMENTS_DIR = path.join(WORK_DIR, "attachments");
const PORT = Number(process.env.SARR_VOICE_PORT || 8790);
const HOST = process.env.SARR_VOICE_HOST || "0.0.0.0";
const execFileAsync = promisify(execFile);
const IS_WIN = process.platform === "win32";
const STT_BIN =
  process.env.SARR_STT_BIN ||
  joinHome(".local", "share", "sarr-voice", "whisper.cpp", "build", "bin", IS_WIN ? "whisper-cli.exe" : "whisper-cli");
const STT_MODEL =
  process.env.SARR_STT_MODEL ||
  joinHome(".local", "share", "sarr-voice", "whisper.cpp", "models", "ggml-base.en.bin");
const ALLOWED_VOICES = new Set([
  "en-US-EmmaMultilingualNeural",
  "en-US-EmmaNeural",
  "en-US-AvaMultilingualNeural",
  "en-US-AvaNeural",
  "en-US-AriaNeural",
  "en-US-MichelleNeural",
  "en-US-JennyNeural",
  "en-GB-HollieNeural",
  "en-US-AndrewMultilingualNeural",
  "en-US-BrianMultilingualNeural",
  "en-US-GuyNeural",
  "en-US-ChristopherNeural",
]);


// Turn Markdown-ish assistant output into clean prose for speech.
function prepareSpeech(input, maxChars = 3200) {
  let text = String(input ?? "").replace(/\r\n?/g, "\n");
  text = text.replace(/```[\s\S]*?```/g, "\n[code block omitted]\n");
  text = text.replace(/!\[([^\]]*)\]\([^)]*\)/g, "$1");
  text = text.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1");
  text = text.replace(/https?:\/\/[^\s)]+/g, "a link");
  text = text.replace(/<[^>]+>/g, " ");
  text = text.split("\n").map((line) => {
    if (/^\s*\|?[\s:|-]+\|[\s:|-]*$/.test(line) && line.includes("-")) return "";
    if (/^\s*\|.*\|\s*$/.test(line)) return line.split("|").map((c) => c.trim()).filter(Boolean).join(", ");
    return line.replace(/^\s{0,3}#{1,6}\s+/, "").replace(/^\s{0,3}>\s?/, "").replace(/^\s*[-*+]\s+/, "");
  }).join("\n");
  text = text
    .replace(/`([^`]*)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/~~([^~]+)~~/g, "$1")
    .replace(/\*([^*\n]+)\*/g, "$1")
    .replace(/`/g, "");
  text = text.replace(/[ \t]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (Number.isFinite(maxChars) && maxChars > 0 && text.length > maxChars) {
    const slice = text.slice(0, maxChars);
    const cut = Math.max(slice.lastIndexOf(". "), slice.lastIndexOf("! "), slice.lastIndexOf("? "), slice.lastIndexOf("\n"));
    text = (cut > maxChars * 0.5 ? slice.slice(0, cut + 1) : slice.replace(/\s+\S*$/, "")).trim();
  }
  return text;
}

function joinHome(...parts) {
  return path.join(os.homedir(), ...parts);
}

function readJson(file, fallback = {}) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}

function loadVoice() {
  const c = readJson(CONFIG_PATH);
  return {
    voice: c.voice || "en-US-EmmaMultilingualNeural",
    rate: c.rate || "+4%",
    maxChars: Number(c.maxChars || 3200),
  };
}

function opencodeConn() {
  // Prefer explicit env vars, then the live service registration file, then the config file.
  const reg = readJson(SERVICE_STATE_PATH);
  const svc = readJson(SERVICE_PATH);
  let base = process.env.OPENCODE_URL || reg.url || "http://127.0.0.1:49374";
  try {
    const u = new URL(base);
    if (u.hostname === "0.0.0.0" || u.hostname === "::" || u.hostname === "[::]") u.hostname = "127.0.0.1";
    base = u.toString().replace(/\/+$/, "");
  } catch {}
  const password = process.env.OPENCODE_PASSWORD || svc.password || reg.password;
  if (!password) {
    throw new Error(`OpenCode service password not found. Start OpenCode Desktop once, then check ${SERVICE_PATH}`);
  }
  return { base, auth: "Basic " + Buffer.from(`opencode:${password}`).toString("base64") };
}

async function oc(method, urlPath, body) {
  const { base, auth } = opencodeConn();
  const headers = { authorization: auth };
  if (body !== undefined) headers["content-type"] = "application/json";
  const res = await fetch(`${base}${urlPath}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`OpenCode ${method} ${urlPath}: HTTP ${res.status} (${text.slice(0, 200)})`);
  }
  if (!res.ok) {
    throw new Error(`OpenCode ${method} ${urlPath}: ${data?.message || data?.error || `HTTP ${res.status}`}`);
  }
  return data;
}

let sessionId = readJson(BRIDGE_PATH).sessionId || "";

async function ensureSession() {
  if (sessionId) {
    try {
      const got = await oc("GET", `/api/session/${sessionId}`);
      if (got?.data?.id) return sessionId;
    } catch {
      // session deleted; create a fresh one below
      sessionId = "";
    }
  }
  fs.mkdirSync(WORK_DIR, { recursive: true });
  const created = await oc("POST", "/api/session", {
    title: "Sarr Voice (phone)",
    location: { directory: WORK_DIR },
  });
  sessionId = created?.data?.id;
  if (!sessionId) throw new Error("Could not create an OpenCode session for the voice bridge");
  const current = readJson(BRIDGE_PATH);
  fs.writeFileSync(BRIDGE_PATH, JSON.stringify({ ...current, sessionId }, null, 2) + "\n", { mode: 0o600 });
  console.log(`[bridge] created session ${sessionId}`);
  return sessionId;
}

const VOICE_PREFIX =
  "(Voice call from the user's phone. Reply as Sarr for text-to-speech: natural spoken English, " +
  "calm and direct, 1 to 3 short sentences unless they ask for detail. No markdown, no lists, no code, no URLs. " +
  "Their message:) ";

async function transcribeWav(audioBuffer) {
  if (!fs.existsSync(STT_BIN) || !fs.existsSync(STT_MODEL)) {
    throw new Error("Speech-to-text is not installed on the PC (whisper.cpp/model missing)");
  }
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "sarr-stt-"));
  const wavPath = path.join(tmpDir, "speech.wav");
  try {
    fs.writeFileSync(wavPath, audioBuffer);
    const { stdout } = await execFileAsync(
      STT_BIN,
      ["-m", STT_MODEL, "-f", wavPath, "-l", "en", "-nt", "-np"],
      { timeout: 120_000, maxBuffer: 10 * 1024 * 1024 },
    );
    return String(stdout || "")
      .replace(/\[[^\]]*\]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function askOpenCode(text) {
  const sid = await ensureSession();
  const promptText = VOICE_PREFIX + text;
  const sent = await oc("POST", `/api/session/${sid}/prompt`, { text: promptText, delivery: "steer" });
  const promptTime = Number(sent?.data?.time?.created || Date.now());
  const deadline = Date.now() + 1_800_000;

  for (;;) {
    const resp = await oc("GET", `/api/session/${sid}/message?order=desc&limit=20`);
    const messages = Array.isArray(resp?.data) ? resp.data : [];
    // Find the idle record that closes this run (created at/after our prompt).
    const idle = messages.find(
      (m) => m?.type === "idle" && Number(m?.time?.created || 0) >= promptTime - 50,
    );
    if (idle) {
      if (idle.outcome && idle.outcome !== "succeeded") {
        throw new Error(`OpenCode run ended with outcome: ${idle.outcome}`);
      }
      const assistant = messages
        .filter((m) => m?.type === "assistant" && Number(m?.time?.created || 0) >= promptTime - 50)
        .sort((a, b) => Number(a?.time?.created || 0) - Number(b?.time?.created || 0))
        .pop();
      const parts = (assistant?.content || [])
        .filter((p) => p?.type === "text" && typeof p.text === "string" && p.text.trim())
        .map((p) => p.text.trim());
      const reply = parts.join("\n\n").trim();
      if (!reply) throw new Error("OpenCode finished without a text reply");
      return reply;
    }
    if (Date.now() > deadline) throw new Error("Timed out waiting for OpenCode to reply");
    await new Promise((r) => setTimeout(r, 300));
  }
}

async function synthesize(spoken, voiceConfig) {
  let lastError;
  for (let attempt = 1; attempt <= 4; attempt++) {
    try {
      const tts = new EdgeTTS();
      const out = await tts.generate(spoken, voiceConfig.voice, { rate: voiceConfig.rate });
      if (!out?.audio?.length) throw new Error("Text-to-speech returned no audio");
      const mp3 = Buffer.from(out.audio);
      return { mp3, duration: Math.max(1, Math.round(Number(out.duration) || 0)) };
    } catch (error) {
      lastError = error;
      const message = String(error?.message || error);
      if (!/429|too many|rate limit|throttl/i.test(message) || attempt === 4) throw error;
      const waitMs = attempt * 1500;
      console.warn(`[bridge] TTS busy (${message}); retrying in ${waitMs}ms (attempt ${attempt}/4)`);
      await new Promise((resolve) => setTimeout(resolve, waitMs));
    }
  }
  throw lastError;
}

// Serialize requests so turns stay ordered.
let queue = Promise.resolve();
function enqueue(fn) {
  const run = queue.then(fn, fn);
  queue = run.catch(() => {});
  return run;
}

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(body),
    "cache-control": "no-store",
  });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > 30_000_000) {
        reject(new Error("Request body too large"));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

const IMAGE_MIME = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".gif": "image/gif",
};
const IMAGE_ROOTS = [os.homedir(), WORK_DIR];

function saveAttachments(rawList) {
  const saved = [];
  if (!Array.isArray(rawList)) return saved;
  for (const item of rawList.slice(0, 5)) {
    try {
      const b64 = String(item?.base64 || "").trim();
      if (!b64) continue;
      const buf = Buffer.from(b64, "base64");
      if (buf.length < 1 || buf.length > 8 * 1024 * 1024) continue;
      const safe =
        path.basename(String(item?.name || "attachment")).replace(/[^A-Za-z0-9._-]+/g, "_").slice(0, 120) ||
        "attachment";
      fs.mkdirSync(ATTACHMENTS_DIR, { recursive: true });
      const dest = path.join(
        ATTACHMENTS_DIR,
        `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${safe}`,
      );
      fs.writeFileSync(dest, buf);
      saved.push({
        path: dest,
        name: safe,
        mime: String(item?.mime || "application/octet-stream"),
        size: buf.length,
      });
    } catch {
      // skip bad attachment
    }
  }
  return saved;
}

function allowedImagePath(rawPath) {
  const cleaned = String(rawPath || "").trim().replace(/^<|>$/g, "");
  if (!cleaned) return null;
  const resolved = path.resolve(cleaned);
  const inRoot = IMAGE_ROOTS.some((root) => resolved === root || resolved.startsWith(root + path.sep));
  if (!inRoot) return null;
  const mime = IMAGE_MIME[path.extname(resolved).toLowerCase()];
  if (!mime) return null;
  try {
    const stat = fs.statSync(resolved);
    if (!stat.isFile() || stat.size < 16 || stat.size > 8 * 1024 * 1024) return null;
  } catch {
    return null;
  }
  return { resolved, mime };
}

// Pull local image attachments out of a reply:
//   [[image:/absolute/path.png]]   or   ![alt](/absolute/path.png)
function extractImages(replyText) {
  const images = [];
  const re = /(?:!\[[^\]]*\]\(([^)\n]+)\)|\[\[image:([^\]\n]+)\]\])/g;
  const cleaned = String(replyText || "").replace(re, (whole, mdPath, markerPath) => {
    const found = allowedImagePath(mdPath ?? markerPath);
    if (!found) return "";
    if (images.length < 6) {
      try {
        images.push({
          name: path.basename(found.resolved),
          mime: found.mime,
          base64: fs.readFileSync(found.resolved).toString("base64"),
        });
      } catch {
        return "";
      }
    }
    return "";
  }).replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  return { cleaned, images };
}

async function handleChat(payload) {
  const started = Date.now();
  const voiceConfig = loadVoice();
  const requestedVoice = String(payload.voice || "").trim();
  if (ALLOWED_VOICES.has(requestedVoice)) voiceConfig.voice = requestedVoice;
  let userText = String(payload.text || "").trim();
  const audioBase64 = String(payload.audioBase64 || "").trim();
  if (!userText && audioBase64) {
    const audioBuffer = Buffer.from(audioBase64, "base64");
    if (audioBuffer.length < 200) throw new Error("Audio message is empty");
    userText = await transcribeWav(audioBuffer);
    if (!userText) throw new Error("Didn't catch any speech in that recording");
    console.log(`[bridge] stt (${audioBuffer.length} bytes): ${userText.slice(0, 160)}`);
  }
  const attachments = saveAttachments(payload.attachments);
  if (attachments.length) {
    console.log(`[bridge] attachments: ${attachments.map((a) => `${a.name} (${a.size}b)`).join(", ")}`);
  }
  if (!userText && attachments.length === 0) throw new Error("text, audioBase64 or attachments is required");
  if (userText.length > 4000) throw new Error("text is too long (max 4000 characters)");

  let promptText = userText;
  if (attachments.length) {
    const list = attachments
      .map((a) => `- ${a.path} (name: ${a.name}, type: ${a.mime}, size: ${a.size} bytes)`)
      .join("\n");
    promptText =
      (userText ? userText + "\n\n" : "") +
      "[The user attached files from their phone, saved locally on this PC. " +
      "Inspect them with your file-reading tools (read the image to view it).]\n" +
      list;
  }

  const rawReply = await askOpenCode(promptText);
  const { cleaned: reply, images } = extractImages(rawReply);
  const speechSource = reply || (images.length ? "Here is the image." : rawReply);
  const spoken = prepareSpeech(speechSource, voiceConfig.maxChars) || speechSource;
  const audio = await synthesize(spoken, voiceConfig);
  const attachmentLabel = attachments.length
    ? `${userText ? " " : ""}[attached: ${attachments.map((a) => a.name).join(", ")}]`
    : "";
  console.log(
    `[bridge] ${new Date().toISOString()} turn ok: ${userText.length} chars in, ` +
      `${attachments.length} files, reply ${reply.length} chars, ` +
      `images ${images.length}, voice ${voiceConfig.voice}, audio ${audio.mp3.length} bytes/${audio.duration}s, ` +
      `total ${Date.now() - started}ms`,
  );
  return {
    ok: true,
    reply,
    heard: userText + attachmentLabel,
    images,
    spokenText: spoken,
    mime: "audio/mpeg",
    duration: audio.duration,
    audioBase64: audio.mp3.toString("base64"),
  };
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || "/", "http://localhost");
    if (req.method === "GET" && (url.pathname === "/health" || url.pathname === "/")) {
      const voice = loadVoice();
      let session = null;
      try {
        session = await ensureSession();
      } catch {}
      return sendJson(res, 200, {
        ok: true,
        service: "sarr-voice-bridge",
        voice: voice.voice,
        voices: [...ALLOWED_VOICES],
        rate: voice.rate,
        sessionId: session,
        time: Date.now(),
      });
    }
    if (req.method === "POST" && url.pathname === "/chat") {
      const raw = await readBody(req);
      let payload;
      try {
        payload = JSON.parse(raw || "{}");
      } catch {
        return sendJson(res, 400, { ok: false, error: "Invalid JSON body" });
      }
      try {
        const result = await enqueue(() => handleChat(payload));
        return sendJson(res, 200, result);
      } catch (error) {
        console.error(`[bridge] chat error: ${error?.message || error}`);
        return sendJson(res, 500, { ok: false, error: error?.message || String(error) });
      }
    }
    sendJson(res, 404, { ok: false, error: "Not found" });
  } catch (error) {
    console.error(`[bridge] request error: ${error?.message || error}`);
    try {
      sendJson(res, 500, { ok: false, error: error?.message || String(error) });
    } catch {}
  }
});

server.listen(PORT, HOST, async () => {
  console.log(`[bridge] Sarr Voice bridge listening on http://${HOST}:${PORT}`);
  try { const c = opencodeConn(); console.log(`[bridge] OpenCode at ${c.base}`); } catch (e) { console.error(`[bridge] ${e.message}`); }
  console.log(`[bridge] Speech-to-text: ${STT_BIN}`);
  try {
    const sid = await ensureSession();
    console.log(`[bridge] OpenCode session: ${sid}`);
  } catch (error) {
    console.error(`[bridge] startup warning: ${error?.message || error}`);
  }
});
