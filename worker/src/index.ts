import {
  CLEANUP_MODEL,
  CLEANUP_REASONING_EFFORT,
  runCleanup,
  validateCleanupRequest,
  type AiBinding,
} from "./cleanup.ts";

export interface WorkerEnv {
  AI: AiBinding;
  CLEANUP_API_KEY?: string;
}

const MAX_BODY_BYTES = 64 * 1024; // 64 KB cap

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Max-Age": "86400",
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...CORS_HEADERS,
    },
  });
}

async function constantTimeEqual(a: string, b: string): Promise<boolean> {
  const encoder = new TextEncoder();
  const [digestA, digestB] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(a)),
    crypto.subtle.digest("SHA-256", encoder.encode(b)),
  ]);
  const bytesA = new Uint8Array(digestA);
  const bytesB = new Uint8Array(digestB);
  if (bytesA.length !== bytesB.length) return false;
  let diff = 0;
  for (let i = 0; i < bytesA.length; i += 1) {
    diff |= bytesA[i] ^ bytesB[i];
  }
  return diff === 0;
}

async function isAuthorized(request: Request, env: WorkerEnv): Promise<boolean> {
  const expected = env.CLEANUP_API_KEY?.trim();
  if (!expected) {
    return true;
  }
  const authHeader = request.headers.get("Authorization") ?? "";
  if (!authHeader.startsWith("Bearer ")) {
    return false;
  }
  const provided = authHeader.slice("Bearer ".length).trim();
  if (!provided) {
    return false;
  }
  return constantTimeEqual(provided, expected);
}

async function readBoundedJson(request: Request, maxBytes: number): Promise<{ ok: true; data: unknown } | { ok: false; status: number; error: string }> {
  const contentLength = request.headers.get("Content-Length");
  if (contentLength) {
    const parsed = Number.parseInt(contentLength, 10);
    if (Number.isFinite(parsed) && parsed > maxBytes) {
      return { ok: false, status: 413, error: `Request body exceeds ${maxBytes} bytes.` };
    }
  }

  if (!request.body) {
    return { ok: false, status: 400, error: "Request body is required." };
  }

  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel();
        return { ok: false, status: 413, error: `Request body exceeds ${maxBytes} bytes.` };
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }

  const text = new TextDecoder().decode(merged);
  try {
    return { ok: true, data: JSON.parse(text) };
  } catch {
    return { ok: false, status: 400, error: "Invalid JSON payload." };
  }
}

export async function handleRequest(request: Request, env: WorkerEnv): Promise<Response> {
  const requestId = crypto.randomUUID();
  const url = new URL(request.url);

  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if ((url.pathname === "/" || url.pathname === "/v1/health") && request.method === "GET") {
    return jsonResponse({
      ok: true,
      service: "moonflow-cleanup",
      model: CLEANUP_MODEL,
      reasoningEffort: CLEANUP_REASONING_EFFORT,
      authRequired: Boolean(env.CLEANUP_API_KEY?.trim()),
    });
  }

  if (url.pathname === "/v1/cleanup" && request.method === "POST") {
    if (!(await isAuthorized(request, env))) {
      console.log(JSON.stringify({ event: "cleanup.unauthorized", requestId }));
      return jsonResponse({ error: "Unauthorized." }, 401);
    }

    const bodyResult = await readBoundedJson(request, MAX_BODY_BYTES);
    if (!bodyResult.ok) {
      return jsonResponse({ error: bodyResult.error }, bodyResult.status);
    }

    const validation = validateCleanupRequest(bodyResult.data);
    if (!validation.ok) {
      return jsonResponse({ error: validation.error }, 400);
    }

    try {
      const result = await runCleanup(env.AI, validation.value);
      // Privacy-first structured log: metadata only, never log dictation content.
      console.log(
        JSON.stringify({
          event: "cleanup.ok",
          requestId,
          model: result.model,
          reasoningEffort: result.reasoningEffort,
          rawLength: result.raw.length,
          cleanedLength: result.cleaned.length,
          changed: result.changed,
          latencyMs: result.latencyMs,
          tone: validation.value.tone ?? "neutral",
          hasDictionary: Boolean(validation.value.dictionary?.length),
        }),
      );
      return jsonResponse(result, 200);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      const needsPaidPlan = /paid plan|ai gateway credits|billing|not available on the free/i.test(message);
      console.error(
        JSON.stringify({
          event: "cleanup.error",
          requestId,
          model: CLEANUP_MODEL,
          needsPaidPlan,
          error: message,
        }),
      );
      return jsonResponse(
        {
          error: needsPaidPlan
            ? "DeepSeek V4.1 Flash 1214 requires a Workers Paid plan or prepaid AI Gateway credits."
            : "Transcript cleanup failed.",
          code: needsPaidPlan ? "PAID_PLAN_REQUIRED" : "AI_ERROR",
          requestId,
        },
        needsPaidPlan ? 402 : 502,
      );
    }
  }

  return jsonResponse({ error: "Not found." }, 404);
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    return handleRequest(request, env);
  },
} satisfies ExportedHandler<WorkerEnv>;
