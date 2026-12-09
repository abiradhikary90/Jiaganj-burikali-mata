import { useEffect, useMemo, useRef, useState } from 'react';
import { Bot, ChevronDown, ImagePlus, MessageCircle, Send, X, XCircle, Phone, Mail } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useSiteData } from '@/hooks/useSiteData';

type Faq = { question: string; answer: string };
type Message = { from: 'helper' | 'visitor'; text: string; image?: string; fallback?: boolean };
type ChatSettings = {
  enabled: boolean;
  bot_name: string;
  welcome_message: string;
  accent_color: string;
  allow_images: boolean;
  contact_email: string;
  contact_phone: string;
};

const QUICK_SUGGESTIONS = [
  'Temple hours',
  'How to reach the temple',
  'Kali Puja 2026 date',
  'Contact the committee',
  'মন্দির কোথায় অবস্থিত?',
];

async function shrinkImage(file: File, max = 1024, quality = 0.8): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('not an image');
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('read failed'));
    reader.readAsDataURL(file);
  });
  const img = document.createElement('img');
  await new Promise<void>((resolve, reject) => {
    img.onload = () => resolve();
    img.onerror = () => reject(new Error('decode failed'));
    img.src = dataUrl;
  });
  const scale = Math.min(1, max / Math.max(img.width, img.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.width * scale));
  canvas.height = Math.max(1, Math.round(img.height * scale));
  canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', quality);
}

function sessionId(): string {
  let id = sessionStorage.getItem('bkchat_session');
  if (!id) {
    id = `s-${Math.random().toString(36).slice(2)}-${Date.now()}`;
    sessionStorage.setItem('bkchat_session', id);
  }
  return id;
}

