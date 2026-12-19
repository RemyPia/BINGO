export type PaysOption = { code: string; name: string };

/** La liste des pays en français, à poser une seule fois par formulaire. */
export function PaysListe({ id, options }: { id: string; options: PaysOption[] }) {
  return (
    <datalist id={id}>
      {options.map((c) => (
        <option key={c.code} value={c.name} />
      ))}
    </datalist>
  );
}

/** Champ Pays : nom en toutes lettres avec suggestions (« France », « États-Unis »…), converti en code ISO côté serveur. */
export function PaysInput({
  name,
  list,
  options,
  defaultCode,
  required,
  placeholder = "France",
}: {
  name: string;
  list: string;
  options: PaysOption[];
  defaultCode?: string;
  required?: boolean;
  placeholder?: string;
}) {
  const initial = defaultCode ? (options.find((o) => o.code === defaultCode)?.name ?? defaultCode) : "";
  return <input name={name} list={list} required={required} defaultValue={initial} placeholder={placeholder} className="champ normal-case tracking-normal" autoComplete="off" />;
}
