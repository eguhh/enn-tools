import { useEffect, useState } from 'react';
import {
  Bot,
  FileUp,
  Loader2,
  Paperclip,
  Send,
  Settings2,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { extractPdfPages } from '../utils/pdfTextExtractor';

interface ChatItem {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

type AiProvider = 'gemini' | 'openai';

const AI_CONFIG_KEY = 'enn_tools_ai_config_v1';

interface AiConfig {
  provider: AiProvider;
  apiKey: string;
  model: string;
  baseUrl: string;
}

const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

function loadAiConfig(): AiConfig {
  try {
    const raw = localStorage.getItem(AI_CONFIG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AiConfig;
      if (parsed.provider === 'gemini' && parsed.model === 'gemini-2.5-flash') {
        parsed.model = DEFAULT_GEMINI_MODEL;
        localStorage.setItem(AI_CONFIG_KEY, JSON.stringify(parsed));
      }
      return parsed;
    }
  } catch {
    // ignore invalid json
  }
  return {
    provider: 'gemini',
    apiKey: '',
    model: DEFAULT_GEMINI_MODEL,
    baseUrl: 'https://api.openai.com/v1',
  };
}

const STUDENT_PROMPTS = [
  {
    label: 'Ringkas Materi',
    prompt: 'Tolong ringkas materi berikut menjadi poin-poin inti yang mudah dipelajari untuk ujian:',
  },
  {
    label: 'Jelaskan Sederhana',
    prompt: 'Jelaskan konsep berikut dengan bahasa yang sangat sederhana beserta contoh nyata:',
  },
  {
    label: 'Outline PPT / Makalah',
    prompt: 'Buatkan struktur outline presentasi / makalah akademik yang rapi untuk topik:',
  },
  {
    label: 'Rapikan Bahasa Skripsi',
    prompt: 'Perbaiki tata bahasa paragraf berikut agar lebih baku, ilmiah, dan enak dibaca (EYD):',
  },
  {
    label: 'Buat Latihan Soal',
    prompt: 'Buatkan 5 soal latihan pilihan ganda beserta kunci jawaban dan pembahasannya dari materi ini:',
  },
];

export function AiAssistantTab() {
  const [config, setConfig] = useState<AiConfig>(() => loadAiConfig());
  const [serverConfigured, setServerConfigured] = useState<boolean>(false);
  const [showSettings, setShowSettings] = useState<boolean>(false);

  const [messages, setMessages] = useState<ChatItem[]>([]);
  const [input, setInput] = useState('');
  const [attachedPdf, setAttachedPdf] = useState<{ name: string; text: string; pages: number } | null>(
    null
  );
  const [readingPdf, setReadingPdf] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/ai/status')
      .then((r) => r.json())
      .then((d: { serverConfigured?: boolean }) => {
        const ok = Boolean(d.serverConfigured);
        setServerConfigured(ok);
        if (!ok && !loadAiConfig().apiKey) {
          setShowSettings(true);
        }
      })
      .catch(() => undefined);
  }, []);

  function updateConfig(patch: Partial<AiConfig>) {
    setConfig((prev) => {
      const next = { ...prev, ...patch };
      localStorage.setItem(AI_CONFIG_KEY, JSON.stringify(next));
      return next;
    });
  }

  async function handleAttachPdf(file: File) {
    setError(null);
    setReadingPdf(true);
    try {
      const { fullText, totalPages } = await extractPdfPages(file, 15);
      if (!fullText.trim()) {
        throw new Error('PDF tidak berisi teks yang bisa dibaca AI (kemungkinan hasil scan gambar).');
      }
      setAttachedPdf({
        name: file.name,
        pages: totalPages,
        text: fullText.slice(0, 18000),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal membaca isi PDF');
    } finally {
      setReadingPdf(false);
    }
  }

  async function handleSend(e?: React.FormEvent) {
    if (e) e.preventDefault();
    const userText = input.trim();
    if (!userText && !attachedPdf) return;

    const fullUserContent = attachedPdf
      ? `${userText || 'Tolong ringkas dan jelaskan isi dokumen ini.'}\n\n[Lampiran PDF: ${attachedPdf.name} (${attachedPdf.pages} halaman)]\n${attachedPdf.text}`
      : userText;

    const displayContent = attachedPdf
      ? `${userText || 'Ringkas dan jelaskan PDF'}\n\nLampiran: ${attachedPdf.name}`
      : userText;

    const nextHistory: ChatItem[] = [
      ...messages,
      { id: crypto.randomUUID(), role: 'user', content: displayContent },
    ];
    setMessages(nextHistory);
    setInput('');
    setAttachedPdf(null);
    setError(null);
    setSending(true);

    try {
      const apiMessages = [
        ...messages.map((m) => ({ role: m.role, content: m.content })),
        { role: 'user' as const, content: fullUserContent },
      ];

      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: apiMessages,
          provider: config.provider,
          apiKey: config.apiKey,
          model: config.model,
          baseUrl: config.baseUrl,
        }),
      });

      const data = (await res.json()) as { reply?: string; error?: string };
      if (!res.ok || !data.reply) {
        throw new Error(data.error || `Gagal menghubungi AI (${res.status})`);
      }

      setMessages((prev) => [
        ...prev,
        { id: crypto.randomUUID(), role: 'assistant', content: data.reply! },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim pesan ke ENN AI');
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="ai-shell">
      <div className="card" style={{ marginBottom: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="brand-logo" style={{ width: 36, height: 36 }}>
              <Bot size={19} />
            </div>
            <div>
              <h2 style={{ fontSize: '1.05rem', fontWeight: 700 }}>ENN AI Assistant</h2>
              <p style={{ fontSize: '0.77rem', color: 'var(--text-muted)' }}>
                Asisten belajar, ringkas PDF kuliah, &amp; bantu tugas mahasiswa
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 6 }}>
            {messages.length > 0 && (
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setMessages([])}
                title="Hapus percakapan"
              >
                <Trash2 size={14} />
              </button>
            )}
            <button
              type="button"
              className="btn-secondary"
              onClick={() => setShowSettings((s) => !s)}
              style={showSettings ? { borderColor: 'var(--accent)', color: 'var(--accent)' } : undefined}
            >
              <Settings2 size={14} />
              <span>API Key</span>
            </button>
          </div>
        </div>

        {showSettings && (
          <div className="tool-result-box" style={{ marginTop: 12 }}>
            <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: 10 }}>
              {serverConfigured
                ? 'Server sudah memiliki API Key default, namun kamu tetap bisa mengisi API Key sendiri di bawah ini.'
                : 'Masukkan API Key Gemini gratis dari aistudio.google.com atau provider OpenAI-compatible (Groq / OpenRouter / Ollama). Key disimpan lokal di browsermu.'}
            </div>
            <div className="tool-controls-grid">
              <div>
                <label className="field-label">Provider AI</label>
                <select
                  className="field-select"
                  value={config.provider}
                  onChange={(e) => {
                    const p = e.target.value as AiProvider;
                    updateConfig({
                      provider: p,
                      model: p === 'gemini' ? DEFAULT_GEMINI_MODEL : 'gpt-4o-mini',
                    });
                  }}
                >
                  <option value="gemini">Google Gemini (Direkomendasikan)</option>
                  <option value="openai">OpenAI / Groq / OpenRouter / Ollama</option>
                </select>
              </div>
              <div>
                <label className="field-label">Model</label>
                <input
                  className="field-select"
                  value={config.model}
                  onChange={(e) => updateConfig({ model: e.target.value })}
                  placeholder={config.provider === 'gemini' ? DEFAULT_GEMINI_MODEL : 'gpt-4o-mini'}
                />
              </div>
              <div>
                <label className="field-label">API Key</label>
                <input
                  type="password"
                  className="field-select"
                  value={config.apiKey}
                  onChange={(e) => updateConfig({ apiKey: e.target.value })}
                  placeholder={config.provider === 'gemini' ? 'AIza...' : 'sk-...'}
                />
              </div>
              {config.provider === 'openai' && (
                <div>
                  <label className="field-label">Base URL</label>
                  <input
                    className="field-select"
                    value={config.baseUrl}
                    onChange={(e) => updateConfig({ baseUrl: e.target.value })}
                    placeholder="https://api.openai.com/v1"
                  />
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <div className="card ai-chat-box">
        {messages.length === 0 ? (
          <div className="ai-empty">
            <div style={{ fontWeight: 700, fontSize: '0.96rem', marginBottom: 4 }}>
              Mau belajar atau kerjakan tugas apa hari ini?
            </div>
            <p style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: 14 }}>
              Pilih prompt cepat di bawah atau upload langsung PDF materi kuliah untuk diringkas.
            </p>
            <div className="preset-actions" style={{ justifyContent: 'center' }}>
              {STUDENT_PROMPTS.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  className="btn-secondary"
                  style={{ fontSize: '0.78rem' }}
                  onClick={() => setInput(`${item.prompt} `)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="ai-messages">
            {messages.map((msg) => (
              <div key={msg.id} className={`ai-msg ${msg.role}`}>
                <div className="ai-msg-avatar">
                  {msg.role === 'assistant' ? <Bot size={15} /> : <User size={15} />}
                </div>
                <div className="ai-msg-bubble">{msg.content}</div>
              </div>
            ))}
            {sending && (
              <div className="ai-msg assistant">
                <div className="ai-msg-avatar">
                  <Bot size={15} />
                </div>
                <div className="ai-msg-bubble" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Loader2 size={14} className="spin" />
                  <span>ENN AI sedang berpikir...</span>
                </div>
              </div>
            )}
          </div>
        )}

        {error && (
          <div className="error-banner" role="alert" style={{ marginTop: 10 }}>
            <span>{error}</span>
          </div>
        )}

        {attachedPdf && (
          <div className="ai-attachment-pill">
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              <Paperclip size={14} aria-hidden="true" />
              <span>
                {attachedPdf.name} ({attachedPdf.pages} hal.) siap dianalisis AI
              </span>
            </span>
            <button
              type="button"
              aria-label="Hapus lampiran PDF"
              onClick={() => setAttachedPdf(null)}
              style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer' }}
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        )}

        <form onSubmit={(e) => void handleSend(e)} className="ai-input-row">
          <label className="btn-secondary" style={{ cursor: 'pointer', flexShrink: 0 }} title="Lampirkan PDF materi">
            {readingPdf ? <Loader2 size={16} className="spin" /> : <FileUp size={16} />}
            <input
              type="file"
              accept="application/pdf"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleAttachPdf(f);
              }}
            />
          </label>
          <input
            type="text"
            className="url-input"
            style={{ background: 'var(--bg-input)', borderRadius: 12, border: '1px solid var(--border)' }}
            placeholder="Tanya materi, ringkas PDF, atau rapikan makalah..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
          />
          <button type="submit" className="btn-primary" disabled={sending || (!input.trim() && !attachedPdf)}>
            {sending ? <Loader2 size={16} className="spin" /> : <Send size={16} />}
          </button>
        </form>
      </div>
    </section>
  );
}
