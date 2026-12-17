"use client";

import { useRef } from "react";

const MAX = 500;

/** Dernière étape avant l'envoi : un message facultatif aux admins, surtout pour les bonus qu'ils jugent eux-mêmes. */
export function SubmitPanel({
  value,
  onChange,
  bonuses,
  error,
  pending,
  onSubmit,
}: {
  value: string;
  onChange: (v: string) => void;
  /** Bonus décidés par un admin (Nepo baby, Méta Grosses Têtes…) : un tap commence la ligne. */
  bonuses: string[];
  error: string | null;
  pending: boolean;
  onSubmit: () => void;
}) {
  const field = useRef<HTMLTextAreaElement>(null);
  const has = (label: string) => value.includes(`${label} :`);
  const add = (label: string) => {
    if (!has(label)) {
      const next = `${value.trimEnd()}${value.trim() ? "\n" : ""}${label} : `;
      if (next.length > MAX) return;
      onChange(next);
    }
    // Après le rendu : le curseur se place en fin de message
    requestAnimationFrame(() => {
      const el = field.current;
      el?.focus();
      el?.setSelectionRange(el.value.length, el.value.length);
    });
  };
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <h2 className="titre pr-10 d:text-[22px]">Soumettre ma liste</h2>
      {bonuses.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-sm text-gris">Ces bonus sont jugés par un admin. Signale ceux que tu vises :</p>
          <div className="flex flex-wrap gap-2">
            {bonuses.map((label) => (
              <button
                key={label}
                type="button"
                aria-pressed={has(label)}
                onClick={() => add(label)}
                className={`min-h-11 cursor-pointer border px-3 font-label text-[13px] uppercase tracking-[.06em] ${has(label) ? "border-rose bg-rose text-[#160611]" : "border-[rgba(120,140,220,.4)] hover:border-[rgba(120,140,220,.7)]"}`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}
      <label className="flex flex-col gap-1.5">
        <span className="font-label text-sm uppercase tracking-[.08em]">Message aux admins (facultatif)</span>
        <textarea ref={field} rows={5} maxLength={MAX} value={value} disabled={pending} onChange={(e) => onChange(e.target.value)} className="champ py-3" />
      </label>
      {error && (
        <p role="alert" className="border border-rose bg-[rgba(255,63,164,.12)] px-3 py-2 text-sm">
          {error}
        </p>
      )}
      <button type="submit" className="btn btn-rose w-full" disabled={pending}>
        Soumettre
      </button>
    </form>
  );
}
