import { Photo } from "@/components/photo";
import Link from "next/link";
import type { ReactNode } from "react";
import { fmtMult, fmtPts, type CandidateView, type PlayerChip } from "@/lib/carton-types";
import { birthLong, countries } from "@/lib/identity";
import { Avatar } from "./avatar";
import { DeathDetailBlock } from "./death-detail";
import { Stele } from "./stele";

/** Puces des joueurs qui ont choisi le candidat (liens vers leur profil, sauf `links={false}` : au milieu d'un formulaire). */
export function PickerChips({ pickers, count, links = true }: { pickers: PlayerChip[]; count?: number; links?: boolean }) {
  const n = count ?? pickers.length;
  if (!n) return null;
  return (
    <div className="flex flex-col gap-1.5 d:gap-2">
      <span className="label text-[13px]">
        Choisi par {n} joueur{n > 1 ? "s" : ""}
      </span>
      <div className="flex flex-wrap gap-1.5">
        {pickers.map((p) => {
          const chip = (
            <>
              <Avatar pseudo={p.pseudo} url={p.avatar} size={22} />
              {p.pseudo}
            </>
          );
          return links ? (
            <Link key={p.id} href={`/joueur/${p.id}`} prefetch={false} className="puce">
              {chip}
            </Link>
          ) : (
            <span key={p.id} className="puce">
              {chip}
            </span>
          );
        })}
      </div>
    </div>
  );
}

/** Pierre tombale grise avec médaillon photo N&B, nom gravé, années et âge. */
export function PierreTombale({ name, photo, birthDate, deathDate, age, size = "md" }: { name: string; photo: string | null; birthDate: string | null; deathDate: string; age: number | null; size?: "md" | "lg" }) {
  const lg = size === "lg";
  const engrave = { color: "#3A3A42", textShadow: "0 1px 0 rgba(255,255,255,.28), 0 -1px 0 rgba(0,0,0,.35)" };
  return (
    <div className="flex flex-col items-center">
      <div
        className={`flex flex-col items-center px-3.5 ${lg ? "h-[278px] w-[229px] gap-2.5 pt-[25px]" : "h-[242px] w-[200px] gap-2 pt-5"}`}
        style={{
          borderRadius: lg ? "114px 114px 4px 4px" : "100px 100px 4px 4px",
          background: "radial-gradient(120% 90% at 35% 20%, #A3A3AB 0%, #7C7C85 45%, #55555D 100%)",
          boxShadow: "inset 0 3px 0 rgba(255,255,255,.18), inset -6px -8px 18px rgba(0,0,0,.35), 0 10px 24px rgba(0,0,0,.6)",
        }}
      >
        <span
          className={`block shrink-0 overflow-hidden rounded-full ${lg ? "h-[105px] w-[87px]" : "h-[92px] w-[76px]"}`}
          style={{ boxShadow: "0 0 0 4px #6A6A72, 0 0 0 6px rgba(255,255,255,.18), inset 0 2px 6px rgba(0,0,0,.6)" }}
        >
          {photo ? (
            <Photo photo={photo} className="h-full w-full" style={{ filter: "grayscale(1) brightness(.6) contrast(1.1)" }} />
          ) : (
            <span className="block h-full w-full bg-[#4A4A52]" />
          )}
        </span>
        <span className={`line-clamp-2 text-center font-titre uppercase leading-none tracking-[.04em] ${lg ? "text-[23px]" : "text-xl"}`} style={engrave}>
          {name}
        </span>
        <span className={`whitespace-nowrap font-label tracking-[.04em] ${lg ? "text-sm" : "text-[13px]"}`} style={engrave}>
          {birthDate?.slice(0, 4) ?? "?"} – {deathDate.slice(0, 4)}
        </span>
        <span className={`font-script ${lg ? "text-[17px]" : "text-[15px]"}`} style={engrave}>
          {age === null ? "Âge inconnu" : `${age} ans`}
        </span>
      </div>
      <div className={lg ? "h-4 w-[266px]" : "h-3.5 w-[232px]"} style={{ background: "linear-gradient(#5E5E66, #3E3E46)", boxShadow: "0 6px 12px rgba(0,0,0,.6)" }} />
    </div>
  );
}

