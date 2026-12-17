"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { recalculate } from "@/app/(jeu)/admin/actions";

/** Recalcule les points quand une date est passée (vote Cheh fermé, 31 octobre, 25 décembre, fin de partie) ou que le barème a changé. */
export function AutoRecalc() {
  const router = useRouter();
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    recalculate().then((res) => res?.ok && router.refresh());
  }, [router]);
  return null;
}
