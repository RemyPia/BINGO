import { createClient } from "@supabase/supabase-js";
import { parisDay } from "@/lib/dates";
import { categories, entites, lireMort, notoriete, pagesDuMois, PAR_PASSAGE, type AMesurer, type Mort } from "@/lib/disparitions";
import { ecrireNotorietes, lireNotorietes } from "@/lib/notoriete-morts";
import { authorized } from "@/lib/route-secret";
import { SUPABASE_KEY, SUPABASE_URL } from "@/lib/supabase/env";

export const maxDuration = 60;

/**
 * Appelée toutes les 4 heures par la base (pg_cron, `check_deaths()`) : lit les morts du mois sur Wikipédia et Wikidata,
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
    let morts: Mort[] = [];
    let to_confirm = 0;
    if (todo.length) {
      const fiches = await entites(todo);
      morts = todo.flatMap((id): Mort[] => {
        const e = fiches.get(id);
        const m = e && lireMort(byId.get(id)!, e);
        return m ? [m] : [];
      });
      to_confirm = await rpc<number>("record_deaths", { p_rows: morts });
    }

    // Le Hall of Fame n'affiche un mort absent de la base que s'il était assez connu. Une panne ici ne perd aucun décès :
    // la mesure est retentée au passage suivant
    let measured = 0;
    try {
      const connues = await lireNotorietes(10_000);
      const reste = [...byId.keys()].filter((id) => !(id in connues)).slice(0, PAR_PASSAGE);
      const fiches = await entites(reste);
      const vues = await notoriete(
        reste.flatMap((id): AMesurer[] => {
          const e = fiches.get(id);
          const m = e && lireMort(byId.get(id)!, e);
          return m?.death_date ? [{ wikidata_id: id, title: m.title, death_date: m.death_date }] : [];
        }),
      );
      if (vues.length) await ecrireNotorietes({ ...connues, ...Object.fromEntries(vues.map((v) => [v.wikidata_id, v.views])) });
      measured = vues.length;
    } catch (error) {
      console.error("notoriété des morts :", error);
    }
    return Response.json({ examined: morts.length, to_confirm, measured });
  } catch (error) {
    console.error("décès automatiques :", error);
    return Response.json({ error: "failed" }, { status: 502 });
  }
}
