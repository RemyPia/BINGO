// Squelette affiché tout de suite à chaque changement d'écran, pendant que le serveur charge les données.
// La navigation (barre du haut / menu latéral) reste en place : seul le contenu est remplacé.
export default function Loading() {
  return (
    <main aria-busy="true" aria-label="Chargement" className="d:px-12 d:pt-8">
      <div className="mx-auto flex w-full flex-col gap-[7px] px-5 pt-6 d:max-w-[1120px] d:gap-6 d:px-0 d:pt-0">
        <div className="squelette mb-2 h-9 w-40 d:h-[54px] d:w-64" />
        <div className="squelette h-[52px] d:h-[92px]" />
        <div className="squelette h-11" />
        <div className="squelette h-[340px] d:h-[460px]" />
      </div>
    </main>
  );
}
