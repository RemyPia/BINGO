"use client";

import { createContext, useActionState, useContext, type ReactNode } from "react";
import { PinInput } from "@/components/pin-input";
import type { FormState } from "./actions";

const label = "flex flex-col gap-1.5 font-label text-sm uppercase tracking-[.08em]";

/** Saisie précédente : après une erreur, on ne retape que le code. */
const Values = createContext<Record<string, string>>({});

/** Formulaire d'accès : champs, message d'erreur, bouton principal. */
export function AuthForm({
  action,
  submit,
  children,
}: {
  action: (state: FormState, form: FormData) => Promise<FormState>;
  submit: string;
  children: ReactNode;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <form action={formAction} className="flex flex-col gap-4">
      <Values value={state?.values ?? {}}>{children}</Values>
      {state?.error && (
        <p role="alert" className="border border-rose bg-[rgba(255,63,164,.12)] px-3 py-2 text-sm">
          {state.error}
        </p>
      )}
      <button type="submit" className="btn btn-rose" disabled={pending}>
        {pending ? "…" : submit}
      </button>
    </form>
  );
}

export function Field({
  label: text,
  name,
  type = "text",
  autoComplete,
  placeholder,
  max,
  maxLength,
}: {
  label: string;
  name: string;
  type?: string;
  autoComplete?: string;
  placeholder?: string;
  max?: string;
  maxLength?: number;
}) {
  const values = useContext(Values);
  return (
    <label className={label}>
      {text}
      <input
        name={name}
        type={type}
        autoComplete={autoComplete}
        placeholder={placeholder}
        max={max}
        maxLength={maxLength}
        defaultValue={values[name]}
        required
        className="champ normal-case tracking-normal"
      />
    </label>
  );
}

export function PinField({ label: text, visible }: { label: string; visible?: boolean }) {
  return (
    <label className={label}>
      {text}
      <PinInput name="pin" visible={visible} />
    </label>
  );
}

const ROLES = [
  { value: "user", label: "Joueur", on: "has-[:checked]:border-rose has-[:checked]:bg-rose has-[:checked]:text-[#160611]" },
  { value: "admin", label: "Admin", on: "has-[:checked]:border-acide has-[:checked]:bg-acide has-[:checked]:text-[#0b1405]" },
];

/** Mode démo : on choisit d'être joueur ou admin. */
export function RoleField() {
  const values = useContext(Values);
  const selected = values.role ?? "user";
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 font-label text-sm uppercase tracking-[.08em]">Rôle</legend>
      <div className="grid grid-cols-2 gap-2.5">
        {ROLES.map((r) => (
          <label
            key={r.value}
            className={`btn cursor-pointer border-2 border-[rgba(120,140,220,.4)] bg-[rgba(8,11,32,.62)] text-os ${r.on} has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-rose`}
          >
            <input type="radio" name="role" value={r.value} defaultChecked={selected === r.value} className="sr-only" />
            {r.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
