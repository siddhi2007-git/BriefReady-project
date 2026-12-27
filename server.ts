import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CATEGORIES,
  MAX_REQUEST_CHARS,
  MIN_REQUEST_CHARS,
  PRIORITIES,
  STATUSES,
  type BriefPoint,
} from './shared/types.ts';
import {
  applyDeterministicRules,
  computeChanges,
  redactPII,
} from './server/rules.ts';
import {
  callGeminiAnalyse,
  callGeminiReply,
  GeminiConfigError,
  GeminiResponseError,
  MODEL_NAME,
} from './server/gemini.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

// Basic security headers for API and HTML responses
app.use((_req: Request, res: Response, next: NextFunction) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'no-referrer');
  next();
});

app.use(express.json({ limit: '64kb' }));

// Simple in-memory sliding-window rate limiter for /api routes
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_REQUESTS = 15;
const rateBuckets = new Map<string, number[]>();

function apiRateLimit(req: Request, res: Response, next: NextFunction) {
  const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
  const now = Date.now();
  const timestamps = rateBuckets.get(clientIp) ?? [];
  const recent = timestamps.filter((ts) => now - ts < RATE_WINDOW_MS);

  if (recent.length >= RATE_MAX_REQUESTS) {
    const oldest = recent[0];
    const retryAfterSec = Math.max(1, Math.ceil((RATE_WINDOW_MS - (now - oldest)) / 1000));
    res.setHeader('Retry-After', String(retryAfterSec));
    res.status(429).json({
      error: `Too many requests. Please wait ${retryAfterSec} seconds and try again.`,
      retryable: true,
    });
    return;
  }

  recent.push(now);
  rateBuckets.set(clientIp, recent);

  // Periodic lightweight cleanup to keep map bounded
  if (rateBuckets.size > 500) {
    for (const [ip, list] of rateBuckets.entries()) {
      const alive = list.filter((ts) => now - ts < RATE_WINDOW_MS);
      if (alive.length === 0) rateBuckets.delete(ip);
      else rateBuckets.set(ip, alive);
    }
  }

  next();
}

const VALID_CATEGORIES = new Set<string>(CATEGORIES);
const VALID_STATUSES = new Set<string>(STATUSES);
const VALID_PRIORITIES = new Set<string>(PRIORITIES);

function sanitizeIncomingPoints(input: unknown): BriefPoint[] {
  if (!Array.isArray(input)) return [];
  const out: BriefPoint[] = [];
  for (const item of input.slice(0, 100)) {
    if (!item || typeof item !== 'object') continue;
    const p = item as Record<string, unknown>;
    if (
      typeof p.id !== 'string' ||
      typeof p.category !== 'string' ||
      !VALID_CATEGORIES.has(p.category) ||
      typeof p.statement !== 'string' ||
      typeof p.status !== 'string' ||
      !VALID_STATUSES.has(p.status)
    ) {
      continue;
    }
    out.push({
      id: p.id.slice(0, 80),
      category: p.category as BriefPoint['category'],
      statement: p.statement.slice(0, 600),
      status: p.status as BriefPoint['status'],
      quote: typeof p.quote === 'string' ? p.quote.slice(0, 1000) : '',
      question: typeof p.question === 'string' ? p.question.slice(0, 600) : '',
      priority:
        typeof p.priority === 'string' && VALID_PRIORITIES.has(p.priority)
          ? (p.priority as BriefPoint['priority'])
          : 'medium',
      source: p.source === 'reply' ? 'reply' : p.source === 'original' ? 'original' : 'none',
    });
  }
  return out;
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok' });
});

app.post('/api/analyse', apiRateLimit, async (req: Request, res: Response) => {
  try {
    const rawText = req.body?.text;
    if (typeof rawText !== 'string') {
      res.status(400).json({ error: 'Please paste a client request to analyse.', retryable: false });
      return;
    }

    const trimmed = rawText.trim();
    if (trimmed.length < MIN_REQUEST_CHARS) {
      res.status(400).json({
        error: `Please add more detail (at least ${MIN_REQUEST_CHARS} characters) before analysing.`,
        retryable: false,
      });
      return;
    }
    if (rawText.length > MAX_REQUEST_CHARS) {
      res.status(400).json({
        error: `Request exceeds the ${MAX_REQUEST_CHARS.toLocaleString()} character limit.`,
        retryable: false,
      });
      return;
    }

    // 1. Replace emails and phone numbers with same-length placeholders before calling Gemini
    const redaction = redactPII(rawText);

    // 2 & 3. Call Gemini with strict JSON schema; validate and retry once if invalid
    const rawPoints = await callGeminiAnalyse(redaction.redacted);

    // 4, 5 & 6. Quote check, vague word rule, and checklist rule in deterministic code
    const processed = applyDeterministicRules(rawPoints, {
      originalText: rawText,
      originalRedacted: redaction.redacted,
      replyTexts: [],
      replyRedactedTexts: [],
    });

    res.json({
      points: processed.points,
      meta: {
        redactedCount: redaction.count,
        quoteDowngrades: processed.quoteDowngrades,
        vagueDowngrades: processed.vagueDowngrades,
        checklistAdditions: processed.checklistAdditions,
        modelUsed: MODEL_NAME,
      },
    });
  } catch (err) {
    if (err instanceof GeminiConfigError) {
      res.status(503).json({ error: err.message, retryable: false });
      return;
    }
    if (err instanceof GeminiResponseError) {
      res.status(502).json({ error: err.message, retryable: err.retryable });
      return;
    }
    console.error('Error in /api/analyse:', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ error: 'An unexpected error occurred. Please try again.', retryable: true });
  }
});

