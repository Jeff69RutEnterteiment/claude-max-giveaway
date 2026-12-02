import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": Deno.env.get("ALLOWED_ORIGIN") ?? "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Content-Type": "application/json",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: corsHeaders });
const enc = (v: Uint8Array) => btoa(String.fromCharCode(...v)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
const dec = (v: string) => Uint8Array.from(atob(v.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4-v.length%4)%4)), c => c.charCodeAt(0));
const encoder = new TextEncoder();
const hash = async (value: string) => enc(new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(value))));
const secretKey = async () => crypto.subtle.importKey("raw", encoder.encode(Deno.env.get("ADMIN_SESSION_SECRET") ?? ""), { name: "HMAC", hash: "SHA-256" }, false, ["sign","verify"]);
async function issueToken() {
  const payload = enc(encoder.encode(JSON.stringify({ exp: Math.floor(Date.now()/1000) + 60*60*8, role: "admin" })));
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", await secretKey(), encoder.encode(payload)));
  return payload + "." + enc(sig);
}
async function validToken(req: Request) {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const [payload, signature] = token.split(".");
  if (!payload || !signature) return false;
  try {
    const ok = await crypto.subtle.verify("HMAC", await secretKey(), dec(signature), encoder.encode(payload));
    const data = JSON.parse(new TextDecoder().decode(dec(payload)));
    return ok && data.role === "admin" && data.exp > Math.floor(Date.now()/1000);
  } catch { return false; }
}
const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const normEmail = (s: string) => s.trim().toLowerCase();
const validUrl = (s: string) => { try { const u = new URL(s); return u.protocol === "https:" || u.protocol === "http:"; } catch { return false; } };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  const url = new URL(req.url);
  const route = url.pathname.split("/").filter(Boolean).slice(-1)[0] ?? "";

  if (req.method === "GET" && route === "leaderboard") {
    const { data, error } = await supabase.from("submissions").select("id,creator_name,project_name,category,project_url,score,created_at").eq("status","approved").order("score",{ascending:false}).order("created_at",{ascending:true}).limit(100);
    if (error) return json({ error: "Could not load leaderboard" }, 500);
    return json({ projects: data ?? [] });
  }

  if (req.method === "POST" && route === "submit") {
    let b: any; try { b = await req.json(); } catch { return json({ error: "Invalid request" }, 400); }
    const creator = String(b.creator_name ?? "").trim(), email = normEmail(String(b.email ?? ""));
    const project = String(b.project_name ?? "").trim(), category = String(b.category ?? "Other").slice(0,60);
    const projectUrl = String(b.project_url ?? "").trim(), description = String(b.description ?? "").trim(), proof = String(b.proof_url ?? "").trim();
    if (!creator || creator.length > 60 || !email.includes("@") || email.length > 254 || !project || project.length > 90 || !description || description.length > 1200 || !validUrl(projectUrl) || (proof && !validUrl(proof))) return json({ error: "Please check the required fields and URLs." }, 400);
    const { data: settings } = await supabase.from("contest_settings").select("ends_at,ended").eq("id",1).single();
    if (!settings || settings.ended || new Date(settings.ends_at).getTime() <= Date.now()) return json({ error: "The contest is closed." }, 403);
    const emailHash = await hash(email);
    const { data: ban } = await supabase.from("participant_bans").select("id").eq("email_hash",emailHash).maybeSingle();
    if (ban) return json({ error: "This participant is not eligible to submit." }, 403);
    const { error } = await supabase.from("submissions").insert({ creator_name:creator,email,email_hash:emailHash,project_name:project,category,project_url:projectUrl,description,proof_url:proof || null });
    if (error) return json({ error: "Submission could not be saved." }, 500);
    return json({ ok:true, message:"Project submitted for review." }, 201);
  }

  if (req.method === "POST" && route === "login") {
    let b: any; try { b = await req.json(); } catch { return json({ error:"Invalid request" },400); }
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
    const ipHash = await hash(ip);
    const since = new Date(Date.now()-15*60*1000).toISOString();
    const { count } = await supabase.from("admin_login_attempts").select("id",{count:"exact",head:true}).eq("ip_hash",ipHash).gte("attempted_at",since);
    if ((count ?? 0) >= 5) return json({ error:"Too many attempts. Try again in 15 minutes." },429);
    await supabase.from("admin_login_attempts").insert({ip_hash:ipHash});
    const supplied = String(b.password ?? "");
    const expected = Deno.env.get("ADMIN_PASSWORD") ?? "";
    if (!expected || supplied.length > 256 || supplied !== expected) return json({ error:"Incorrect password." },401);
    return json({ token: await issueToken() });
  }

  if (!(await validToken(req))) return json({ error:"Admin authentication required." },401);

  if (req.method === "GET" && route === "admin") {
    const [subs,bans,settings] = await Promise.all([
      supabase.from("submissions").select("*").order("created_at",{ascending:false}).limit(500),
      supabase.from("participant_bans").select("id,email_hash,reason,created_at").order("created_at",{ascending:false}),
      supabase.from("contest_settings").select("*").eq("id",1).single()
    ]);
    if (subs.error || bans.error || settings.error) return json({error:"Could not load admin data."},500);
    return json({ submissions:subs.data, bans:bans.data, settings:settings.data });
  }

  if (req.method === "POST" && route === "admin") {
    let b: any; try { b = await req.json(); } catch { return json({error:"Invalid request"},400); }
    if (b.action === "review") {
      const score = Number(b.score);
      if (!["pending","approved","rejected"].includes(b.status) || !Number.isInteger(score) || score < 0 || score > 100) return json({error:"Invalid review values."},400);
      const {error} = await supabase.from("submissions").update({status:b.status,score}).eq("id",b.id);
      if (error) return json({error:"Could not update project."},500);
    } else if (b.action === "ban") {
      const email = normEmail(String(b.email ?? "")), reason = String(b.reason ?? "").trim();
      if (!email.includes("@") || reason.length < 3 || reason.length > 500) return json({error:"Email and a reason (3–500 chars) are required."},400);
      const emailHash = await hash(email);
      const {error} = await supabase.from("participant_bans").upsert({email_hash:emailHash,reason},{onConflict:"email_hash"});
      if (error) return json({error:"Could not create ban."},500);
      await supabase.from("submissions").update({status:"rejected"}).eq("email_hash",emailHash);
    } else if (b.action === "unban") {
      const {error} = await supabase.from("participant_bans").delete().eq("id",b.id);
      if (error) return json({error:"Could not remove ban."},500);
    } else if (b.action === "settings") {
      const endsAt = new Date(b.ends_at);
      if (!Number.isFinite(endsAt.getTime())) return json({error:"A valid closing date is required."},400);
      const {error} = await supabase.from("contest_settings").update({ends_at:endsAt.toISOString(),ended:Boolean(b.ended),updated_at:new Date().toISOString()}).eq("id",1);
      if (error) return json({error:"Could not update contest settings."},500);
    } else return json({error:"Unknown action."},400);
    return json({ok:true});
  }
  return json({error:"Not found."},404);
});
