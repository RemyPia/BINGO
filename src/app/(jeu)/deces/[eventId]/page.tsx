import { notFound } from "next/navigation";
import { PickerChips, PierreTombale } from "@/components/candidate-panel";
import { ChehVote } from "@/components/cheh-vote";
import { DeathLines, DeathTags } from "@/components/death-detail";
import { Body, Page, ScreenHeader } from "@/components/screen-header";
import { ageAt } from "@/lib/carton-types";
import { getDeath } from "@/lib/deces";

export default async function DecesPage(props: PageProps<"/deces/[eventId]">) {
  const { eventId } = await props.params;
  const death = await getDeath(eventId);
  if (!death) notFound();
  const { person, deathDate, pickers, detail } = death;

  const tomb = (
    <section className="flex flex-col items-center gap-3.5 d:gap-6">
      <div className="d:hidden">
        <PierreTombale name={person.display_name} photo={person.photo_path} birthDate={person.birth_date} deathDate={deathDate} age={ageAt(person.birth_date, deathDate)} />
      </div>
      <div className="hidden d:block">
        <div className="origin-top scale-[1.17]">
          <PierreTombale name={person.display_name} photo={person.photo_path} birthDate={person.birth_date} deathDate={deathDate} age={ageAt(person.birth_date, deathDate)} size="lg" />
        </div>
        <div className="h-12" />
      </div>
      <DeathTags tags={detail.tags} />
      {person.description && <p className="text-center text-sm text-[#C9C3B6]">{person.description}</p>}
    </section>
  );

  return (
    <Page>
      <ScreenHeader title="Décès" back="/hall-of-fame" backLabel="Hall of Fame" />
      <Body className="gap-3.5 d:gap-6">
        <div className="flex flex-col gap-3.5 d:grid d:grid-cols-[440px_minmax(0,1fr)] d:items-start d:gap-7">
          <div className="flex flex-col gap-3.5 d:gap-[30px]">
            {tomb}
            <PickerChips pickers={pickers} />
            {detail.cheh && <ChehVote eventId={eventId} name={person.display_name} {...detail.cheh} />}
          </div>
          <section className="flex flex-col gap-2 d:glass d:gap-0">
            <h2 className="titre d:px-4 d:pb-2 d:pt-[18px] d:text-[22px]">Points par joueur</h2>
            <div className="glass d:border-0 d:bg-transparent">
              {detail.lines.length === 0 && <p className="px-3 py-3 text-sm text-gris">Les points apparaîtront au prochain calcul.</p>}
              <DeathLines lines={detail.lines} />
            </div>
          </section>
        </div>
      </Body>
    </Page>
  );
}
