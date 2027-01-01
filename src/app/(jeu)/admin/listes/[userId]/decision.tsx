"use client";

import { useActionState, useOptimistic, useState, useTransition } from "react";
import { decideList, setAward, setMalus } from "../actions";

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

/** Case d'un malus de liste (Reboot, Liste en retard), enregistrée dès qu'on la touche (liste à valider ou déjà validée). */
export function MalusCheck({ userId, code, label, hint, points, checked }: { userId: string; code: string; label: string; hint: string; points: number; checked: boolean }) {
  const [pending, start] = useTransition();
  const [on, setOn] = useOptimistic(checked);
  const [error, setError] = useState<string>();
  const toggle = (next: boolean) =>
    start(async () => {
      setOn(next);
      setError((await setMalus(userId, code, next)).error);
    });
  return (
    <div className="flex flex-col gap-2">
      <label className={`flex min-h-14 cursor-pointer items-center gap-3.5 border px-3.5 py-2.5 d:px-6 d:py-4 ${on ? "border-rose bg-rose text-[#160611]" : "border-[rgba(120,140,220,.25)] bg-[rgba(8,11,32,.62)] hover:bg-[rgba(40,50,110,.7)]"}`}>
        <input type="checkbox" checked={on} disabled={pending} onChange={(e) => toggle(e.target.checked)} className="h-6 w-6 shrink-0 accent-[#160611]" />
        <span className="min-w-0 flex-1">
          <span className="titre block d:text-[22px]">{label}</span>
          <span className={`block text-[13px] d:text-sm ${on ? "" : "text-gris"}`}>{hint}</span>
        </span>
        <span className="shrink-0 font-titre text-xl d:text-[28px]">{String(points).replace("-", "−").replace(".", ",")} PTS</span>
      </label>
      {error && (
        <p role="alert" className="border border-rose bg-[rgba(255,63,164,.12)] px-3 py-2 text-sm">
          {error}
        </p>
      )}
    </div>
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
