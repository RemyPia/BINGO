/** Saisie d'un code à 4 chiffres : clavier numérique sur mobile. Masqué, sauf quand on en choisit un nouveau. */
export function PinInput({ name, visible = false }: { name: string; visible?: boolean }) {
  return (
    <input
      name={name}
      type={visible ? "text" : "password"}
      inputMode="numeric"
      pattern="[0-9]{4}"
      maxLength={4}
      title="4 chiffres"
      placeholder={visible ? "4 chiffres" : "••••"}
      autoComplete={visible ? "off" : "current-password"}
      required
      className="champ normal-case tracking-[.3em] placeholder:tracking-normal"
    />
  );
}
