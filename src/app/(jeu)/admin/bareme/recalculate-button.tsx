"use client";

import { useActionState } from "react";
import { recalculate } from "../actions";

export function RecalculateButton() {
  const [state, action, pending] = useActionState(recalculate, undefined);
  return (
    <form action={action} className="flex flex-col gap-2">
      <button type="submit" className="btn btn-acide" disabled={pending}>
        {pending ? "Calcul…" : "Recalculer les points"}
      </button>
      {state?.error && <p role="alert" className="text-sm text-rose">{state.error}</p>}
      {state?.ok && <p role="status" className="text-sm text-acide">{state.ok}</p>}
    </form>
  );
}
