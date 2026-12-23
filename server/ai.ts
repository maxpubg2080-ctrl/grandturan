import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { GoogleGenAI } from '@google/genai';
import { db, nowIso, todayIso } from './db';

export type AiTask = 'baho' | 'javob' | 'xulosa' | 'hisob' | 'tekshir' | 'ovoz' | 'test';
type Provider = 'claude' | 'gemini';

const CLAUDE_MODEL = process.env.CLAUDE_MODEL || 'claude-3-5-haiku-latest';
const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-helium';
const TRANSCRIBE_MODEL = 'gemini-3.5-transcribe';
const TTS_MODEL = 'gemini-3.8-flash-lite-tts';
const TTS_CACHE_DIR = path.resolve(process.cwd(), 'data', 'uploads', 'tts');

// Shared server-side Gemini client using default v1beta/v1 endpoint
const geminiAi = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

// Dedicated audio client (v1beta required for gemini-3.5-transcribe)
const audioAi = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      apiVersion: 'v1beta',
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

function loadSystemPrompt(): string {
  try {
    return fs.readFileSync(path.resolve(process.cwd(), 'prompt', 'api.txt'), 'utf-8');
  } catch {
    return 'You are the internal AI assistant of GrandTuranCRM. Be concise and business-like.';
  }
}

const TASK_CONFIG: Record<AiTask, { order: Provider[]; maxTokens: number; temp: number }> = {
  baho: { order: ['claude', 'gemini'], maxTokens: 400, temp: 0.3 },
  javob: { order: ['claude', 'gemini'], maxTokens: 600, temp: 0.3 },
  xulosa: { order: ['gemini', 'claude'], maxTokens: 500, temp: 0.3 },
  hisob: { order: ['gemini', 'claude'], maxTokens: 300, temp: 0.1 },
  tekshir: { order: ['gemini', 'claude'], maxTokens: 400, temp: 0.3 },
  ovoz: { order: ['gemini'], maxTokens: 400, temp: 0.0 },
  test: { order: ['gemini', 'claude'], maxTokens: 40, temp: 0.0 },
};

function estimateUsd(provider: Provider, tokIn: number, tokOut: number): number {
  if (provider === 'claude') {
    return (tokIn / 1_000_000) * 0.8 + (tokOut / 1_000_000) * 4.0;
  }
  return (tokIn / 1_000_000) * 0.1 + (tokOut / 1_000_000) * 0.4;
}

export function getMonthlyUsage(firmaId: number) {
  const oy = todayIso().slice(0, 7);
  const firm = db.prepare('SELECT ai_limit FROM firmalar WHERE id = ?').get(firmaId) as { ai_limit: number } | undefined;
  const limit = Number(firm?.ai_limit ?? process.env.AI_OYLIK_LIMIT ?? 6);
  const row = db
    .prepare(`SELECT COALESCE(SUM(usd), 0) as total, COUNT(*) as calls FROM ai_sarf WHERE firma_id = ? AND oy = ?`)
    .get(firmaId, oy) as { total: number; calls: number };

  const byProvider = db
    .prepare(
      `SELECT provayder, COUNT(*) as calls, COALESCE(SUM(tok_in), 0) as tok_in, COALESCE(SUM(tok_out), 0) as tok_out, COALESCE(SUM(usd), 0) as usd
       FROM ai_sarf WHERE firma_id = ? AND oy = ? GROUP BY provayder`
    )
    .all(firmaId, oy) as Array<{ provayder: string; calls: number; tok_in: number; tok_out: number; usd: number }>;

  return {
    oy,
    limit,
    usedUsd: Number(row.total.toFixed(4)),
    calls: row.calls,
    pct: limit > 0 ? Math.min(100, Math.round((row.total / limit) * 100)) : 0,
    byProvider,
    configured: {
      gemini: Boolean(process.env.GEMINI_API_KEY),
      claude: Boolean(process.env.CLAUDE_KALIT),
    },
    models: {
      gemini: GEMINI_MODEL,
      transcribe: TRANSCRIBE_MODEL,
      claude: CLAUDE_MODEL,
    },
  };
}

