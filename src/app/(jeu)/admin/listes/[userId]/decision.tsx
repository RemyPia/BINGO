"use client";

import { useActionState, useTransition } from "react";
import { decideList, setAward } from "../actions";

export function DecisionForm({ userId }: { userId: string }) {
  const [state, action, pending] = useActionState(decideList, undefined);
  return (
    <form action={action} className="flex flex-col gap-3 d:glass d:gap-4 d:px-6 d:pb-6 d:pt-[22px]">
      <input type="hidden" name="user_id" value={userId} />
      <label className="flex flex-col gap-1.5 font-label text-sm uppercase tracking-[.08em]">
        Motif en cas de refus
        <textarea name="reason" rows={3} placeholder="Explique au joueur ce qu'il doit corriger" className="champ py-3 normal-case tracking-normal" />
      </label>
      {state?.error && (
        <p role="alert" className="border border-rose bg-[rgba(255,63,164,.12)] px-3 py-2 text-sm">
          {state.error}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2.5 d:flex d:justify-end">
        <button type="submit" name="decision" value="refuse" className="btn btn-contour d:border-[rgba(255,63,164,.6)] d:text-[#FF8FC8]" disabled={pending}>
          Refuser
        </button>
        <button type="submit" name="decision" value="validate" className="btn btn-acide" disabled={pending}>
          Valider
        </button>
      </div>
    </form>
  );
}

export function AwardToggle({ userId, code, label, hint, points, awarded }: { userId: string; code: string; label: string; hint: string | null; points: number; awarded: boolean }) {
  const [pending, start] = useTransition();
  return (
    <li className="flex items-center gap-2.5 text-sm d:border d:border-dashed d:border-jaune d:px-3.5 d:py-2.5 d:text-[15px]">
      <span aria-hidden="true" className={`font-bold ${awarded ? "text-acide" : "text-gris"}`}>{awarded ? "✓" : "?"}</span>
      <span className="min-w-0 flex-1">
        {label}
        {hint && <span className="block text-xs leading-tight text-gris d:text-[13px]">{hint}</span>}
      </span>
      <button
        type="button"
        disabled={pending}
        onClick={() => start(() => setAward(userId, code, !awarded))}
        className={`btn min-h-9 px-2.5 text-sm d:min-h-10 d:px-4 d:text-lg ${awarded ? "border border-acide text-acide" : "btn-acide"}`}
      >
        {awarded ? `+${String(points).replace(".", ",")} accordé ✓` : "Accorder"}
      </button>
    </li>
  );
}
