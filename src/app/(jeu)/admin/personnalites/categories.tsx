"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { saveCategory } from "./actions";

export function Categories({ categories }: { categories: { id: string; name: string; is_active: boolean }[] }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [err, setErr] = useState<string | null>(null);
  const [name, setName] = useState("");
  const run = (fn: () => Promise<{ error?: string }>) =>
    start(async () => {
      const r = await fn();
      setErr(r.error ?? null);
      if (!r.error) router.refresh();
    });
  return (
    <div className="flex flex-col gap-3.5 d:max-w-[640px]">
      <section className="glass">
        {categories.map((c) => (
          <form
            key={c.id}
            className="ligne flex min-h-[54px] items-center gap-3 px-4 py-1.5"
            onSubmit={(e) => {
              e.preventDefault();
              const v = String(new FormData(e.currentTarget).get("name"));
              run(() => saveCategory(c.id, v, c.is_active));
            }}
          >
            <input name="name" defaultValue={c.name} className="champ h-10 min-h-0 flex-1" aria-label="Nom de la catégorie" />
            <label className="flex items-center gap-2 text-xs text-gris">
              Active
              <input type="checkbox" className="interrupteur" checked={c.is_active} disabled={pending} onChange={(e) => run(() => saveCategory(c.id, c.name, e.target.checked))} />
            </label>
            <button type="submit" className="btn btn-contour min-h-10 px-3 text-sm" disabled={pending}>
              OK
            </button>
          </form>
        ))}
      </section>
      <form
        className="flex gap-2.5"
        onSubmit={(e) => {
          e.preventDefault();
          run(async () => {
            const r = await saveCategory(null, name, true);
            if (!r.error) setName("");
            return r;
          });
        }}
      >
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Nouvelle catégorie" className="champ flex-1" />
        <button type="submit" className="btn btn-acide" disabled={pending}>
          Ajouter
        </button>
      </form>
      {err && <p className="text-sm text-rose">{err}</p>}
    </div>
  );
}
