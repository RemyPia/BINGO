import { timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import webpush from "web-push";
import { VAPID_PUBLIC_KEY } from "@/lib/options";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/supabase/env";

/**
 * Appelée par la base (déclencheur `notifications_push`, via pg_net) à chaque nouvelle notification à faire sonner.
 * Le corps contient déjà les téléphones et les textes : cette route ne lit rien dans la base.
 * Les téléphones désabonnés (réponse 404 / 410) sont oubliés par `push_forget()`.
 */
interface Item {
  endpoint: string;
  p256dh: string;
  auth: string;
  title: string;
  body: string;
  url: string;
  tag: string;
}

function authorized(header: string | null, secret: string) {
  const a = Buffer.from(header ?? "");
  const b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  const secret = process.env.PUSH_SECRET;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!secret || !privateKey) return Response.json({ error: "not_configured" }, { status: 503 });
  if (!authorized(request.headers.get("authorization"), secret)) return Response.json({ error: "forbidden" }, { status: 403 });

  const { items } = (await request.json().catch(() => ({}))) as { items?: Item[] };
  if (!Array.isArray(items) || items.length === 0) return Response.json({ sent: 0, gone: 0 });

  webpush.setVapidDetails(new URL(request.url).origin, VAPID_PUBLIC_KEY, privateKey);
  const results = await Promise.allSettled(
    items.slice(0, 1000).map((it) =>
      webpush.sendNotification(
        { endpoint: it.endpoint, keys: { p256dh: it.p256dh, auth: it.auth } },
        JSON.stringify({ title: it.title, body: it.body, url: it.url, tag: it.tag }),
        { TTL: 86_400, urgency: "high" },
      ),
    ),
  );
  const gone = items.filter((_, i) => {
    const r = results[i];
    return r.status === "rejected" && [404, 410].includes((r.reason as { statusCode?: number })?.statusCode ?? 0);
  });
  if (gone.length) {
    const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } });
    await supabase.rpc("push_forget", { p_secret: secret, p_endpoints: gone.map((g) => g.endpoint) });
  }
  const failed = results.filter((r) => r.status === "rejected").length - gone.length;
  if (failed) console.error(`push : ${failed} envoi(s) en échec`, results.find((r) => r.status === "rejected"));
  return Response.json({ sent: results.length - failed - gone.length, gone: gone.length, failed });
}