app.post('/api/reply', apiRateLimit, async (req: Request, res: Response) => {
  try {
    const originalRequest = req.body?.originalRequest;
    const rawReplies = req.body?.replies;
    const rawCurrentPoints = req.body?.currentPoints;

    if (typeof originalRequest !== 'string' || originalRequest.trim().length < MIN_REQUEST_CHARS) {
      res.status(400).json({ error: 'Original project request is missing or too short.', retryable: false });
      return;
    }
    if (originalRequest.length > MAX_REQUEST_CHARS) {
      res.status(400).json({ error: 'Original request exceeds character limit.', retryable: false });
      return;
    }
    if (!Array.isArray(rawReplies) || rawReplies.length === 0) {
      res.status(400).json({ error: "Please paste the client's reply before updating the brief.", retryable: false });
      return;
    }

    const replyTexts: string[] = [];
    for (const r of rawReplies.slice(-10)) {
      if (typeof r !== 'string' || r.trim().length === 0) continue;
      if (r.length > MAX_REQUEST_CHARS) {
        res.status(400).json({
          error: `A client reply exceeds the ${MAX_REQUEST_CHARS.toLocaleString()} character limit.`,
          retryable: false,
        });
        return;
      }
      replyTexts.push(r);
    }

    if (replyTexts.length === 0) {
      res.status(400).json({ error: "Please paste the client's reply before updating the brief.", retryable: false });
      return;
    }

    const latestReply = replyTexts[replyTexts.length - 1];
    if (latestReply.trim().length < 3) {
      res.status(400).json({ error: 'Please paste a meaningful client reply.', retryable: false });
      return;
    }

    const currentPoints = sanitizeIncomingPoints(rawCurrentPoints);

    // 1. Redact PII in original request and every client reply with same-length placeholders
    const origRedaction = redactPII(originalRequest);
    const replyRedactions = replyTexts.map((r) => redactPII(r));
    const totalRedacted =
      origRedaction.count + replyRedactions.reduce((sum, r) => sum + r.count, 0);

    // 2 & 3. Call Gemini with strict JSON schema; validate and retry once if invalid
    const geminiResult = await callGeminiReply(
      origRedaction.redacted,
      replyRedactions.map((r) => r.redacted),
      currentPoints,
    );

    // 4, 5 & 6. Verify quotes against original OR reply, apply vague word & checklist rules
    const processed = applyDeterministicRules(geminiResult.points, {
      originalText: originalRequest,
      originalRedacted: origRedaction.redacted,
      replyTexts,
      replyRedactedTexts: replyRedactions.map((r) => r.redacted),
    });

    // Compute accurate deterministic "What changed" list
    const changes = computeChanges(currentPoints, processed.points, geminiResult.changes);

    res.json({
      points: processed.points,
      changes,
      meta: {
        redactedCount: totalRedacted,
        quoteDowngrades: processed.quoteDowngrades,
        vagueDowngrades: processed.vagueDowngrades,
        checklistAdditions: processed.checklistAdditions,
        modelUsed: MODEL_NAME,
      },
    });
  } catch (err) {
    if (err instanceof GeminiConfigError) {
      res.status(503).json({ error: err.message, retryable: false });
      return;
    }
    if (err instanceof GeminiResponseError) {
      res.status(502).json({ error: err.message, retryable: err.retryable });
      return;
    }
    console.error('Error in /api/reply:', err instanceof Error ? err.message : 'Unknown error');
    res.status(500).json({ error: 'An unexpected error occurred while updating the brief.', retryable: true });
  }
});

// Malformed JSON body error handler
app.use((err: Error & { status?: number }, _req: Request, res: Response, next: NextFunction) => {
  if (err && err.status === 400 && 'body' in err) {
    res.status(400).json({ error: 'Invalid JSON request body.', retryable: false });
    return;
  }
  next(err);
});

async function start() {
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BriefReady server listening on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
