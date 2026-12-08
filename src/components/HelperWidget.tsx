import { useEffect, useMemo, useRef, useState } from 'react';
import { Bot, ChevronDown, MessageCircle, Send, X } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { useSiteData } from '@/hooks/useSiteData';

type Faq = { question: string; answer: string };
type Message = { from: 'helper' | 'visitor'; text: string };

/* ── built-in knowledge base ───────────────────────────── */
const KNOWLEDGE: { keys: string[]; answer: (ctx: KnowledgeCtx) => string }[] = [
  {
    keys: ['hour', 'time', 'open', 'close', 'timing', 'when', 'সময়', 'খোলা', 'বন্ধ'],
    answer: (c) =>
      `The temple is open every day from ${c.open} to ${c.close}. Morning aarti is at 6:00 AM and evening aarti at 6:30 PM. Special timings apply on Amavasya and Kali Puja nights.`,
  },
  {
    keys: ['address', 'location', 'where', 'find', 'place', 'jiaganj', 'জিয়াগঞ্জ', 'ঠিকানা'],
    answer: (c) =>
      `The temple is in Jiaganj, Murshidabad, West Bengal — PIN 742123. Town centre is near 24.23° N, 88.27° E on the Bhagirathi river. ${c.address}`,
  },
  {
    keys: ['direction', 'how to reach', 'train', 'bus', 'road', 'get here', 'travel'],
    answer: () =>
      'Jiaganj has its own railway station. By road it is connected to Lalbagh, Berhampore, Lalgola and Bhagabangola. You can open Google Maps directions from the Visit section on this page.',
  },
  {
    keys: ['map', 'google map', 'navigate', 'gps'],
    answer: () =>
      'There is an interactive map in the Visit section of the homepage. Tap "Open in Google Maps" or "Get directions" to navigate with your phone.',
  },
  {
    keys: ['kali puja', 'kalipuja', 'puja date', 'festival', 'kali pojo', 'কালী পূজা', 'উৎসব'],
    answer: () =>
      'Kali Puja 2026 falls on Sunday, 8 November 2026. The main worship (Nishita Kaal) is performed at midnight — the same night as Diwali. A live countdown is shown on the homepage.',
  },
  {
    keys: ['amavasya', 'new moon', 'অমাবস্যা'],
    answer: (c) =>
      c.amavasyaDate
        ? `The next Amavasya puja is on ${c.amavasyaDate}${c.amavasyaTime ? ` starting at ${c.amavasyaTime}` : ''}. Come with flowers and offerings — our priests will conduct the puja. Everyone is welcome.`
        : 'Amavasya puja is held on every new-moon day. The upcoming date is shown on the homepage when available.',
  },
  {
    keys: ['aarti', 'আরতি', 'prayer', 'worship', 'পূজা'],
    answer: () =>
      'Morning aarti is at 6:00 AM and evening aarti at 6:30 PM every day. Special pujas are conducted on Amavasya and Kali Puja with additional timings — check the temple notice on the homepage.',
  },
  {
    keys: ['priest', 'purohit', 'পুরোহিত', 'main priest', 'assistant'],
    answer: (c) =>
      `Our main priest is ${c.priest}. The assistant priest is ${c.assistant}.`,
  },
  {
    keys: ['photo', 'gallery', 'picture', 'image', 'ছবি'],
    answer: () =>
      'The Gallery section on the homepage shows photos from the temple and our celebrations. Tap any photo to see it full size.',
  },
  {
    keys: ['video', 'youtube', 'watch', 'ভিডিও'],
    answer: () =>
      'The Videos section on the homepage has recordings of aarti, processions and celebrations. You can also find us on YouTube — the link is in the Connect section.',
  },
  {
    keys: ['facebook', 'instagram', 'social', 'follow', 'page'],
    answer: (c) =>
      `Follow us on social media! ${c.facebook ? `Facebook: ${c.facebook}  ` : ''}${c.instagram ? `Instagram: ${c.instagram}  ` : ''}${c.youtube ? `YouTube: ${c.youtube}` : ''}`.trim() ||
      'Our social media links are in the Connect section at the bottom of the homepage.',
  },
  {
    keys: ['whatsapp', 'telegram', 'group', 'message'],
    answer: (c) =>
      c.whatsapp || c.telegram
        ? `${c.whatsapp ? `WhatsApp: ${c.whatsapp}  ` : ''}${c.telegram ? `Telegram: ${c.telegram}` : ''}`.trim()
        : 'WhatsApp and Telegram links are not yet listed. Please email the committee or check the Connect section for updated contact details.',
  },
  {
    keys: ['email', 'contact', 'write', 'committee', 'booking', 'donation', 'যোগাযোগ', 'ইমেইল'],
    answer: (c) =>
      `You can email the temple committee at ${c.email}. Use the feedback form on the homepage or the "Write to the committee" section for puja bookings, donations, volunteering, and general questions.`,
  },
  {
    keys: ['phone', 'call', 'number', 'ফোন'],
    answer: (c) =>
      c.phone
        ? `You can call or WhatsApp the temple committee at ${c.phone}.`
        : 'A phone number is not currently listed. Please email the committee — the address is in the Connect section.',
  },
  {
    keys: ['feedback', 'suggestion', 'opinion', 'মতামত'],
    answer: () =>
      'There is a Feedback / মতামত form at the bottom of the homepage. Fill it in and the committee will receive your message.',
  },
  {
    keys: ['about', 'history', 'story', 'পরিচয়', 'ইতিহাস', 'buri kali', 'বুড়ি কালী'],
    answer: () =>
      'Shri Shri Buri Kali Mata is the beloved Mother of Jiaganj, worshipped by generations of devotees in Murshidabad. Families gather to offer flowers, light lamps and join the aarti. The whole town unites on Kali Puja night. Read the full story in the "About the Mother" section on the homepage.',
  },
  {
    keys: ['near', 'nearby', 'attraction', 'tourist', 'jain', 'baranagar', 'kiriteswari', 'baluchari'],
    answer: () =>
      'Nearby attractions include the Jain temples of Jiaganj, Baranagar terracotta temples, Kiriteswari Kali shrine, and Baluchari silk-weaving — all featured in the Visit section.',
  },
  {
    keys: ['notice', 'announcement', 'update', 'news', 'বিজ্ঞপ্তি'],
    answer: () =>
      'Temple notices and announcements appear in the orange bar at the very top of the homepage and in the Social Updates section.',
  },
  {
    keys: ['donation', 'donate', 'contribute', 'দান'],
    answer: (c) =>
      `The temple committee accepts donations. Email them at ${c.email} for details on how to contribute.`,
  },
  {
    keys: ['volunteer', 'help', 'join', 'seva', 'সেবা'],
    answer: (c) =>
      `You are welcome to volunteer for temple activities and pujas. Write to the committee at ${c.email} to express your interest.`,
  },
  {
    keys: ['mantra', 'মন্ত্র', 'beej', 'বীজ'],
    answer: () =>
      'The Kali Beej Mantra is: ওঁ ক্রীং কালিকায়ৈ নমঃ (Om Krim Kalikayai Namah). You can tap the diyas on the About section to light a virtual lamp for the Mother.',
  },
  {
    keys: ['diya', 'lamp', 'light', 'দিয়া', 'প্রদীপ'],
    answer: () =>
      'You can light a virtual diya (lamp) for Ma Buri Kali right on the homepage — tap the flames in the "About the Mother" section!',
  },
  {
    keys: ['admin', 'login', 'sign in', 'dashboard', 'manage'],
    answer: () =>
      'The admin area is for temple committee members and administrators only. Access is controlled by the committee. Please contact an administrator if you need access.',
  },
  {
    keys: ['register', 'account', 'sign up', 'নিবন্ধন'],
    answer: () =>
      'User accounts are for temple staff and administrators. For general devotee enquiries, use the Contact / Feedback form on the homepage.',
  },
];

