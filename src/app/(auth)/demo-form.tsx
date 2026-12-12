"use client";

import { useActionState, useState } from "react";
import { demoLogin } from "./actions";

const ROLES = [
  { value: "user", label: "Joueur" },
  { value: "admin", label: "Admin" },
] as const;

/** Entrée du mode démo : un pseudo, un rôle, et on joue. */
export function DemoForm() {
  const [state, formAction, pending] = useActionState(demoLogin, undefined);
  const [role, setRole] = useState<"user" | "admin">("user");
  return (
    <form action={formAction} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1.5 font-label text-sm uppercase tracking-[.08em]">
        Pseudo
        <input
          name="pseudo"
          autoComplete="nickname"
          required
          minLength={2}
          maxLength={28}
          className="champ normal-case tracking-normal"
        />
      </label>
      <label className="flex flex-col gap-1.5 font-label text-sm uppercase tracking-[.08em]">
        Date d&apos;anniversaire
        <input
          name="birth_date"
          type="date"
          autoComplete="bday"
          required
          min="1900-01-01"
          max={new Date().toISOString().slice(0, 10)}
          className="champ normal-case tracking-normal"
        />
      </label>
      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 font-label text-sm uppercase tracking-[.08em]">Rôle</legend>
        <div className="grid grid-cols-2 gap-2.5">
          {ROLES.map((r) => {
            const active = role === r.value;
            const admin = r.value === "admin";
            return (
              <label
                key={r.value}
                className={`btn cursor-pointer border-2 ${
                  active
                    ? admin
                      ? "border-acide bg-acide text-[#0b1405]"
                      : "border-rose bg-rose text-[#160611]"
                    : "border-[rgba(120,140,220,.4)] bg-[rgba(8,11,32,.62)] text-os"
                } has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-rose`}
              >
                <input
                  type="radio"
                  name="role"
                  value={r.value}
                  checked={active}
                  onChange={() => setRole(r.value)}
                  className="sr-only"
                />
                {r.label}
              </label>
            );
          })}
        </div>
      </fieldset>
      {state?.error && (
        <p role="alert" className="border border-rose bg-[rgba(255,63,164,.12)] px-3 py-2 text-sm">
          {state.error}
        </p>
      )}
      <button type="submit" className="btn btn-rose" disabled={pending}>
        {pending ? "…" : "Entrer"}
      </button>
    </form>
  );
}
