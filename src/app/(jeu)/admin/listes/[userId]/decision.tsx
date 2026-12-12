"use client";

import { useActionState, useTransition } from "react";
import { decideList, setAward } from "../actions";

export function DecisionForm({ userId }: { userId: string }) {
  const [state, action, pending] = useActionState(decideList, undefined);
  return (
    <form action={action} className="flex flex-col gap-3">
      <input type="hidden" name="user_id" value={userId} />
      <label className="flex flex-col gap-1.5">
        <span className="label">Motif en cas de refus</span>
        <textarea name="reason" rows={3} className="champ py-3" />
      </label>
      {state?.error && (
        <p role="alert" className="border border-rose bg-[rgba(255,63,164,.12)] px-3 py-2 text-sm">
          {state.error}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2.5">
        <button type="submit" name="decision" value="refuse" className="btn bg-[rgba(255,63,164,.14)] text-rose" disabled={pending}>
          Refuser
        </button>
        <button type="submit" name="decision" value="validate" className="btn btn-acide" disabled={pending}>
          Valider
        </button>
      </div>
    </form>
  );
}

export function AwardToggle({ userId, code, label, points, awarded }: { userId: string; code: string; label: string; points: number; awarded: boolean }) {
  const [pending, start] = useTransition();
  return (
    <li className="ligne flex items-center gap-2.5 px-3.5 py-2 text-sm">
      <span aria-hidden="true" className={`font-bold ${awarded ? "text-acide" : "text-gris"}`}>{awarded ? "✓" : "?"}</span>
      <span className="flex-1">
        {label} <span className="text-gris">(à juger)</span>
      </span>
      <button
        type="button"
        disabled={pending}
        onClick={() => start(() => setAward(userId, code, !awarded))}
        className={`tag min-h-9 border px-2.5 ${awarded ? "border-acide bg-acide text-[#0b1405]" : "border-acide text-acide"}`}
      >
        {awarded ? `+${String(points).replace(".", ",")} accordé` : "Accorder"}
      </button>
    </li>
  );
}
