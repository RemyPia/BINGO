"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { clearDemo, seedDemo } from "./demo-actions";

export function DemoButtons() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<string | null>(null);
  const go = (fn: () => Promise<string>) =>
    start(async () => {
      setMsg(await fn());
      router.refresh();
    });
  return (
    <div className="glass flex flex-col gap-2.5 p-3.5">
      <p className="text-sm text-gris">8 faux joueurs aux listes verrouillées, 11 décès déjà tombés dans leurs listes et le classement calculé.</p>
      <button type="button" className="btn btn-acide" disabled={pending} onClick={() => go(seedDemo)}>
        {pending ? "…" : "Créer les données de démo"}
      </button>
      <button type="button" className="btn btn-contour" disabled={pending} onClick={() => go(clearDemo)}>
        Effacer les données de démo
      </button>
      {msg && <p role="status" className="text-sm">{msg}</p>}
    </div>
  );
}
