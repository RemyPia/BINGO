"use client";

import { useState, useTransition } from "react";
import { sendNotification } from "./actions";
import { MESSAGE_MAX, type Audience } from "./options";

export interface NotifPlayer {
  id: string;
  label: string;
}

const players = (n: number) => `${n} joueur${n > 1 ? "s" : ""}`;

export function SendForm({ list, notSubmitted }: { list: NotifPlayer[]; notSubmitted: number }) {
  const [audience, setAudience] = useState<Audience>("all");
  const [userId, setUserId] = useState("");
  const [message, setMessage] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [result, setResult] = useState<{ error?: string; ok?: string }>({});
  const [pending, start] = useTransition();

  const target = list.find((p) => p.id === userId);
  const count = audience === "all" ? list.length : audience === "not_submitted" ? notSubmitted : target ? 1 : 0;
  const ready = message.trim().length > 0 && count > 0;
  const choices: { value: Audience; label: string; detail: string }[] = [
    { value: "all", label: "Tout le monde", detail: players(list.length) },
    { value: "not_submitted", label: "Liste pas encore soumise", detail: players(notSubmitted) },
    { value: "player", label: "Un joueur", detail: "" },
  ];

  const send = () =>
    start(async () => {
      const res = await sendNotification(audience, message, userId || null);
      setConfirming(false);
      if (res.error) {
        setResult({ error: res.error });
        return;
      }
      setResult({ ok: `Envoyé à ${players(res.sent ?? 0)}.` });
      setMessage("");
    });

  return (
    <div className="glass flex flex-col gap-4 px-3.5 py-3.5 d:px-6 d:py-5">
      <fieldset disabled={confirming || pending} className="flex flex-col gap-4">
        <div role="radiogroup" aria-label="Destinataires" className="flex flex-col">
          <span className="mb-1 font-label text-sm uppercase tracking-[.08em]">Pour qui</span>
          {choices.map((c) => (
            <label key={c.value} className="ligne flex min-h-12 cursor-pointer items-center gap-3 text-[15px]">
              <input
                type="radio"
                name="audience"
                value={c.value}
                checked={audience === c.value}
                onChange={() => {
                  setAudience(c.value);
                  setResult({});
                }}
                className="h-5 w-5 shrink-0 accent-acide"
              />
              <span className="flex-1">{c.label}</span>
              <span className="text-sm text-gris">{c.detail}</span>
            </label>
          ))}
        </div>
        {audience === "player" && (
          <label className="flex flex-col gap-1.5 font-label text-sm uppercase tracking-[.08em]">
            Joueur
            <select value={userId} onChange={(e) => setUserId(e.target.value)} className="champ normal-case tracking-normal">
              <option value="">Choisir un joueur</option>
              {list.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
        )}
        <label className="flex flex-col gap-1.5 font-label text-sm uppercase tracking-[.08em]">
          <span className="flex justify-between">
            Message
            <span className="text-gris">
              {message.length} / {MESSAGE_MAX}
            </span>
          </span>
          <textarea
            value={message}
            onChange={(e) => {
              setMessage(e.target.value);
              setResult({});
            }}
            maxLength={MESSAGE_MAX}
            rows={3}
            placeholder="Ex. : plus que 3 jours pour soumettre ta liste !"
            className="champ py-3 normal-case tracking-normal"
          />
        </label>
      </fieldset>
      {result.error && (
        <p role="alert" className="border border-rose bg-[rgba(255,63,164,.12)] px-3 py-2 text-sm">
          {result.error}
        </p>
      )}
      {result.ok && (
        <p role="status" className="border border-acide px-3 py-2 text-sm text-acide">
          {result.ok}
        </p>
      )}
      {confirming ? (
        <div className="flex flex-col gap-3">
          <p className="text-sm">
            Envoyer à <b className="font-bold">{audience === "player" ? target?.label : players(count)}</b> ? Une notif envoyée ne peut pas être reprise.
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            <button type="button" className="btn btn-contour" disabled={pending} onClick={() => setConfirming(false)}>
              Annuler
            </button>
            <button type="button" className="btn btn-acide" disabled={pending} onClick={send}>
              {pending ? "Envoi…" : "Confirmer"}
            </button>
          </div>
        </div>
      ) : (
        <button type="button" className="btn btn-acide" disabled={!ready} onClick={() => setConfirming(true)}>
          Envoyer
        </button>
      )}
    </div>
  );
}