/* ── context types ──────────────────────────────────────── */
interface KnowledgeCtx {
  open: string;
  close: string;
  address: string;
  email: string;
  phone: string;
  priest: string;
  assistant: string;
  amavasyaDate: string;
  amavasyaTime: string;
  facebook: string;
  instagram: string;
  youtube: string;
  whatsapp: string;
  telegram: string;
}

function buildCtx(config: ReturnType<typeof useSiteData>['config']): KnowledgeCtx {
  return {
    open: config.templeHours.open,
    close: config.templeHours.close,
    address: config.address,
    email: config.email,
    phone: config.phone,
    priest: config.priest,
    assistant: config.assistant,
    amavasyaDate: config.amavasya.date
      ? new Date(config.amavasya.date + 'T12:00:00+05:30').toLocaleDateString('en-IN', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
          year: 'numeric',
          timeZone: 'Asia/Kolkata',
        })
      : '',
    amavasyaTime: config.amavasya.time,
    facebook: config.social.facebook,
    instagram: config.social.instagram,
    youtube: config.social.youtube,
    whatsapp: config.social.whatsapp,
    telegram: config.social.telegram,
  };
}

function resolveAnswer(query: string, faqs: Faq[], ctx: KnowledgeCtx): string {
  const q = query.toLowerCase();

  // 1. FAQ entries from database (exact / substring match)
  const faqMatch = faqs.find((f) => q.includes(f.question.toLowerCase().slice(0, 15)));
  if (faqMatch) return faqMatch.answer;

  // 2. Knowledge base (keyword scoring)
  let bestScore = 0;
  let bestAnswer = '';
  for (const entry of KNOWLEDGE) {
    const score = entry.keys.reduce((s, k) => s + (q.includes(k.toLowerCase()) ? 1 : 0), 0);
    if (score > bestScore) {
      bestScore = score;
      bestAnswer = entry.answer(ctx);
    }
  }
  if (bestScore > 0) return bestAnswer;

  // 3. Fallback
  return `I can answer questions about the temple's hours, location, puja dates, priests, gallery, videos, social media, contact details, and more. Try asking "What are the temple hours?" or "How do I reach the temple?"`;
}

