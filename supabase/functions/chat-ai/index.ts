import { createClient } from "npm:@supabase/supabase-js@2.57.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

type Role = "visitor" | "bot";

type ChatTurn = { role: Role; content: string; image?: string };

type Facts = {
  botName: string;
  language: string;
  fallback: string;
  contactEmail: string;
  contactPhone: string;
  websiteFacts: string[];
  faqs: { question: string; answer: string }[];
  knowledge: { title: string; content: string; keywords: string }[];
};

const FALLBACK_BN =
  "দুঃখিত, এই তথ্যটি বর্তমানে আমাদের কাছে উপলব্ধ নেই। সঠিক তথ্যের জন্য অনুগ্রহ করে মন্দিরের প্রশাসনের সঙ্গে যোগাযোগ করুন।";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function buildPrompt(facts: Facts, history: ChatTurn[], question: string, imageDataUrl: string | null): string {
  const langRule =
    facts.language === "auto"
      ? "Reply in the same language the visitor used (Bengali, Hindi, or English)."
      : `Always reply in ${facts.language === "bn" ? "Bengali" : facts.language === "hi" ? "Hindi" : "English"}.`;

  const websiteBlock = facts.websiteFacts.length
    ? facts.websiteFacts.map((f) => `- ${f}`).join("\n")
    : "- (no live website data available)";

  const faqBlock = facts.faqs.length
    ? facts.faqs.map((f) => `Q: ${f.question}\nA: ${f.answer}`).join("\n")
    : "- (none)";

  const kbBlock = facts.knowledge.length
    ? facts.knowledge.map((k) => `- [${k.title}] ${k.content}${k.keywords ? ` (topics: ${k.keywords})` : ""}`).join("\n")
    : "- (none)";

  return `You are "${facts.botName}", the respectful devotional assistant for the Shri Shri Buri Kali Mata temple in Jiaganj, Murshidabad, West Bengal.

RULES:
- Answer ONLY from the verified information below${imageDataUrl ? " and the attached image" : ""}. Never invent facts, dates, phone numbers, or religious claims.
- Be warm, respectful, and concise (2-5 sentences).
- ${langRule}
- If the verified information does not contain the answer, reply with EXACTLY this fallback and nothing else: ${JSON.stringify(facts.fallback)}
- When you use the fallback, do not add anything else.

VERIFIED WEBSITE INFORMATION (live):
${websiteBlock}

ADMIN FAQS:
${faqBlock}

ADMIN KNOWLEDGE BASE:
${kbBlock}`;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: { ...corsHeaders, "Access-Control-Allow-Methods": "POST, OPTIONS" } });
  }

  try {
    if (req.method !== "POST") {
      return json({ error: "Method not allowed" }, 405);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    const body = await req.json().catch(() => null);
    const action = body?.action as string;

    // ── Public action: answer a visitor question ──────────────────────
    if (action === "ask") {
      const { data: settingsRow } = await adminClient
        .from("chatbot_settings")
        .select("enabled, bot_name, welcome_message, fallback_message, contact_email, contact_phone, language, ai_credential")
        .eq("id", 1)
        .maybeSingle();

      if (!settingsRow?.enabled) {
        return json({ error: "The chatbot is currently disabled." }, 503);
      }

      const apiKey = (settingsRow.ai_credential || "").trim();
      const question = String(body?.question ?? "").slice(0, 2000);
      const image = typeof body?.image === "string" && body.image.startsWith("data:image/")
        ? body.image.slice(0, 4_000_000)
        : null;
      const history: ChatTurn[] = Array.isArray(body?.history)
        ? body.history.slice(-8).map((t: ChatTurn) => ({
            role: t.role === "bot" ? "bot" : "visitor",
            content: String(t.content ?? "").slice(0, 1000),
          }))
        : [];

      // Log the visitor's question (image itself is never stored).
      const sessionId = String(body?.sessionId ?? "").slice(0, 64);
      await adminClient.from("chat_messages").insert({
        session_id: sessionId,
        role: "visitor",
        content: question,
        has_image: !!image,
      });

      if (!apiKey) {
        // No AI key yet: return admin-configured fallback plus contact info.
        const fallback = settingsRow.fallback_message || FALLBACK_BN;
        await adminClient.from("chat_messages").insert({
          session_id: sessionId,
          role: "bot",
          content: fallback,
        });
        return json({
          reply: fallback,
          fallback: true,
          contact: { email: settingsRow.contact_email, phone: "Contact via email" },
        });
      }

      // Gather live website facts
      const [cfg, faqs, knowledge] = await Promise.all([
        adminClient.from("site_config").select("config").eq("id", 1).maybeSingle(),
        adminClient.from("faq_entries").select("question, answer").eq("active", true).limit(50),
        adminClient.from("chatbot_knowledge").select("title, content, keywords").eq("active", true).limit(100),
      ]);

      const c = (cfg?.data?.config ?? {}) as Record<string, unknown>;
      const th = (c.templeHours ?? {}) as Record<string, unknown>;
      const am = (c.amavasya ?? {}) as Record<string, unknown>;
      const so = (c.social ?? {}) as Record<string, unknown>;
      const websiteFacts = [
        `Temple open hours: ${th.open ?? "not listed"} to ${th.close ?? "not listed"} daily.`,
        `Address: ${c.address ?? "Jiaganj, Murshidabad, West Bengal 742123"}.`,
        `Contact email: ${c.email ?? "not listed"}.`,
        `Phone: ${c.phone || "not listed"}.`,
        `Main priest: ${c.priest ?? "not listed"}; assistant priest: ${c.assistant ?? "not listed"}.`,
        `Current notice: ${c.notice || "none"}.`,
        am.date ? `Next Amavasya puja: ${am.date}${am.time ? ` at ${am.time}` : ""}.` : "Amavasya puja is held every new-moon day; next date not published.",
        `Facebook: ${so.facebook || "not listed"}; Instagram: ${so.instagram || "not listed"}; YouTube: ${so.youtube || "not listed"}.`,
      ];

      const facts: Facts = {
        botName: settingsRow.bot_name || "HELPER",
        language: settingsRow.language || "auto",
        fallback: settingsRow.fallback_message || FALLBACK_BN,
        contactEmail: settingsRow.contact_email || (c.email as string) || "",
        contactPhone: settingsRow.contact_phone || (c.phone as string) || "",
        websiteFacts,
        faqs: (faqs.data ?? []) as { question: string; answer: string }[],
        knowledge: (knowledge.data ?? []) as { title: string; content: string; keywords: string }[],
      };

      // Build Gemini request (text + optional image)
      const contents: Record<string, unknown>[] = [];
      if (image) {
        const match = /^data:(image\/[a-z+]+);base64,(.+)$/.exec(image);
        if (match) {
          contents.push({
            role: "user",
            parts: [{ text: "Here is the image the visitor is asking about." }, { inlineData: { mimeType: match[1], data: match[2] } }],
          });
        }
      }
      for (const turn of history) {
        contents.push({ role: turn.role === "bot" ? "model" : "user", parts: [{ text: turn.content }] });
      }
      contents.push({ role: "user", parts: [{ text: `${buildPrompt(facts, history, question, image)}\n\nVisitor's question: ${question}` }] });

      const geminiResp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents,
            generationConfig: { temperature: 0.3, maxOutputTokens: 400 },
          }),
        },
      );
      const geminiData = await geminiResp.json().catch(() => null);

      let reply = "";
      if (geminiResp.ok && geminiData) {
        reply = String(geminiData?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ?? "").trim();
      }

      const isFallback = !reply || reply.includes(facts.fallback.slice(0, 30));
      if (isFallback) {
        reply = facts.fallback;
      }

      await adminClient.from("chat_messages").insert({
        session_id: sessionId,
        role: "bot",
        content: reply,
      });

      return json({
        reply,
        fallback: isFallback,
        contact: { email: facts.contactEmail, phone: facts.contactPhone },
      });
    }

    // ── Admin-only action: save the AI provider key server-side ────────
    if (action === "save_key") {
      const supabaseUrlAnon = Deno.env.get("SUPABASE_ANON_KEY")!;
      const authHeader = req.headers.get("Authorization");
      if (!authHeader) return json({ error: "Unauthorized" }, 401);
      const callerClient = createClient(supabaseUrl, supabaseUrlAnon, {
        global: { headers: { Authorization: authHeader } },
      });
      const { data: { user: caller }, error: callerErr } = await callerClient.auth.getUser();
      if (callerErr || !caller) return json({ error: "Unauthorized" }, 401);

      const ADMIN_EMAILS = [
        "adhikarygamingyt@gmail.com",
        "burikalimatabusiness@gmail.com",
        "burikalimata2026@gmail.com",
        "adhikaryprivetlimited@gmail.com",
      ];
      const callerEmail = (caller.email || "").toLowerCase();
      let isAuthorized = ADMIN_EMAILS.includes(callerEmail);
      if (!isAuthorized) {
        const { data: profile } = await callerClient
          .from("profiles")
          .select("role, status")
          .eq("id", caller.id)
          .maybeSingle();
        isAuthorized = !!profile && ["admin", "owner"].includes(profile.role) && profile.status === "active";
      }
      if (!isAuthorized) return json({ error: "Only administrators can change chatbot settings." }, 403);

      const key = String(body?.key ?? "").trim();
      if (!key || key.length > 200) return json({ error: "Provide a valid API key." }, 400);
      const { error: keyErr } = await adminClient
        .from("chatbot_settings")
        .update({ ai_credential: key, updated_at: new Date().toISOString() })
        .eq("id", 1);
      if (keyErr) return json({ error: keyErr.message }, 500);
      return json({ success: true });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (err) {
    return json(
      { error: err instanceof Error ? err.message : "Internal server error" },
      500,
    );
  }
});
