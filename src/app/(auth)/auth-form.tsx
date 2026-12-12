"use client";

import { useActionState, type ReactNode } from "react";
import type { FormState } from "./actions";

/** Formulaire d'authentification : champs, message d'erreur ou de succès, bouton principal. */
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
      {children}
      {state?.error && (
        <p role="alert" className="border border-rose bg-[rgba(255,63,164,.12)] px-3 py-2 text-sm">
          {state.error}
        </p>
      )}
      {state?.ok && (
        <p role="status" className="border border-acide bg-[rgba(108,255,79,.1)] px-3 py-2 text-sm">
          {state.ok}
        </p>
      )}
      <button type="submit" className="btn btn-rose" disabled={pending}>
        {pending ? "…" : submit}
      </button>
    </form>
  );
}

export function Field({
  label,
  name,
  type = "text",
  autoComplete,
  placeholder,
  max,
}: {
  label: string;
  name: string;
  type?: string;
  autoComplete?: string;
  placeholder?: string;
  max?: string;
}) {
  return (
    <label className="flex flex-col gap-1.5 font-label text-sm uppercase tracking-[.08em]">
      {label}
      <input name={name} type={type} autoComplete={autoComplete} placeholder={placeholder} max={max} required className="champ normal-case tracking-normal" />
    </label>
  );
}
