import { createClient } from "npm:@supabase/supabase-js@2.57.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

const ACCESS_DENIED = "Access Denied. Your Google account is not authorized to access the Admin Panel. Please contact the website Owner.";

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    // Auth check: callers must bring a valid Google/Supabase session token.
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Unauthorized" }, 401);
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: { user: caller }, error: callerErr } = await callerClient.auth.getUser();
    if (callerErr || !caller) return json({ error: "Unauthorized" }, 401);

    const body = await req.json().catch(() => ({}));
    const action = body?.action as string;

    // Helper: resolve the caller's role from admin_accounts.
    const getRole = async (): Promise<"owner" | "admin" | null> => {
      const email = (caller.email || "").toLowerCase();
      const { data } = await adminClient
        .from("admin_accounts")
        .select("role")
        .eq("email", email)
        .maybeSingle();
      return (data?.role as "owner" | "admin") ?? null;
    };

    // ── Any authorized admin: check my own access ──────────────────────
    if (action === "whoami") {
      const role = await getRole();
      if (!role) return json({ authorized: false, message: ACCESS_DENIED }, 403);
      return json({ authorized: true, role, email: caller.email });
    }

    // ── Owner only: manage the authorized account list ─────────────────
    const role = await getRole();
    if (role !== "owner") {
      if (role === "admin") {
        return json({ error: "Only the Owner can manage administrator accounts." }, 403);
      }
      return json({ error: ACCESS_DENIED }, 403);
    }

    if (action === "list") {
      const { data, error } = await adminClient
        .from("admin_accounts")
        .select("email, role, created_at")
        .order("created_at");
      if (error) return json({ error: error.message }, 500);
      return json({ accounts: data ?? [] });
    }

    if (action === "add") {
      const email = String(body?.email ?? "").trim().toLowerCase();
      const newRole = body?.role === "owner" ? "owner" : "admin";
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return json({ error: "Enter a valid email address." }, 400);
      }
      const { error } = await adminClient
        .from("admin_accounts")
        .upsert({ email, role: newRole, created_by: caller.id }, { onConflict: "email" });
      if (error) return json({ error: error.message }, 500);
      return json({ success: true });
    }

    if (action === "set_role") {
      const email = String(body?.email ?? "").trim().toLowerCase();
      const newRole = body?.role === "owner" ? "owner" : "admin";
      const { data: current } = await adminClient
        .from("admin_accounts")
        .select("role")
        .eq("email", email)
        .maybeSingle();
      if (!current) return json({ error: "That account is not authorized." }, 404);
      if (current.role === "owner" && newRole === "admin") {
        const { count } = await adminClient
          .from("admin_accounts")
          .select("email", { count: "exact", head: true })
          .eq("role", "owner");
        if ((count ?? 0) <= 1) {
          return json({ error: "Cannot demote the last Owner. Promote another Owner first." }, 400);
        }
      }
      const { error } = await adminClient
        .from("admin_accounts")
        .update({ role: newRole })
        .eq("email", email);
      if (error) return json({ error: error.message }, 500);
      return json({ success: true });
    }

    if (action === "remove") {
      const email = String(body?.email ?? "").trim().toLowerCase();
      if (email === (caller.email || "").toLowerCase()) {
        return json({ error: "You cannot remove your own Owner account." }, 400);
      }
      const { data: current } = await adminClient
        .from("admin_accounts")
        .select("role")
        .eq("email", email)
        .maybeSingle();
      if (!current) return json({ error: "That account is not authorized." }, 404);
      if (current.role === "owner") {
        const { count } = await adminClient
          .from("admin_accounts")
          .select("email", { count: "exact", head: true })
          .eq("role", "owner");
        if ((count ?? 0) <= 1) {
          return json({ error: "Cannot remove the last Owner." }, 400);
        }
      }
      const { error } = await adminClient.from("admin_accounts").delete().eq("email", email);
      if (error) return json({ error: error.message }, 500);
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
