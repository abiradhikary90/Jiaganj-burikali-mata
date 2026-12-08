import { createClient } from "npm:@supabase/supabase-js@2.57.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const ADMIN_EMAILS = [
  "adhikarygamingyt@gmail.com",
  "burikalimatabusiness@gmail.com",
  "burikalimata2026@gmail.com",
  "adhikaryprivetlimited@gmail.com",
];

const GRAPH_VERSION = "v21.0";

type Platform = "instagram" | "facebook" | "youtube";

type ApiSetting = {
  platform: Platform;
  enabled: boolean;
  credential: string | null;
  handle_or_id: string | null;
};

type SyncResult = {
  platform: Platform;
  ok: boolean;
  followers?: number;
  label?: string;
  details?: Record<string, number>;
  error?: string;
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function fetchYoutube(setting: ApiSetting): Promise<Omit<SyncResult, "platform">> {
  const key = (setting.credential || "").trim();
  const channelRef = (setting.handle_or_id || "").trim();
  if (!key) throw new Error("No YouTube API key is saved. Add one in API Settings.");
  if (!channelRef) throw new Error("No YouTube channel ID or handle is saved. Add one in API Settings.");

  let url: string;
  if (/^UC[\w-]{22}$/.test(channelRef)) {
    url = `https://www.googleapis.com/youtube/v3/channels?part=statistics,snippet&id=${encodeURIComponent(channelRef)}&key=${encodeURIComponent(key)}`;
  } else {
    const handle = channelRef.startsWith("@") ? channelRef : `@${channelRef}`;
    url = `https://www.googleapis.com/youtube/v3/channels?part=statistics,snippet&forHandle=${encodeURIComponent(handle)}&key=${encodeURIComponent(key)}`;
  }

  const resp = await fetch(url);
  const data = await resp.json().catch(() => null);
  if (!resp.ok) {
    const msg = data?.error?.message || `YouTube API returned status ${resp.status}`;
    throw new Error(msg);
  }
  const item = data?.items?.[0];
  if (!item) throw new Error(`YouTube channel "${channelRef}" was not found. Check the channel ID or handle.`);

  const stats = item.statistics ?? {};
  return {
    ok: true,
    followers: Number(stats.subscriberCount ?? 0),
    label: item.snippet?.title || "YouTube",
    details: {
      views: Number(stats.viewCount ?? 0),
      videos: Number(stats.videoCount ?? 0),
    },
  };
}

async function fetchInstagram(setting: ApiSetting): Promise<Omit<SyncResult, "platform">> {
  const token = (setting.credential || "").trim();
  const igUserId = (setting.handle_or_id || "").trim();
  if (!token) throw new Error("No Instagram access token is saved. Connect an account in API Settings.");
  if (!igUserId) throw new Error("No Instagram Business User ID is saved. Add one in API Settings.");

  const url = `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(igUserId)}?fields=followers_count,username&access_token=${encodeURIComponent(token)}`;
  const resp = await fetch(url);
  const data = await resp.json().catch(() => null);
  if (!resp.ok) {
    const err = data?.error;
    if (err?.code === 190) throw new Error("The Instagram access token has expired or is invalid. Reconnect the account in API Settings.");
    throw new Error(err?.message || `Instagram API returned status ${resp.status}`);
  }
  if (typeof data.followers_count !== "number") {
    throw new Error("Instagram did not return a follower count. Make sure this is a Business/Creator account linked to a Facebook page.");
  }
  return {
    ok: true,
    followers: data.followers_count,
    label: data.username ? `@${data.username}` : "Instagram",
  };
}

async function fetchFacebook(setting: ApiSetting): Promise<Omit<SyncResult, "platform">> {
  const token = (setting.credential || "").trim();
  const pageId = (setting.handle_or_id || "").trim();
  if (!token) throw new Error("No Facebook access token is saved. Connect a page in API Settings.");
  if (!pageId) throw new Error("No Facebook Page ID is saved. Add one in API Settings.");

  const url = `https://graph.facebook.com/${GRAPH_VERSION}/${encodeURIComponent(pageId)}?fields=followers_count,fan_count,name&access_token=${encodeURIComponent(token)}`;
  const resp = await fetch(url);
  const data = await resp.json().catch(() => null);
  if (!resp.ok) {
    const err = data?.error;
    if (err?.code === 190) throw new Error("The Facebook access token has expired or is invalid. Reconnect the account in API Settings.");
    throw new Error(err?.message || `Facebook API returned status ${resp.status}`);
  }
  if (typeof data.followers_count !== "number" && typeof data.fan_count !== "number") {
    throw new Error("Facebook did not return a follower count for this page.");
  }
  return {
    ok: true,
    followers: Number(data.followers_count ?? data.fan_count ?? 0),
    label: data.name || "Facebook",
  };
}

async function fetchPlatform(platform: Platform, setting: ApiSetting): Promise<Omit<SyncResult, "platform">> {
  switch (platform) {
    case "youtube":
      return fetchYoutube(setting);
    case "instagram":
      return fetchInstagram(setting);
    case "facebook":
      return fetchFacebook(setting);
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    if (req.method !== "POST") {
      return json({ error: "Method not allowed" }, 405);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return json({ error: "Unauthorized" }, 401);
    }
    const anonKey = req.headers.get("apikey") || Deno.env.get("SUPABASE_ANON_KEY")!;
    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user: caller }, error: callerErr } = await callerClient.auth.getUser();
    if (callerErr || !caller) {
      return json({ error: "Unauthorized" }, 401);
    }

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
    if (!isAuthorized) {
      return json({ error: "Only administrators can manage social media synchronization." }, 403);
    }

    // Service-role client: reads credentials and writes stats. Never exposed to the browser.
    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    const body = await req.json().catch(() => ({}));
    const action = body?.action as string;

    // Report which platforms have a credential saved, without ever returning it.
    if (action === "get_settings") {
      const { data: rows } = await adminClient
        .from("social_api_settings")
        .select("platform, enabled, handle_or_id, last_status, last_error, last_synced_at, updated_at, credential");
      const settings = (rows ?? []).map((r: Record<string, unknown>) => {
        const { credential, ...rest } = r;
        return { ...rest, has_credential: typeof credential === "string" && credential.trim() !== "" };
      });
      return json({ success: true, settings });
    }

    // Save (or update) one platform's connection settings.
    if (action === "save_setting") {
      const platform = body?.platform as Platform;
      if (!["instagram", "facebook", "youtube"].includes(platform)) {
        return json({ error: "Unknown platform" }, 400);
      }
      const patch: Record<string, unknown> = {
        platform,
        enabled: !!body?.enabled,
        updated_at: new Date().toISOString(),
      };
      if (typeof body?.handle_or_id === "string") patch.handle_or_id = body.handle_or_id.trim();
      // An empty credential means "keep the saved one" so tokens are never wiped by accident.
      if (typeof body?.credential === "string" && body.credential.trim() !== "") {
        patch.credential = body.credential.trim();
      }
      const { error } = await adminClient.from("social_api_settings").upsert(patch, { onConflict: "platform" });
      if (error) return json({ error: error.message }, 500);
      return json({ success: true });
    }

    // Test a saved connection without recording a snapshot.
    if (action === "test") {
      const platform = body?.platform as Platform;
      const { data: setting } = await adminClient
        .from("social_api_settings")
        .select("*")
        .eq("platform", platform)
        .maybeSingle();
      if (!setting) return json({ ok: false, error: `No settings saved for ${platform} yet.` });
      try {
        const result = await fetchPlatform(platform, setting as ApiSetting);
        return json({ ok: true, label: result.label, followers: result.followers });
      } catch (err) {
        return json({ ok: false, error: err instanceof Error ? err.message : "Connection test failed" });
      }
    }

    // Sync one platform or all three, snapshotting real API values.
    if (action === "sync") {
      const platforms: Platform[] = body?.platform
        ? [body.platform as Platform]
        : ["instagram", "facebook", "youtube"];

      const { data: settingsRows } = await adminClient
        .from("social_api_settings")
        .select("*")
        .in("platform", platforms);

      const results: SyncResult[] = [];
      for (const platform of platforms) {
        const setting = (settingsRows ?? []).find((s: ApiSetting) => s.platform === platform) as ApiSetting | undefined;
        if (!setting || !setting.enabled) {
          results.push({ platform, ok: false, error: `${platform} sync is not enabled. Connect the account in API Settings first.` });
          continue;
        }
        try {
          const result = await fetchPlatform(platform, setting);
          const now = new Date().toISOString();
          await adminClient.from("social_stats_history").insert({
            platform,
            follower_count: result.followers ?? 0,
            source: "api",
            details: result.details ?? null,
          });
          await adminClient
            .from("social_stats_cache")
            .upsert(
              { platform, follower_count: result.followers ?? 0, last_updated: now },
              { onConflict: "platform" },
            );
          await adminClient
            .from("social_api_settings")
            .update({ last_status: "ok", last_error: null, last_synced_at: now, updated_at: now })
            .eq("platform", platform);
          results.push({ platform, ...result });
        } catch (err) {
          const message = err instanceof Error ? err.message : "Synchronization failed";
          const now = new Date().toISOString();
          await adminClient
            .from("social_api_settings")
            .update({ last_status: "error", last_error: message, updated_at: now })
            .eq("platform", platform);
          results.push({ platform, ok: false, error: message });
        }
      }
      return json({ success: true, results });
    }

    return json({ error: "Unknown action" }, 400);
  } catch (err) {
    return json(
      { error: err instanceof Error ? err.message : "Internal server error" },
      500,
    );
  }
});
