"use client";

import Link from "next/link";
import { useEffect, useState, useTransition, type ReactNode } from "react";
import { markAllRead } from "./actions";

export interface NotifItem {
  id: string;
  unread: boolean;
  href: string;
  tone: string;
  icon: ReactNode;
  text: ReactNode;
  meta: string;
}

function Row({ n, fresh }: { n: NotifItem; fresh: boolean }) {
  return (
    <Link href={n.href} className={`ligne ligne-lien flex min-h-[64px] items-center gap-3.5 px-3.5 py-2.5 d:min-h-[73px] d:px-4 ${fresh ? "bg-[rgba(255,63,164,.06)]" : ""}`}>
      <span aria-hidden="true" className={`flex h-10 w-10 shrink-0 items-center justify-center ${n.tone}`}>
        {n.icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm leading-[1.35] d:text-[15px]">{n.text}</span>
        <span className="block text-xs text-gris d:text-[13px]">{n.meta}</span>
      </span>
      {fresh && <span aria-label="Nouvelle" className="h-2.5 w-2.5 shrink-0 rounded-full bg-rose" />}
    </Link>
  );
}

/**
 * Ouvrir la page suffit à marquer les notifications comme lues : la pastille du menu disparaît.
 * Celles qui étaient nouvelles à l'ouverture restent sous « Nouvelles » jusqu'à la prochaine visite.
 * L'appel part du navigateur, pas du rendu serveur : un préchargement du lien ne doit rien marquer.
 */
export function NotifList({ items }: { items: NotifItem[] }) {
  const [newAtOpen] = useState(() => new Set(items.filter((n) => n.unread).map((n) => n.id)));
  const [, startTransition] = useTransition();
  const unreadKey = items
    .filter((n) => n.unread)
    .map((n) => n.id)
    .join();

  useEffect(() => {
    if (!unreadKey) return;
    startTransition(async () => {
      await markAllRead();
    });
  }, [unreadKey]);

  const isFresh = (n: NotifItem) => n.unread || newAtOpen.has(n.id);
  const groups = [
    { title: "Nouvelles", fresh: true, rows: items.filter(isFresh) },
    { title: "Plus tôt", fresh: false, rows: items.filter((n) => !isFresh(n)) },
  ];

  return groups
    .filter((g) => g.rows.length > 0)
    .map((g) => (
      <section key={g.title} className="flex flex-col gap-2 d:gap-3">
        <h2 className="titre">{g.title}</h2>
        <div className="glass">
          {g.rows.map((n) => (
            <Row key={n.id} n={n} fresh={g.fresh} />
          ))}
        </div>
      </section>
    ));
}
