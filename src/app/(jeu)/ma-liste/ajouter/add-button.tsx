"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { addCandidate } from "../actions";

export function AddButton({ personalityId, replace }: { personalityId: string; replace?: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        className="btn btn-rose min-h-10 px-3 text-sm"
        disabled={pending}
        onClick={() =>
          start(async () => {
            const res = await addCandidate(personalityId, replace);
            if (res.error) setError(res.error);
            else if (replace) router.push("/ma-liste");
            else router.refresh();
          })
        }
      >
        {pending ? "…" : "Ajouter"}
      </button>
      {error && (
        <span role="alert" className="max-w-[120px] text-right text-[11px] text-rose">
          {error}
        </span>
      )}
    </div>
  );
}
