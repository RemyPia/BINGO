import Link from "next/link";
import { Icon } from "@/components/icons";
import { Body, Page, ScreenHeader } from "@/components/screen-header";
import { fmtPts } from "@/lib/carton-types";
import { getCurrentProfile } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { markAllRead } from "./actions";
import { Settings } from "./settings";

interface Notif {
  id: string;
  type: string;
  payload: Record<string, string | number | null>;
  read_at: string | null;
  created_at: string;
}

function when(d: string) {
  const ms = Date.now() - new Date(d).getTime();
  const h = Math.floor(ms / 3_600_000);
  if (h < 1) return "À l'instant";
  if (h < 24) return `Il y a ${h} h`;
  if (h < 48) return "Hier";
  return new Date(d).toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
}

/** Icône, texte et lien de chaque type de notification. */
function render(n: Notif) {
  const p = n.payload;
  const b = (s: unknown) => <b className="font-bold">{String(s ?? "")}</b>;
  switch (n.type) {
    case "death": {
      const open = p.closes_at && new Date(String(p.closes_at)).getTime() > Date.now();
      const left = open ? Math.max(1, Math.round((new Date(String(p.closes_at)).getTime() - Date.now()) / 3_600_000)) : 0;
      return {
        icon: <Icon name="deces" size={16} />,
        tone: "bg-rose text-[#160611]",
        href: `/deces/${p.event_id}`,
        text: (
          <>
            {b(p.name)} est mort.{open ? " Vote Cheh ouvert : méritait-il de mourir ?" : ""}
          </>
        ),
        extra: open ? ` · ⏳ ${left} h pour voter` : "",
      };
    }
    case "joker":
      return {
        icon: <span className="text-base">{p.joker === "complicite" ? "🤝" : "¿"}</span>,
        tone: "bg-[rgba(120,140,220,.18)]",
        href: p.by ? `/joueur/${p.by}` : "/accueil",
        text: (
          <>
            {p.joker === "complicite" ? (
              <>
                {b(p.by_pseudo)} a joué Complicité sur {b(p.name)}.
              </>
            ) : (
              <>
                {b(p.by_pseudo)} avait posé un Jeand&apos;O sur {b(p.name)} : tes points de mort ne comptent pas.
              </>
            )}
          </>
        ),
      };
    case "points":
      return {
        icon: <span className="font-bold">+</span>,
        tone: "bg-acide text-[#0B1405]",
        href: "/classement",
        text: <>Tu gagnes {b(`${fmtPts(Number(p.gain))} PTS`)}.</>,
      };
    case "ranking":
      return {
        icon: <span className={Number(p.rank) < Number(p.previous) ? "text-acide" : "text-rose"}>{Number(p.rank) < Number(p.previous) ? "▲" : "▼"}</span>,
        tone: "bg-[rgba(120,140,220,.18)]",
        href: "/classement",
        text: <>Tu passes {b(`${p.rank}e`)} du classement.</>,
      };
    case "list":
      return {
        icon: <Icon name="valider" size={16} />,
        tone: p.status === "validated" ? "bg-[rgba(108,255,79,.18)] text-acide" : "bg-[rgba(255,63,164,.18)] text-rose",
        href: "/ma-liste",
        text: p.status === "validated" ? <>Ta liste est validée.</> : <>Ta liste est refusée{p.reason ? ` : ${p.reason}` : "."}</>,
      };
    default:
      return { icon: <span>⌚</span>, tone: "bg-[rgba(120,140,220,.18)]", href: "/jokers", text: <>{String(p.text ?? "Nouvelle notification")}</> };
  }
}

function Row({ n }: { n: Notif }) {
  const r = render(n);
  const unread = !n.read_at;
  return (
    <Link href={r.href} className={`ligne ligne-lien flex min-h-[64px] items-center gap-3.5 px-3.5 py-2.5 d:min-h-[73px] d:px-4 ${unread ? "bg-[rgba(255,63,164,.06)]" : ""}`}>
      <span aria-hidden="true" className={`flex h-10 w-10 shrink-0 items-center justify-center ${r.tone}`}>
        {r.icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm leading-[1.35] d:text-[15px]">{r.text}</span>
        <span className="block text-xs text-gris d:text-[13px]">
          {when(n.created_at)}
          {"extra" in r ? r.extra : ""}
        </span>
      </span>
      {unread && <span aria-label="Non lue" className="h-2.5 w-2.5 shrink-0 rounded-full bg-rose" />}
    </Link>
  );
}

export default async function NotificationsPage() {
  const profile = await getCurrentProfile();
  const supabase = await createClient();
  const [{ data: notifs }, { data: settings }] = await Promise.all([
    supabase.from("notifications").select("id, type, payload, read_at, created_at").eq("user_id", profile.id).order("created_at", { ascending: false }).limit(60),
    supabase.from("notification_settings").select("deaths, jokers, points, deadlines, ranking").eq("user_id", profile.id).maybeSingle(),
  ]);
  const list = (notifs ?? []) as Notif[];
  const fresh = list.filter((n) => !n.read_at);
  const older = list.filter((n) => n.read_at);
  const toutLu = fresh.length > 0 && (
    <form action={markAllRead}>
      <button type="submit" className="btn btn-contour min-h-9 px-3 text-sm d:min-h-[42px] d:px-[22px] d:text-base">
        Tout lu
      </button>
    </form>
  );

  return (
    <Page>
      <ScreenHeader title="Notifications" back="/plus" backLabel="Plus" right={toutLu} />
      <Body className="gap-[18px]">
        <div className="flex flex-col gap-[18px] d:grid d:grid-cols-[minmax(0,1fr)_360px] d:items-start d:gap-7">
          <div className="flex flex-col gap-[18px] d:gap-7">
            {list.length === 0 && <p className="glass p-4 text-sm text-gris">Aucune notification pour le moment.</p>}
            {fresh.length > 0 && (
              <section className="flex flex-col gap-2 d:gap-3">
                <h2 className="titre">Nouvelles</h2>
                <div className="glass">
                  {fresh.map((n) => (
                    <Row key={n.id} n={n} />
                  ))}
                </div>
              </section>
            )}
            {older.length > 0 && (
              <section className="flex flex-col gap-2 d:gap-3">
                <h2 className="titre">Plus tôt</h2>
                <div className="glass">
                  {older.map((n) => (
                    <Row key={n.id} n={n} />
                  ))}
                </div>
              </section>
            )}
          </div>
          <section className="flex flex-col gap-2 d:glass d:gap-0">
            <h2 className="titre d:px-4 d:pb-2 d:pt-[18px] d:text-[22px]">Recevoir</h2>
            <div className="d:[&>div]:border-0 d:[&>div]:bg-transparent">
              <Settings values={settings ?? { deaths: true, jokers: true, points: true, deadlines: true, ranking: false }} />
            </div>
          </section>
        </div>
      </Body>
    </Page>
  );
}
