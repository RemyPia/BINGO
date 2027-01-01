"use client";

const MAX = 500;

/** Dernière étape avant l'envoi : un message facultatif aux admins, surtout pour les bonus qu'ils jugent eux-mêmes. */
export function SubmitPanel({
  value,
  onChange,
  late,
  bonuses,
  error,
  pending,
  onSubmit,
}: {
  value: string;
  onChange: (v: string) => void;
  /** Points perdus pour une liste soumise après la clôture, 0 sinon. */
  late: number;
  /** Bonus décidés par un admin (Nepo baby, Méta Grosses Têtes…), rappelés au-dessus du message. */
  bonuses: string[];
  error: string | null;
  pending: boolean;
  onSubmit: () => void;
}) {
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <h2 className="titre pr-10 d:text-[22px]">Soumettre ma liste</h2>
      {late > 0 && <p className="text-sm text-rose">Liste en retard : −{late} points.</p>}
      {bonuses.length > 0 && (
        <p className="text-sm text-gris">
          Bonus jugés par un admin : {new Intl.ListFormat("fr").format(bonuses)}. Signale ceux que tu vises.
        </p>
      )}
      <label className="flex flex-col gap-1.5">
        <span className="font-label text-sm uppercase tracking-[.08em]">Message aux admins (facultatif)</span>
        <textarea rows={5} maxLength={MAX} value={value} disabled={pending} onChange={(e) => onChange(e.target.value)} className="champ py-3" />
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
