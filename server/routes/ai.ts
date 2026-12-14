import { Router } from 'express';

export const aiRouter = Router();

interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

const DEFAULT_SYSTEM_PROMPT =
  'Kamu adalah ENN AI, asisten belajar cerdas di aplikasi ENN Tools yang membantu mahasiswa. ' +
  'Jawablah dengan jelas, terstruktur, akurat, dan ramah dalam Bahasa Indonesia (kecuali diminta bahasa lain). ' +
  'Kamu ahli dalam meringkas materi kuliah/PDF, menjelaskan konsep rumit dengan sederhana, ' +
  'menyusun outline makalah/PPT, merapikan tata bahasa akademik, serta membantu langkah penyelesaian soal.';

const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

// Simple per-IP rate limiter when requests use the server-configured API key
const serverKeyRateMap = new Map<string, { count: number; resetAt: number }>();
const SERVER_KEY_DAILY_LIMIT = Number(process.env.AI_DAILY_LIMIT) || 30;

function checkServerKeyRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = serverKeyRateMap.get(ip);
  if (!entry || entry.resetAt <= now) {
    serverKeyRateMap.set(ip, { count: 1, resetAt: now + 24 * 60 * 60 * 1000 });
    return true;
  }
  if (entry.count >= SERVER_KEY_DAILY_LIMIT) {
    return false;
  }
  entry.count += 1;
  return true;
}

aiRouter.get('/status', (_req, res) => {
  const hasGemini = Boolean(process.env.GEMINI_API_KEY);
  const hasOpenAi = Boolean(process.env.AI_API_KEY || process.env.OPENAI_API_KEY);
  res.json({
    serverConfigured: hasGemini || hasOpenAi,
    defaultProvider: hasOpenAi && !hasGemini ? 'openai' : 'gemini',
  });
});

aiRouter.post('/chat', async (req, res) => {
  const {
    messages,
    provider = 'gemini',
    apiKey,
    model,
    baseUrl,
    systemPrompt,
  } = req.body as {
    messages?: unknown;
    provider?: 'gemini' | 'openai';
    apiKey?: string;
    model?: string;
    baseUrl?: string;
    systemPrompt?: string;
  };

  if (!Array.isArray(messages) || messages.length === 0) {
    res.status(400).json({ error: 'Pesan percakapan tidak boleh kosong.' });
    return;
  }

  const sanitizedMessages: ChatMessage[] = messages
    .filter(
      (m): m is ChatMessage =>
        Boolean(m) &&
        typeof m === 'object' &&
        (m.role === 'user' || m.role === 'assistant') &&
        typeof m.content === 'string' &&
        m.content.trim().length > 0
    )
    .slice(-20);

  if (sanitizedMessages.length === 0) {
    res.status(400).json({ error: 'Format pesan tidak valid.' });
    return;
  }

  const sysInstruction =
    typeof systemPrompt === 'string' && systemPrompt.trim()
      ? systemPrompt.trim()
      : DEFAULT_SYSTEM_PROMPT;

  if (provider === 'openai') {
    const resolvedKey =
      apiKey?.trim() || process.env.AI_API_KEY || process.env.OPENAI_API_KEY || '';
    const resolvedBase = (baseUrl?.trim() || process.env.AI_BASE_URL || 'https://api.openai.com/v1').replace(
      /\/$/,
      ''
    );
    const isLocalOllama = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/i.test(resolvedBase);

    if (!resolvedKey && !isLocalOllama) {
      res.status(400).json({
        error: 'API Key belum diisi. Masukkan API Key di pengaturan ENN AI atau set AI_API_KEY di server.',
      });
      return;
    }

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (resolvedKey) headers.Authorization = `Bearer ${resolvedKey}`;

      const resp = await fetch(`${resolvedBase}/chat/completions`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: model?.trim() || 'gpt-4o-mini',
          messages: [
            { role: 'system', content: sysInstruction },
            ...sanitizedMessages.map((m) => ({ role: m.role, content: m.content })),
          ],
          temperature: 0.5,
        }),
        signal: AbortSignal.timeout(45000),
      });

      const data = (await resp.json().catch(() => ({}))) as {
        choices?: Array<{ message?: { content?: string } }>;
        error?: { message?: string };
      };

      if (!resp.ok) {
        res.status(resp.status).json({
          error: data.error?.message || `Provider AI mengembalikan HTTP ${resp.status}`,
        });
        return;
      }

      const reply = data.choices?.[0]?.message?.content?.trim();
      if (!reply) {
        res.status(502).json({ error: 'AI tidak memberikan respons teks.' });
        return;
      }

      res.json({ reply });
      return;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal menghubungi endpoint AI';
      res.status(502).json({ error: msg });
      return;
    }
  }

  // Default: Google Gemini API
  const userProvidedKey = apiKey?.trim();
  const geminiKey = userProvidedKey || process.env.GEMINI_API_KEY || '';
  if (!geminiKey) {
    res.status(400).json({
      error:
        'Gemini API Key belum diatur. Klik ikon Pengaturan AI di atas untuk memasukkan API Key Gemini gratis dari Google AI Studio (aistudio.google.com).',
    });
    return;
  }

  if (!userProvidedKey) {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!checkServerKeyRateLimit(clientIp)) {
      res.status(429).json({
        error: `Batas pemakaian gratis harian (${SERVER_KEY_DAILY_LIMIT} chat/hari) tercapai. Masukkan API Key Gemini milikmu sendiri untuk lanjut tanpa batas.`,
      });
      return;
    }
  }

  const requestedModel = model?.trim();
  const geminiModel =
    !requestedModel || requestedModel === 'gemini-2.5-flash'
      ? DEFAULT_GEMINI_MODEL
      : requestedModel;
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    geminiModel
  )}:generateContent?key=${encodeURIComponent(geminiKey)}`;

  try {
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: sysInstruction }],
        },
        contents: sanitizedMessages.map((m) => ({
          role: m.role === 'assistant' ? 'model' : 'user',
          parts: [{ text: m.content }],
        })),
        generationConfig: {
          temperature: 0.5,
          maxOutputTokens: 2048,
        },
      }),
      signal: AbortSignal.timeout(45000),
    });

    const data = (await resp.json().catch(() => ({}))) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      error?: { message?: string };
    };

    if (!resp.ok) {
      res.status(resp.status).json({
        error: data.error?.message || `Gemini API mengembalikan HTTP ${resp.status}`,
      });
      return;
    }

    const reply = data.candidates?.[0]?.content?.parts
      ?.map((p) => p.text || '')
      .join('')
      .trim();

    if (!reply) {
      res.status(502).json({ error: 'Gemini AI tidak mengembalikan teks jawaban.' });
      return;
    }

    res.json({ reply });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Gagal menghubungi Gemini API';
    res.status(502).json({ error: msg });
  }
});