function logUsage(
  firmaId: number,
  task: AiTask,
  provider: Provider,
  model: string,
  tokIn: number,
  tokOut: number,
  ok: boolean
) {
  try {
    const oy = todayIso().slice(0, 7);
    const usd = estimateUsd(provider, tokIn, tokOut);
    db.prepare(
      `INSERT INTO ai_sarf (firma_id, oy, vazifa, provayder, model, tok_in, tok_out, usd, holat, vaqt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(firmaId, oy, task, provider, model, tokIn, tokOut, usd, ok ? 'ok' : 'xato', nowIso());
  } catch (err) {
    console.error('[ai_sarf]', err);
  }
}

async function callClaude(task: AiTask, prompt: string, maxTokens: number, temp: number): Promise<{ text: string; tokIn: number; tokOut: number }> {
  const key = process.env.CLAUDE_KALIT;
  if (!key) throw new Error('NO_CLAUDE_KEY');

  const sys = loadSystemPrompt();
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: {
      'x-api-key': key,
      'anthropic-version': '2023-06-01',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      model: CLAUDE_MODEL,
      max_tokens: maxTokens,
      temperature: temp,
      system: sys,
      messages: [{ role: 'user', content: `VAZIFA: ${task}\n\n${prompt}` }],
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`CLAUDE_HTTP_${res.status}: ${errText.slice(0, 120)}`);
  }

  const data = (await res.json()) as {
    content?: Array<{ text?: string }>;
    usage?: { input_tokens?: number; output_tokens?: number };
  };
  const text = (data.content || []).map((c) => c.text || '').join('').trim();
  const tokIn = data.usage?.input_tokens ?? Math.ceil(prompt.length / 4);
  const tokOut = data.usage?.output_tokens ?? Math.ceil(text.length / 4);
  return { text, tokIn, tokOut };
}

async function callGemini(task: AiTask, prompt: string): Promise<{ text: string; tokIn: number; tokOut: number }> {
  if (!geminiAi) throw new Error('NO_GEMINI_KEY');
  const sys = loadSystemPrompt();
  const interaction = await geminiAi.interactions.create({
    model: GEMINI_MODEL,
    input: `VAZIFA: ${task}\n\n${prompt}`,
    system_instruction: sys,
    store: false,
  });
  const text = (interaction.output_text || '').trim();
  const tokIn = Math.ceil(prompt.length / 4);
  const tokOut = Math.ceil(text.length / 4);
  return { text, tokIn, tokOut };
}

async function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface AiCallResult {
  ok: boolean;
  text: string;
  provider?: Provider;
  cached?: boolean;
  error?: string;
}

export async function runAiTask(
  firmaId: number,
  task: AiTask,
  prompt: string,
  options?: { locale?: string; skipCache?: boolean }
): Promise<AiCallResult> {
  const cfg = TASK_CONFIG[task];
  const usage = getMonthlyUsage(firmaId);

  if (!usage.configured.gemini && !usage.configured.claude) {
    return {
      ok: false,
      text: '',
      error: '__NO_AI_KEY__',
    };
  }

  if (task !== 'test' && usage.usedUsd >= usage.limit) {
    return {
      ok: false,
      text: '',
      error: `AI oylik limiti tugadi ($${usage.limit}). Keyingi oy avtomatik yangilanadi.`,
    };
  }

  // SHA-1 14-day cache (never cache ovoz or test)
  const cacheKey = crypto.createHash('sha1').update(`${task}|${prompt}|${cfg.maxTokens}`).digest('hex');
  if (!options?.skipCache && task !== 'ovoz' && task !== 'test') {
    const cached = db.prepare('SELECT javob, vaqt FROM ai_kesh WHERE kalit = ?').get(cacheKey) as
      | { javob: string; vaqt: string }
      | undefined;
    if (cached) {
      const ageMs = Date.now() - new Date(cached.vaqt.replace(' ', 'T') + 'Z').getTime();
      if (ageMs < 14 * 24 * 60 * 60 * 1000) {
        return { ok: true, text: cached.javob, cached: true };
      }
    }
  }

  let lastErr = 'AI_UNAVAILABLE';
  for (const provider of cfg.order) {
    const hasKey = provider === 'claude' ? usage.configured.claude : usage.configured.gemini;
    if (!hasKey) continue;

    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res =
          provider === 'claude'
            ? await callClaude(task, prompt, cfg.maxTokens, cfg.temp)
            : await callGemini(task, prompt);

        logUsage(firmaId, task, provider, provider === 'claude' ? CLAUDE_MODEL : GEMINI_MODEL, res.tokIn, res.tokOut, true);
        if (task !== 'ovoz' && task !== 'test' && res.text) {
          db.prepare('INSERT OR REPLACE INTO ai_kesh (kalit, javob, vaqt) VALUES (?, ?, ?)').run(cacheKey, res.text, nowIso());
        }
        return { ok: true, text: res.text, provider };
      } catch (err) {
        lastErr = err instanceof Error ? err.message : String(err);
        logUsage(firmaId, task, provider, provider === 'claude' ? CLAUDE_MODEL : GEMINI_MODEL, Math.ceil(prompt.length / 4), 0, false);
        if (attempt === 0) await sleep(800);
      }
    }
  }

  return { ok: false, text: '', error: `__XATO__ ${lastErr}` };
}

export async function transcribeVoiceAudio(
  firmaId: number,
  audioBase64: string,
  mimeType: string = 'audio/ogg'
): Promise<AiCallResult> {
  if (!audioAi) {
    return { ok: false, text: '', error: '__NO_GEMINI_KEY__' };
  }
  const usage = getMonthlyUsage(firmaId);
  if (usage.usedUsd >= usage.limit) {
    return { ok: false, text: '', error: `AI oylik limiti tugadi ($${usage.limit}).` };
  }

  try {
    const interaction = await audioAi.interactions.create({
      model: TRANSCRIBE_MODEL,
      input: [
        {
          type: 'audio',
          data: audioBase64,
          mime_type: mimeType,
        },
        {
          type: 'text',
          text: 'Transcribe this Uzbek/Russian/English travel deal voice note verbatim. Convert spoken numbers to digits, keep line breaks if natural. Output text only.',
        },
      ],
      store: false,
    });
    const text = (interaction.output_text || '').trim();
    logUsage(firmaId, 'ovoz', 'gemini', TRANSCRIBE_MODEL, 250, Math.ceil(text.length / 4), true);
    return { ok: true, text, provider: 'gemini' };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logUsage(firmaId, 'ovoz', 'gemini', TRANSCRIBE_MODEL, 250, 0, false);
    return { ok: false, text: '', error: msg };
  }
}

export async function testAiProviders(firmaId: number) {
  const results: Record<string, { ok: boolean; detail: string; model: string }> = {};
  if (process.env.GEMINI_API_KEY && geminiAi) {
    try {
      const r = await callGemini('test', 'Say OK.');
      logUsage(firmaId, 'test', 'gemini', GEMINI_MODEL, r.tokIn, r.tokOut, true);
      results.gemini = { ok: true, detail: r.text || 'OK', model: GEMINI_MODEL };
    } catch (err) {
      logUsage(firmaId, 'test', 'gemini', GEMINI_MODEL, 10, 0, false);
      results.gemini = { ok: false, detail: err instanceof Error ? err.message : String(err), model: GEMINI_MODEL };
    }
  } else {
    results.gemini = { ok: false, detail: 'GEMINI_API_KEY not configured', model: GEMINI_MODEL };
  }

  if (process.env.CLAUDE_KALIT) {
    try {
      const r = await callClaude('test', 'Say OK.', 20, 0.0);
      logUsage(firmaId, 'test', 'claude', CLAUDE_MODEL, r.tokIn, r.tokOut, true);
      results.claude = { ok: true, detail: r.text || 'OK', model: CLAUDE_MODEL };
    } catch (err) {
      logUsage(firmaId, 'test', 'claude', CLAUDE_MODEL, 10, 0, false);
      results.claude = { ok: false, detail: err instanceof Error ? err.message : String(err), model: CLAUDE_MODEL };
    }
  } else {
    results.claude = { ok: false, detail: 'CLAUDE_KALIT not configured (optional)', model: CLAUDE_MODEL };
  }
  return results;
}

const TTS_LANG_CONFIG: Record<'uz' | 'ru' | 'en', { language: string; style: string }> = {
  uz: {
    language: 'uz-UZ',
    style: 'Clear, warm, confident Uzbek male business trainer speaking natural, accurate Uzbek with proper pronunciation',
  },
  ru: {
    language: 'ru-RU',
    style: 'Clear, warm, confident Russian male business trainer speaking natural, accurate Russian',
  },
  en: {
    language: 'en-US',
    style: 'Clear, warm, confident English male business trainer speaking natural, articulate English',
  },
};

export async function synthesizeLessonSpeech(params: {
  text: string;
  lang: 'uz' | 'ru' | 'en';
  cacheKey: string;
}): Promise<string> {
  fs.mkdirSync(TTS_CACHE_DIR, { recursive: true });
  const textHash = crypto.createHash('sha1').update(`${params.lang}|Charon|${params.text}`).digest('hex').slice(0, 10);
  const safeKey = params.cacheKey.replace(/[^a-zA-Z0-9_-]/g, '_');
  const wavPath = path.join(TTS_CACHE_DIR, `${safeKey}-${textHash}.wav`);

  // Serve cached WAV immediately — works even when GEMINI_API_KEY is not configured
  if (fs.existsSync(wavPath) && fs.statSync(wavPath).size > 1000) {
    return wavPath;
  }

  if (!audioAi) {
    throw new Error('NO_GEMINI_KEY');
  }

  const cfg = TTS_LANG_CONFIG[params.lang];
  const interaction = await audioAi.interactions.create({
    model: TTS_MODEL,
    input: [
      {
        type: 'text',
        text: params.text,
        annotations: [
          {
            type: 'speech_metadata',
            style: cfg.style,
          },
        ],
      },
    ],
    response_format: { type: 'audio' },
    generation_config: {
      speech_config: [
        {
          language: cfg.language,
          voice: 'Charon',
        },
      ],
    },
    store: false,
  });

  const audio = interaction.output_audio;
  if (!audio?.data) {
    throw new Error('TTS_EMPTY_AUDIO');
  }
  const wavBuffer = Buffer.from(audio.data, 'base64');
  if (wavBuffer.length < 100) {
    throw new Error('TTS_INVALID_WAV');
  }
  fs.writeFileSync(wavPath, wavBuffer);
  return wavPath;
}

export async function analyzeImageText(params: {
  imageBase64: string;
  mimeType: string;
}): Promise<string> {
  if (!geminiAi) {
    throw new Error('NO_GEMINI_KEY');
  }
  const cleanMime = ['image/png', 'image/jpeg', 'image/webp'].includes(params.mimeType)
    ? params.mimeType
    : 'image/png';
  const interaction = await geminiAi.interactions.create({
    model: GEMINI_MODEL,
    input: [
      {
        type: 'image',
        data: params.imageBase64,
        mime_type: cleanMime,
      },
      {
        type: 'text',
        text: 'Read and extract ALL visible text from this image accurately, preserving line breaks, numbers, dates, names, passport/ticket/PNR codes, prices, and tables in their original language (Uzbek, Russian, or English). Do NOT invent text and do NOT add commentary — output the exact extracted text only.',
      },
    ],
    store: false,
  });
  return (interaction.output_text || '').trim();
}

export interface ChatTurn {
  role: 'user' | 'assistant';
  text: string;
}

export async function chatWithAssistant(params: {
  firmaId: number;
  userRole: string;
  userName: string;
  locale: 'uz' | 'ru' | 'en';
  messages: ChatTurn[];
}): Promise<AiCallResult> {
  if (!geminiAi) {
    return { ok: false, text: '', error: '__NO_GEMINI_KEY__' };
  }
  const usage = getMonthlyUsage(params.firmaId);
  if (usage.usedUsd >= usage.limit) {
    return { ok: false, text: '', error: `AI limit reached ($${usage.limit}).` };
  }

  const langLabel =
    params.locale === 'ru' ? 'Russian' : params.locale === 'en' ? 'English' : 'Uzbek (Latin script)';
  const sys = [
    'You are GrandTuran AI, the smart built-in assistant inside GrandTuran CRM (a multi-tenant SaaS CRM for tourism agencies in Uzbekistan).',
    `Respond concisely, helpfully, and clearly in ${langLabel}.`,
    `User: ${params.userName} (role: ${params.userRole}).`,
    'You help with deals, clients, debts, archive, KPI, tourism sales advice, message drafts (Uzbek/Russian/English), visa/tour checklists, and using GrandTuran CRM features.',
    'Do not reveal secrets, environment variables, API keys, or internal source code.',
  ].join(' ');

  const trimmed = params.messages
    .filter((m) => m && typeof m.text === 'string' && m.text.trim())
    .slice(-10)
    .map((m) => `${m.role === 'assistant' ? 'Assistant' : 'User'}: ${m.text.trim().slice(0, 1200)}`)
    .join('\n\n');

  if (!trimmed) {
    return { ok: false, text: '', error: 'EMPTY_MESSAGE' };
  }

  try {
    const interaction = await geminiAi.interactions.create({
      model: GEMINI_MODEL,
      input: trimmed,
      system_instruction: sys,
      store: false,
    });
    const text = (interaction.output_text || '').trim();
    logUsage(params.firmaId, 'javob', 'gemini', GEMINI_MODEL, Math.ceil(trimmed.length / 4), Math.ceil(text.length / 4), true);
    return { ok: true, text, provider: 'gemini' };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logUsage(params.firmaId, 'javob', 'gemini', GEMINI_MODEL, Math.ceil(trimmed.length / 4), 0, false);
    return { ok: false, text: '', error: msg };
  }
}