export interface DeadView {
  name: string;
  photo: string | null;
  /** null : naissance inconnue (mort absent de la base). */
  birthDate: string | null;
  deathDate: string;
  age: number | null;
  description: string | null;
  pickers: PlayerChip[];
  pickCount?: number;
  eventId: string | null;
  /** Absent de la base : pas de page du décès, mais une page Wikipédia. */
  wiki?: string;
}

/** Contenu du panneau d'un mort, détail du décès compris : même fiche depuis un carton et depuis le Hall of Fame. */
export function DeadPanelContent({ d, actions }: { d: DeadView; actions?: ReactNode }) {
  const tomb = { name: d.name, photo: d.photo, birthDate: d.birthDate, deathDate: d.deathDate, age: d.age };
  return (
    <div className="flex flex-col gap-3.5 pt-1 d:gap-[18px] d:pt-[18px]">
      <div className="d:hidden">
        <PierreTombale {...tomb} />
      </div>
      <div className="hidden d:block">
        <PierreTombale {...tomb} size="lg" />
      </div>
      {d.description && <p className="text-sm leading-[1.45] text-[#C9C3B6] d:text-[15px] d:leading-[1.55]">{d.description}</p>}
      <PickerChips pickers={d.pickers} count={d.pickCount} />
      {actions}
      {d.eventId && <DeathDetailBlock key={d.eventId} eventId={d.eventId} name={d.name} />}
      {d.wiki && (
        <a href={d.wiki} target="_blank" rel="noreferrer" className="btn btn-contour w-full">
          Voir sur Wikipédia
        </a>
      )}
    </div>
  );
}

/** Contenu du panneau candidat (vivant ou décédé). `actions` : boutons propres à l'écran (Ma liste…). */
export function CandidatePanelContent({ c, actions, hidePickers = false }: { c: CandidateView; actions?: ReactNode; hidePickers?: boolean }) {
  if (c.dead) {
    return (
      <DeadPanelContent
        d={{ name: c.name, photo: c.photo, birthDate: c.birthDate, deathDate: c.dead.date, age: c.age, description: c.description, pickers: hidePickers ? [] : c.pickers, pickCount: hidePickers ? 0 : c.pickCount, eventId: c.dead.eventId }}
        actions={actions}
      />
    );
  }
  const identity = [birthLong(c.birthDate, c.sex), countries(c.countries)].filter(Boolean).join(" · ");
  return (
    <div className="flex flex-col gap-3.5 d:gap-[18px]">
      <div className="flex items-center gap-3.5 pr-10 d:pt-3">
        <Stele photo={c.photo} name={c.name} w={72} h={84} />
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="font-titre text-2xl uppercase leading-none d:text-[28px]">{c.name}</span>
          {c.categoryName && <span className="font-label text-[13px] uppercase tracking-[.06em] text-gris">{c.categoryName}</span>}
          <span className="text-[13px] text-gris">{identity}</span>
        </span>
      </div>
      <div className="flex gap-1.5">
        {[
          ["Âge", `${c.age} ans`, ""],
          ["Mult.", fmtMult(c.multiplier), ""],
          ["Pts pot.", fmtPts(c.potential), "text-rose"],
        ].map(([k, v, cls]) => (
          <div key={k} className="glass flex flex-1 flex-col items-center gap-0.5 px-1 py-2">
            <span className="font-label text-[13px] uppercase tracking-[.06em] text-gris">{k}</span>
            <span className={`font-titre text-2xl uppercase leading-[1.05] ${cls}`}>{v}</span>
          </div>
        ))}
      </div>
      {c.description && <p className="text-sm leading-[1.45] text-[#C9C3B6] d:text-[15px] d:leading-[1.55]">{c.description}</p>}
      {!hidePickers && <PickerChips pickers={c.pickers} count={c.pickCount} />}
      {actions}
    </div>
  );
}
