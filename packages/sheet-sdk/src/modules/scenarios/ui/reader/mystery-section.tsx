"use client";

/**
 * The reader's 案件 section (ADR 0026 §劇本裡的案件): each mystery the scenario carries, with its
 * complexity, questions, the clue list a GM may copy to the table, and the GM's reading text. At a
 * table, a GM runner gets 「加入案件牆」 from the host; Scenarios never reaches the table itself.
 */
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { ToneChip } from "@skald/sheet-sdk/components/session-kit/badges";
import { Badge } from "@skald/sheet-sdk/components/ui/badge";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import { DEFAULT_CLUE_GROUP, type ScenarioMystery } from "../../domain/mysteries/document";
import { FlowBlocks, ScenarioImageView } from "./blocks";
import { ScenarioHeading } from "./heading";
import { mysteriesAnchor, mysteryAnchor } from "./reader-text";

export interface MysterySectionProps {
  /** The scenario's mysteries in the locale being read, in scenario order. */
  mysteries: readonly ScenarioMystery[];
  /** The host's 「加入案件牆」 with the mystery's id; absent outside a table or for a reader who may not add. */
  onAddMystery?: (mysteryId: string) => Promise<unknown> | void;
}

export function MysterySection({ mysteries, onAddMystery }: MysterySectionProps) {
  const t = useTranslations("scenarios.reader.mysteries");
  if (mysteries.length === 0) return null;
  return (
    <section aria-labelledby={mysteriesAnchor()} className="mb-10">
      <ScenarioHeading depth={1} id={mysteriesAnchor()} tabIndex={-1} className="mb-3 scroll-mt-28 text-xl font-bold focus:outline-none">
        {t("heading")}
      </ScenarioHeading>
      {mysteries.map((mystery) => <MysteryEntry key={mystery.id} mystery={mystery} onAdd={onAddMystery} />)}
    </section>
  );
}

function MysteryEntry({ mystery, onAdd }: { mystery: ScenarioMystery; onAdd?: MysterySectionProps["onAddMystery"] }) {
  const t = useTranslations("scenarios.reader.mysteries");
  const [pending, setPending] = useState(false);
  const add = async () => {
    if (!onAdd || pending) return;
    setPending(true);
    try {
      await onAdd(mystery.id);
    } finally {
      setPending(false);
    }
  };
  return (
    <section aria-labelledby={mysteryAnchor(mystery.id)} className="mt-8">
      <div className="mb-2 flex flex-wrap items-center gap-2">
        <ScenarioHeading depth={2} id={mysteryAnchor(mystery.id)} tabIndex={-1} className="scroll-mt-28 text-lg font-semibold focus:outline-none">
          {mystery.title}
        </ScenarioHeading>
        {mystery.complexity !== null && <ToneChip tone="neutral">{t("complexity", { n: mystery.complexity })}</ToneChip>}
        {onAdd && (
          <Button size="sm" className="ms-auto" disabled={pending} aria-busy={pending || undefined} onClick={() => void add()}>
            <Plus className="size-4" aria-hidden />
            {pending ? t("adding") : t("add")}
          </Button>
        )}
      </div>
      {mystery.questions.length > 0 && (
        <>
          <ScenarioHeading depth={3} className="mt-4 mb-1 text-sm font-semibold">{t("questions")}</ScenarioHeading>
          <ol className="ms-5 list-decimal space-y-1 text-sm">
            {mystery.questions.map((question) => (
              <li key={question.key}>
                <span>{question.title}</span>
                {" "}
                <ToneChip tone="neutral">{t("complexity", { n: question.complexity })}</ToneChip>
              </li>
            ))}
          </ol>
        </>
      )}
      <ScenarioHeading depth={3} className="mt-4 mb-1 text-sm font-semibold">{t("clues", { n: mystery.clues.length })}</ScenarioHeading>
      <ol className="space-y-2">
        {mystery.clues.map((clue) => (
          <li key={clue.key} className="bg-card rounded-md border p-3 text-sm">
            <p className="flex flex-wrap items-center gap-2 font-medium">
              <span>{clue.title}</span>
              {clue.group !== DEFAULT_CLUE_GROUP && <Badge variant="outline">{clue.group}</Badge>}
            </p>
            {clue.detail && <p className="text-muted-foreground mt-1">{clue.detail}</p>}
            {clue.image && <ScenarioImageView name={clue.image} alt={clue.title} />}
          </li>
        ))}
      </ol>
      <div data-reading-blocks><FlowBlocks blocks={mystery.blocks} /></div>
    </section>
  );
}