export function HelperWidget() {
  const { config } = useSiteData();
  const [settings, setSettings] = useState<ChatSettings | null>(null);
  const [open, setOpen] = useState(false);
  const [faqs, setFaqs] = useState<Faq[]>([]);
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [pendingImage, setPendingImage] = useState<{ file: File; preview: string } | null>(null);
  const [typing, setTyping] = useState(false);
  const [sendError, setSendError] = useState('');
  const [suggestionsOpen, setSuggestionsOpen] = useState(true);
  const bottomRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    supabase
      .from('chatbot_settings')
      .select('enabled, bot_name, welcome_message, accent_color, allow_images, contact_email, contact_phone')
      .eq('id', 1)
      .maybeSingle()
      .then(({ data }) => {
        if (data) setSettings(data as unknown as ChatSettings);
      });
    supabase
      .from('faq_entries')
      .select('question, answer')
      .eq('active', true)
      .order('created_at')
      .then(({ data }) => {
        if (data?.length) setFaqs(data as Faq[]);
      });
  }, []);

  const welcome = useMemo<Message>(() => ({
    from: 'helper',
    text: settings?.welcome_message?.trim()
      ? settings.welcome_message
      : 'Namaste! I am HELPER — I can answer your questions about Shri Shri Buri Kali Mata temple: hours, location, puja dates, contact, gallery, and more. How can I assist you?',
  }), [settings?.welcome_message]);

  useEffect(() => {
    if (open) bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, typing, open]);

  const accent = settings?.accent_color || '#ea580c';

  const pickImage = (file: File | undefined) => {
    if (!file) return;
    void (async () => {
      try {
        const preview = await shrinkImage(file);
        setPendingImage({ file, preview });
        setSendError('');
      } catch {
        setSendError('That file could not be read as an image.');
      }
    })();
  };

  const ask = async (text: string) => {
    const trimmed = text.trim();
    if ((!trimmed && !pendingImage) || typing) return;
    let imagePreview: string | undefined;
    let imageDataUrl: string | null = null;
    if (pendingImage) {
      imagePreview = pendingImage.preview;
      imageDataUrl = pendingImage.preview;
    }
    const outgoing = trimmed || (pendingImage ? 'What is in this image?' : '');
    setMessages((prev) => [...prev, { from: 'visitor', text: outgoing, image: imagePreview }]);
    setInput('');
    setPendingImage(null);
    setSuggestionsOpen(false);
    setTyping(true);
    setSendError('');

    const history = messages.slice(-8).map((m) => ({ role: m.from, content: m.text }));

    try {
      const apiUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/chat-ai`;
      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
        },
        body: JSON.stringify({
          action: 'ask',
          question: outgoing,
          image: imageDataUrl,
          history,
          sessionId: sessionId(),
        }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok || !body?.reply) {
        throw new Error(body?.error || 'The assistant is unavailable right now.');
      }
      setMessages((prev) => [...prev, { from: 'helper', text: String(body.reply), fallback: !!body.fallback }]);
    } catch {
      setSendError('Could not reach the assistant. Please try again in a moment.');
    } finally {
      setTyping(false);
    }
  };

  if (settings && !settings.enabled) return null;

  return (
    <>
      <button
        aria-label="Open support chat"
        onClick={() => setOpen((o) => !o)}
        className="fixed bottom-5 right-5 z-50 flex h-14 w-14 items-center justify-center rounded-full text-white shadow-xl transition hover:scale-105 active:scale-95"
        style={{ backgroundColor: accent }}
      >
        {open ? <X size={22} /> : <Bot size={25} />}
        {!open && (
          <span className="absolute -right-0.5 -top-0.5 h-3.5 w-3.5 rounded-full border-2 border-white bg-emerald-400" />
        )}
      </button>

      {open && (
        <section className="fixed bottom-24 right-5 z-50 flex w-[min(380px,calc(100vw-24px))] flex-col overflow-hidden rounded-3xl border border-orange-100 bg-white shadow-2xl shadow-orange-900/15">
          <header className="flex items-center justify-between px-4 py-3 text-white" style={{ backgroundColor: accent }}>
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-white/20 p-2">
                <MessageCircle size={17} />
              </div>
              <div>
                <b className="block text-sm">{settings?.bot_name || 'HELPER'}</b>
                <span className="text-xs text-white/80">Temple knowledge bot · Online 24/7</span>
              </div>
            </div>
            <button onClick={() => setOpen(false)} aria-label="Close chat" className="rounded-lg p-1 hover:bg-white/10">
              <X size={17} />
            </button>
          </header>

          <div className="flex max-h-80 flex-col gap-2.5 overflow-y-auto px-4 py-3">
            {[welcome, ...messages].map((msg, i) => (
              <div
                key={i}
                className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                  msg.from === 'helper' ? 'self-start bg-orange-50 text-stone-700' : 'self-end bg-stone-900 text-white'
                }`}
              >
                {msg.image && (
                  <img src={msg.image} alt="Uploaded by visitor" className="mb-2 max-h-40 w-full rounded-xl object-cover" />
                )}
                {msg.text}
                {msg.from === 'helper' && msg.fallback && (settings?.contact_email || settings?.contact_phone || config.email) && (
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {(settings?.contact_email || config.email) && (
                      <a
                        href={`mailto:${settings?.contact_email || config.email}`}
                        className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold text-white"
                        style={{ backgroundColor: accent }}
                      >
                        <Mail size={13} /> Contact administration
                      </a>
                    )}
                    {settings?.contact_phone && (
                      <a
                        href={`tel:${settings.contact_phone}`}
                        className="inline-flex items-center gap-1.5 rounded-full bg-stone-200 px-3 py-1.5 text-xs font-bold text-stone-700"
                      >
                        <Phone size={13} /> Call
                      </a>
                    )}
                  </div>
                )}
              </div>
            ))}
            {typing && (
              <div className="flex gap-1 self-start px-3 py-2">
                <span className="h-2 w-2 animate-bounce rounded-full bg-orange-400 [animation-delay:0ms]" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-orange-400 [animation-delay:150ms]" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-orange-400 [animation-delay:300ms]" />
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {sendError && (
            <p className="mx-4 mb-2 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{sendError}</p>
          )}

          <div className="border-t border-stone-100">
            <button
              onClick={() => setSuggestionsOpen((o) => !o)}
              className="flex w-full items-center justify-between px-4 py-2 text-xs font-semibold text-stone-400 hover:text-stone-600"
            >
              <span>Quick questions</span>
              <ChevronDown size={14} className={`transition-transform ${suggestionsOpen ? 'rotate-180' : ''}`} />
            </button>
            {suggestionsOpen && (
              <div className="flex flex-wrap gap-1.5 px-4 pb-3">
                {QUICK_SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    onClick={() => void ask(s)}
                    className="rounded-full border border-orange-200 bg-orange-50 px-3 py-1.5 text-xs font-semibold text-orange-700 hover:bg-orange-100"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>

          {pendingImage && (
            <div className="mx-3 mb-1 flex items-center gap-2 rounded-xl bg-stone-50 p-2">
              <img src={pendingImage.preview} alt="Pending upload" className="h-12 w-12 rounded-lg object-cover" />
              <span className="min-w-0 flex-1 truncate text-xs text-stone-500">Image ready to send</span>
              <button
                type="button"
                onClick={() => setPendingImage(null)}
                className="rounded-lg p-1.5 text-red-500 hover:bg-red-50"
                aria-label="Remove image"
              >
                <XCircle size={18} />
              </button>
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void ask(input);
            }}
            className="flex items-center gap-2 border-t border-stone-100 p-3"
          >
            {settings?.allow_images !== false && (
              <>
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="rounded-xl border border-stone-200 p-2.5 text-stone-500 hover:bg-stone-50"
                  aria-label="Upload image"
                  title="Upload an image"
                >
                  <ImagePlus size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => cameraRef.current?.click()}
                  className="hidden rounded-xl border border-stone-200 p-2.5 text-stone-500 hover:bg-stone-50"
                  aria-label="Take a photo"
                  title="Take a photo"
                >
                  <ImagePlus size={16} />
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => { pickImage(e.target.files?.[0]); e.target.value = ''; }}
                />
                <input
                  ref={cameraRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => { pickImage(e.target.files?.[0]); e.target.value = ''; }}
                />
              </>
            )}
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask anything about the temple…"
              className="min-w-0 flex-1 rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-orange-500"
            />
            <button
              type="submit"
              disabled={typing}
              className="rounded-xl p-2.5 text-white disabled:opacity-60"
              style={{ backgroundColor: accent }}
              aria-label="Send"
            >
              <Send size={16} />
            </button>
          </form>
        </section>
      )}
    </>
  );
}
