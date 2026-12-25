import { useTranslations } from "next-intl";
import type { ScenarioImportItem } from "@skald/sheet-sdk/modules/scenarios/domain/import-package";
import { ScenarioImageView } from "@skald/sheet-sdk/modules/scenarios/ui/reader/blocks";
import type { Locale } from "../systems";

type Item<K extends ScenarioImportItem["kind"]> = Extract<ScenarioImportItem, { kind: K }>;

/** What the GM finds in an encounter, a deck or a roll table. Pictures need the reader's context around it. */
export function Material({ item, locale }: { item: Item<"encounter"> | Item<"deck"> | Item<"roll-table">; locale: Locale }) {
  if (item.kind === "encounter") return <Encounter item={item} locale={locale} />;
  return item.kind === "deck" ? <Deck item={item} locale={locale} /> : <RollTable item={item} locale={locale} />;
}

function Encounter({ item, locale }: { item: Item<"encounter">; locale: Locale }) {
  const t = useTranslations("previewer.scenario");
  const text = item.locales[locale];
  return (
    <div className="space-y-1">
      <p>{t("publicTitle")} {text?.publicTitle ?? t("publicTitleDefault")}</p>
      {text?.gmNote && <p className="whitespace-pre-wrap text-muted-foreground">{text.gmNote}</p>}
      <ul className="list-disc ps-5">
        {item.participants.map((participant, index) => (
          <li key={index}>
            {participant.locales[locale]?.name} × {participant.count}
            {participant.hidden && <span className="text-muted-foreground"> · {t("hiddenParticipant")}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Deck({ item, locale }: { item: Item<"deck">; locale: Locale }) {
  return (
    <ul className="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {item.cards.map((card) => {
        const text = card.locales[locale];
        return (
          <li key={card.id} className="min-w-0 rounded-md border p-2">
            {card.image && <ScenarioImageView name={card.image} alt={text?.title ?? card.id} />}
            <strong className="block [overflow-wrap:anywhere]">{text?.title}</strong>
            {text?.explanation && <p className="whitespace-pre-wrap text-muted-foreground">{text.explanation}</p>}
          </li>
        );
      })}
    </ul>
  );
}

const dieName = (die: Item<"roll-table">["die"]) => (die.kind === "dN" ? `d${die.sides}` : die.kind);

function RollTable({ item, locale }: { item: Item<"roll-table">; locale: Locale }) {
  return (
    <div>
      <p className="font-medium">{dieName(item.die)}</p>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1">
        {item.rows.map((row) => (
          <div key={row.min} className="contents">
            <dt className="tabular-nums text-muted-foreground">{row.min === row.max ? row.min : `${row.min}–${row.max}`}</dt>
            <dd className="whitespace-pre-wrap">{row.value[locale]}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
