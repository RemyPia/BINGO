"use client";

import { useActionState, useState, useTransition } from "react";
import { grantAnonyme, revokeAnonyme } from "./actions";

export interface AnonymePlayer {
  id: string;
  label: string;
  candidates: { id: string; label: string }[];
}

export function AnonymeForm({ seasonId, players, min, max }: { seasonId: string; players: AnonymePlayer[]; min: string; max: string }) {
  const [state, action, pending] = useActionState(grantAnonyme, undefined);
  const [playerId, setPlayerId] = useState("");
  const player = players.find((p) => p.id === playerId);
  if (players.length === 0) return <p className="glass p-4 text-sm text-gris">Tous les joueurs ont déjà leur Anonyme mais pourtant, ou aucune liste n&apos;est validée.</p>;
  return (
    <form action={action} className="glass flex flex-col gap-3 px-3.5 py-3.5 d:px-6 d:py-5">
      <input type="hidden" name="season_id" value={seasonId} />
      <label className="flex flex-col gap-1.5 font-label text-sm uppercase tracking-[.08em]">
        Joueur
        <select value={playerId} onChange={(e) => setPlayerId(e.target.value)} className="champ normal-case tracking-normal">
          <option value="">Choisir un joueur</option>
          {players.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1.5 font-label text-sm uppercase tracking-[.08em]">
        Candidat homonyme
        <select key={playerId} name="selection_id" defaultValue="" disabled={!player} className="champ normal-case tracking-normal">
          <option value="">Choisir le candidat</option>
          {player?.candidates.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1.5 font-label text-sm uppercase tracking-[.08em]">
        Date du décès de l&apos;anonyme
        <input type="date" name="date" min={min} max={max} className="champ normal-case tracking-normal" />
      </label>
      <label className="flex flex-col gap-1.5 font-label text-sm uppercase tracking-[.08em]">
        Coupure de presse
        <input type="text" name="proof" placeholder="Lien ou référence de l'article" className="champ normal-case tracking-normal" />
      </label>
      {state?.error && (
        <p role="alert" className="border border-rose bg-[rgba(255,63,164,.12)] px-3 py-2 text-sm">
          {state.error}
        </p>
      )}
      {state?.ok && <p className="border border-acide px-3 py-2 text-sm text-acide">{state.ok}</p>}
      <button type="submit" className="btn btn-acide" disabled={pending}>
        Accorder
      </button>
    </form>
  );
}

export function RevokeButton({ seasonId, userId }: { seasonId: string; userId: string }) {
  const [pending, start] = useTransition();
  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        if (confirm("Retirer ces points ?")) start(() => revokeAnonyme(seasonId, userId));
      }}
      className="btn btn-contour min-h-9 px-2.5 text-sm"
    >
      Retirer
    </button>
  );
}
