import { createClient } from "npm:@supabase/supabase-js@2.57.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const ADMIN_EMAILS = [
  "adhikarygamingyt@gmail.com",
  "burikalimatabusiness@gmail.com",
  "burikalimata2026@gmail.com",
  "adhikaryprivetlimited@gmail.com",
];

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    // Verify the caller is an authenticated admin
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const anonKey = req.headers.get("apikey") || Deno.env.get("SUPABASE_ANON_KEY")!;
    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: { user: caller }, error: callerErr } = await callerClient.auth.getUser();
    if (callerErr || !caller) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const callerEmail = (caller.email || "").toLowerCase();
    if (!ADMIN_EMAILS.includes(callerEmail)) {
      // Also check if caller has admin/owner role in profiles
      const { data: profile } = await callerClient
        .from("profiles")
        .select("role, status")
        .eq("id", caller.id)
        .maybeSingle();

      if (!profile || !["admin", "owner"].includes(profile.role) || profile.status !== "active") {
        return new Response(JSON.stringify({ error: "Only administrators can create new admin accounts." }), {
          status: 403,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // Parse request body
    const body = await req.json();
    const { email, password, fullName, role } = body as {
      email: string;
      password: string;
      fullName?: string;
      role?: "admin" | "owner";
    };

    if (!email || !password) {
      return new Response(JSON.stringify({ error: "Email and password are required." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (password.length < 6) {
      return new Response(JSON.stringify({ error: "Password must be at least 6 characters." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);

    // Check if user already exists
    const { data: existingProfiles } = await adminClient
      .from("profiles")
      .select("id")
      .eq("email", email.trim().toLowerCase())
      .maybeSingle();

    if (existingProfiles) {
      return new Response(JSON.stringify({ error: "An account with this email already exists." }), {
        status: 409,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Create the auth user with the custom password
    const { data: newUser, error: createErr } = await adminClient.auth.admin.createUser({
      email: email.trim().toLowerCase(),
      password,
      email_confirm: true,
      user_metadata: { full_name: fullName || null },
    });

    if (createErr || !newUser.user) {
      return new Response(JSON.stringify({ error: createErr?.message || "Could not create account." }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Insert into profiles table
    await adminClient.from("profiles").upsert({
      id: newUser.user.id,
      email: email.trim().toLowerCase(),
      full_name: fullName || null,
      role: role || "admin",
      status: "active",
    });

    // Insert into admins table
    await adminClient.from("admins").upsert({
      profile_id: newUser.user.id,
      role: role || "admin",
      created_by: caller.id,
    });

    return new Response(
      JSON.stringify({ success: true, message: "Admin account created successfully." }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err.message || "Internal server error" }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
