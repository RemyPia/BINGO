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
