import { createClient } from "@supabase/supabase-js";
import { parisDay } from "@/lib/dates";
import { categories, codesPays, entites, lireInconnu, lireMort, notoriete, pagesDuMois, PAR_PASSAGE, paysDe, VUES_MIN, type Mort } from "@/lib/disparitions";
import { authorized } from "@/lib/route-secret";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/supabase/env";

export const maxDuration = 60;

/**
 * Appelée toutes les heures par la base (pg_cron, `check_deaths()`) : lit les morts du mois sur Wikipédia et Wikidata,
 * et laisse la base décider (`record_deaths()`). Rejouable sans risque : un mort déjà traité n'est jamais repris.
 */
export async function POST(request: Request) {
  const secret = process.env.PUSH_SECRET;
  if (!secret) return Response.json({ error: "not_configured" }, { status: 503 });
  if (!authorized(request.headers.get("authorization"), secret)) return Response.json({ error: "forbidden" }, { status: 403 });

  const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false } });
  async function rpc<T>(name: string, args: Record<string, unknown>) {
    const { data, error } = await supabase.rpc(name, { p_secret: secret, ...args });
    if (error) throw new Error(`${name} : ${error.message}`);
    return data as T;
  }

  try {
    const pages = (await Promise.all(categories(parisDay()).map(pagesDuMois))).flat();
    const byId = new Map(pages.map((p) => [p.id, p]));
    const todo = (await rpc<string[]>("deaths_unseen", { p_ids: [...byId.keys()] })).slice(0, PAR_PASSAGE);
    if (!todo.length) return Response.json({ examined: 0, reported: 0 });

    const fiches = await entites(todo);
    const morts = todo.flatMap((id): Mort[] => {
      const e = fiches.get(id);
      const m = e && lireMort(byId.get(id)!, e);
      return m ? [m] : [];
    });
    const unknown = new Set(await rpc<string[]>("record_deaths", { p_rows: morts }));
    let reported = 0;
    if (unknown.size) {
      const absents = morts.filter((m) => unknown.has(m.wikidata_id));
      const vues = await notoriete(absents);
      const connus = absents.filter((m) => (vues.get(m.wikidata_id) ?? 0) >= VUES_MIN);
      const iso = await codesPays(connus.flatMap((m) => paysDe(fiches.get(m.wikidata_id)!)));
      const rows = absents.filter((m) => vues.has(m.wikidata_id)).map((m) => lireInconnu(m, fiches.get(m.wikidata_id)!, vues.get(m.wikidata_id)!, iso));
      reported = await rpc<number>("record_unknown_deaths", { p_rows: rows, p_min_views: VUES_MIN });
    }
    return Response.json({ examined: morts.length, reported });
  } catch (error) {
    console.error("décès automatiques :", error);
    return Response.json({ error: "failed" }, { status: 502 });
  }
}