/* ── quick-suggestion topics ────────────────────────────── */
const QUICK_SUGGESTIONS = [
  'Temple hours',
  'How to reach the temple',
  'Kali Puja 2026 date',
  'Contact the committee',
  'Nearby attractions',
];

/* ── component ──────────────────────────────────────────── */
export function HelperWidget() {
  const { config } = useSiteData();
  const [open, setOpen] = useState(false);
  const [faqs, setFaqs] = useState<Faq[]>([]);
  const [messages, setMessages] = useState<Message[]>([
    {
      from: 'helper',
      text: 'Namaste! I am HELPER — I can answer your questions about Shri Shri Buri Kali Mata temple: hours, location, puja dates, contact, gallery, and more. How can I assist you?',
    },
  ]);
  const [input, setInput] = useState('');
  const [typing, setTyping] = useState(false);
  const [suggestionsOpen, setSuggestionsOpen] = useState(true);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    supabase
      .from('faq_entries')
      .select('question, answer')
      .eq('active', true)
      .order('created_at')
      .then(({ data }) => {
        if (data?.length) setFaqs(data as Faq[]);
      });
  }, []);

  useEffect(() => {
    if (open) bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, open]);

  const ctx = useMemo(() => buildCtx(config), [config]);

  const ask = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setMessages((prev) => [...prev, { from: 'visitor', text: trimmed }]);
    setInput('');
    setSuggestionsOpen(false);
    setTyping(true);
    window.setTimeout(() => {
      const answer = resolveAnswer(trimmed, faqs, ctx);
      setMessages((prev) => [...prev, { from: 'helper', text: answer }]);
      setTyping(false);
    }, 600);
  };

  return (
    <>
      {/* Launcher button */}
      <button
        aria-label="Open HELPER support chat"
        onClick={() => setOpen((o) => !o)}
        className="fixed bottom-5 right-5 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-orange-600 text-white shadow-xl transition hover:scale-105 active:scale-95"
      >
        {open ? <X size={22} /> : <Bot size={25} />}
        {!open && (
          <span className="absolute -right-0.5 -top-0.5 h-3.5 w-3.5 rounded-full border-2 border-white bg-emerald-400" />
        )}
      </button>

      {/* Chat panel */}
      {open && (
        <section className="fixed bottom-24 right-5 z-50 flex w-[min(380px,calc(100vw-24px))] flex-col overflow-hidden rounded-3xl border border-orange-100 bg-white shadow-2xl shadow-orange-900/15">
          {/* Header */}
          <header className="flex items-center justify-between bg-orange-600 px-4 py-3 text-white">
            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-white/20 p-2">
                <MessageCircle size={17} />
              </div>
              <div>
                <b className="block text-sm">HELPER</b>
                <span className="text-xs text-orange-100">Temple knowledge bot · Online 24/7</span>
              </div>
            </div>
            <button
              onClick={() => setOpen(false)}
              aria-label="Close chat"
              className="rounded-lg p-1 hover:bg-white/10"
            >
              <X size={17} />
            </button>
          </header>

          {/* Messages */}
          <div className="flex max-h-72 flex-col gap-2.5 overflow-y-auto px-4 py-3">
            {messages.map((msg, i) => (
              <div
                key={i}
                className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                  msg.from === 'helper'
                    ? 'self-start bg-orange-50 text-stone-700'
                    : 'self-end bg-stone-900 text-white'
                }`}
              >
                {msg.text}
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

          {/* Quick suggestions */}
          <div className="border-t border-stone-100">
            <button
              onClick={() => setSuggestionsOpen((o) => !o)}
              className="flex w-full items-center justify-between px-4 py-2 text-xs font-semibold text-stone-400 hover:text-stone-600"
            >
              <span>Quick questions</span>
              <ChevronDown
                size={14}
                className={`transition-transform ${suggestionsOpen ? 'rotate-180' : ''}`}
              />
            </button>
            {suggestionsOpen && (
              <div className="flex flex-wrap gap-1.5 px-4 pb-3">
                {QUICK_SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    onClick={() => ask(s)}
                    className="rounded-full border border-orange-200 bg-orange-50 px-3 py-1.5 text-xs font-semibold text-orange-700 hover:bg-orange-100"
                  >
                    {s}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              ask(input);
            }}
            className="flex gap-2 border-t border-stone-100 p-3"
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask anything about the temple…"
              className="min-w-0 flex-1 rounded-xl border border-stone-200 px-3 py-2 text-sm outline-none focus:border-orange-500"
            />
            <button
              type="submit"
              className="rounded-xl bg-orange-600 p-2.5 text-white hover:bg-orange-700"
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
