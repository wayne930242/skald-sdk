"use client";

import { useCallback, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Dices } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import { Input } from "@skald/sheet-sdk/components/ui/input";
import { Textarea } from "@skald/sheet-sdk/components/ui/textarea";
import { copyListSeparator } from "@skald/sheet-sdk/i18n/copy-separators";
import { cn } from "@skald/sheet-sdk/lib/utils";
import { useSchemaData, useSchemaStatic } from "@skald/sheet-sdk/modules/character/ui/renderer/schema-context";
import { useSheetMode } from "@skald/sheet-sdk/modules/character/ui/renderer/sheet-mode";
import { useRollOptional } from "@skald/sheet-sdk/modules/rolls/ui/context/roll-context";
import { EntriesRenderer, type EntriesRenderContext } from "../../reference/entries-renderer";
import type { LocalizedBlock } from "../../reference/sources";
import { StatBlock } from "../../reference/stat-block";
import { useD20RollGesture } from "../../sheet/d20-roll-gesture";
import {
  ABILITIES,
  abilityRolls,
  applyDamage,
  applyHealing,
  armorClassOf,
  creatureHitPoints,
  creatureRollOf,
  DND_CREATURE_DATA_KEY,
  dndCreatureSchema,
  initiativeOf,
  MAX_NOTES,
  skillsOf,
  toggleCondition,
  type DndCreature,
} from "../domain/creature";
import { CreatureIntl, useCreatureNames, useCreatureRenderContext, useSrdCreature } from "./creature-intl";

type Data = Record<string, unknown>;

const CARD = "rounded-xl border border-border bg-card p-3 text-card-foreground";
const LABEL = "text-xs font-semibold uppercase tracking-wide text-muted-foreground";
const MUTED = "text-sm text-muted-foreground";
const ROLL = "inline-flex min-h-11 items-center justify-center gap-1 rounded-lg border border-border bg-muted/40 px-2.5 text-sm font-semibold tabular-nums transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default disabled:opacity-60 touch-manipulation select-none [-webkit-touch-callout:none] @3xl:min-h-9";
const D20 = "{{#d20[@mod]}}";

/** The conditions a card toggles: the SRD's, without Exhaustion's levels. */
export const CREATURE_CONDITIONS = [
  "blinded", "charmed", "deafened", "frightened", "grappled", "incapacitated", "invisible",
  "paralyzed", "petrified", "poisoned", "prone", "restrained", "stunned", "unconscious",
] as const;

const signed = (value: number) => (value >= 0 ? `+${value}` : `−${-value}`);

export interface DndCreatureViewProps {
  /** Resolves a link in the stat block (spells, conditions) for the sheet's reference dialog. */
  resolveRef?: (candidate: string) => string | null;
  onOpenRef?: (ref: string) => void;
}

/**
 * A D&D creature card: a GM's bestiary NPC on the D&D sheet. It tracks hit points,
 * temporary hit points and conditions, rolls checks, saves, initiative and the stat block's
 * attacks, damage and recharges, and shows the SRD stat block from the public corpus in the
 * reader's language. Who sees it is the table's sheet visibility, unchanged.
 */
export function DndCreatureView(props: DndCreatureViewProps) {
  return (
    <CreatureIntl>
      <CreatureCard {...props} />
    </CreatureIntl>
  );
}

/** One write path: the next card from the latest one, validated before it is written. */
function useCreatureWrite() {
  const { editable, setData, updateData, onBlur } = useSchemaStatic();
  const t = useTranslations("play.creature");
  const canWrite = editable && (!!updateData || !!setData);
  const write = useCallback(
    (change: (card: DndCreature) => DndCreature | null): boolean => {
      if (!canWrite) return false;
      let refused = false;
      const compute = (current: Data): Data | null => {
        const parsed = dndCreatureSchema.safeParse(current[DND_CREATURE_DATA_KEY]);
        if (!parsed.success) return null;
        const next = change(parsed.data);
        if (!next || next === parsed.data) return null;
        const checked = dndCreatureSchema.safeParse(next);
        if (!checked.success) {
          refused = true;
          return null;
        }
        return { [DND_CREATURE_DATA_KEY]: checked.data };
      };
      let written = false;
      if (updateData) {
        written = updateData(compute);
      } else if (setData) {
        setData((previous) => {
          const patch = compute(previous);
          written = !!patch;
          return patch ? { ...previous, ...patch } : previous;
        });
      }
      if (refused) toast.error(t("tooLong"));
      if (written) onBlur?.();
      return written;
    },
    [canWrite, updateData, setData, onBlur, t],
  );
  return { canWrite, write };
}

/** Rolls under the sheet's name through the shared roll path; a creature key, so no player follow-up fires. */
function useCreatureRolls() {
  const roll = useRollOptional();
  const t = useTranslations("play.creature");
  const busy = useRef(false);
  const run = useCallback(async (send: () => Promise<unknown>) => {
    if (!roll || busy.current) return null;
    busy.current = true;
    try {
      const result = await send();
      if (!result) toast.error(t("rollFailed"));
      return result;
    } catch {
      toast.error(t("rollFailed"));
      return null;
    } finally {
      busy.current = false;
    }
  }, [roll, t]);
  const d20 = useCallback((label: string, mod: number, rollKey: string, adv: number, transform?: (expression: string) => string, extra?: Record<string, number>) =>
    run(() => roll!.executeRoll({ expression: transform ? transform(D20) : D20 }, { mod }, label, { ...extra, adv }, { rollKey })), [roll, run]);
  const dice = useCallback((label: string, expression: string, rollKey: string) =>
    run(() => roll!.executeRoll({ expression }, {}, label, undefined, { rollKey })), [roll, run]);
  return { available: !!roll, d20, dice };
}

type Rolls = ReturnType<typeof useCreatureRolls>;

function CreatureCard({ resolveRef, onOpenRef }: DndCreatureViewProps) {
  const t = useTranslations("play.creature");
  const locale = useLocale();
  const data = useSchemaData() as Data;
  const editing = useSheetMode() === "edit";
  const { canWrite, write } = useCreatureWrite();
  const rolls = useCreatureRolls();
  const card = useMemo(() => {
    const parsed = dndCreatureSchema.safeParse(data[DND_CREATURE_DATA_KEY]);
    return parsed.success ? parsed.data : null;
  }, [data]);
  const entry = useSrdCreature(card?.source.ref, locale);
  const name = typeof data.name === "string" ? data.name : "";
  const nameOf = useCreatureNames();
  const renderRoll = useCallback<NonNullable<EntriesRenderContext["renderRoll"]>>((tag, args, text) => {
    const roll = creatureRollOf(tag, args);
    if (!roll || !rolls.available || editing) return text;
    return <TagRollButton roll={roll} text={text} rolls={rolls} />;
  }, [rolls, editing]);
  const render = useCreatureRenderContext({ resolveRef, onOpenRef, renderRoll });

  if (!card) {
    return <div className={CARD} role="status" data-dnd-creature-unavailable="invalid"><p className={MUTED}>{t("invalid")}</p></div>;
  }
  const meta = entry?.meta ?? {};
  const hp = creatureHitPoints(meta, card);
  const entryName = entry ? (entry.localizedName ?? entry.name) : "";
  return (
    <div className="@container shell-wrap min-w-0 space-y-2.5 pb-8 pt-2" data-dnd-creature-card={card.source.ref}>
      <section className={CARD} aria-label={t("title")}>
        <p className={LABEL}>{t("title")}</p>
        {name && <h2 className="font-display text-2xl leading-tight">{name}</h2>}
        {entry && <p className="text-sm font-medium" data-dnd-creature-source>{t("source", { name: entryName })}</p>}
        {entry === null && <p className={MUTED} role="status" data-dnd-creature-unavailable="entry">{t("unavailable", { ref: card.source.ref })}</p>}
        {entry === undefined && <p className={MUTED} role="status">{t("loading")}</p>}
      </section>

      <div className="grid min-w-0 items-start gap-2.5 @3xl:grid-cols-2">
        <HitPointsCard card={card} hp={hp} canWrite={canWrite} editing={editing} write={write} />
        {entry && (
          <section className={CARD} aria-label={t("ac")}>
            <dl className="grid grid-cols-3 gap-2">
              <div><dt className={LABEL}>{t("ac")}</dt><dd className="text-2xl font-bold tabular-nums" data-dnd-creature-ac>{armorClassOf(meta)}</dd></div>
              <div className="col-span-2"><dt className={LABEL}>{t("speed")}</dt><dd className="text-sm" data-dnd-creature-speed><SpeedText meta={meta} /></dd></div>
            </dl>
            <div className="mt-2">
              <D20Button label={t("rollInitiative")} mod={initiativeOf(meta)} rollKey="dnd-creature:initiative" rolls={rolls} disabled={editing}>
                {t("initiative")} {signed(initiativeOf(meta))}
              </D20Button>
            </div>
          </section>
        )}
      </div>

      {entry && <AbilitiesCard meta={meta} rolls={rolls} editing={editing} />}
      <ConditionsCard card={card} canWrite={canWrite} write={write} nameOf={nameOf} />
      {(editing && canWrite) || card.notes ? <NotesCard card={card} canWrite={canWrite && editing} write={write} /> : null}

      {entry && (
        <section className={CARD} aria-label={t("statBlock")} data-dnd-creature-statblock>
          <StatBlock meta={meta} blocks={entry.blocks} context={render} nameOf={nameOf}
            renderBlock={(block: LocalizedBlock) => <EntriesRenderer entries={[block.block]} context={render} />} />
        </section>
      )}
      <p className="text-2xs text-muted-foreground" data-dnd-creature-attribution>{t("attribution")}</p>
    </div>
  );
}

function SpeedText({ meta }: { meta: Data }) {
  const locale = useLocale();
  const t = useTranslations("referenceUi.statBlock");
  const speed = meta.speed && typeof meta.speed === "object" ? (meta.speed as Data) : {};
  const value = (item: unknown) => typeof item === "number" ? item : item && typeof item === "object" ? (item as Data).number : undefined;
  const parts: string[] = [];
  const walk = value(speed.walk);
  if (walk !== undefined) parts.push(t("feet", { value: String(walk) }));
  for (const mode of ["burrow", "climb", "fly", "swim"]) {
    const feet = value(speed[mode]);
    if (feet !== undefined) parts.push(t("modeSpeed", { mode: t(`speedMode.${mode}` as never), speed: t("feet", { value: String(feet) }) }));
  }
  return <>{parts.join(copyListSeparator(locale))}</>;
}

function HitPointsCard({ card, hp, canWrite, editing, write }: {
  card: DndCreature;
  hp: ReturnType<typeof creatureHitPoints>;
  canWrite: boolean;
  editing: boolean;
  write: (change: (card: DndCreature) => DndCreature | null) => boolean;
}) {
  const t = useTranslations("play.creature");
  const field = useId();
  const [amount, setAmount] = useState("");
  const value = Number(amount);
  const valid = Number.isInteger(value) && value > 0;
  const apply = (kind: "damage" | "heal") => {
    if (!valid) return;
    if (write((current) => kind === "damage" ? applyDamage(current, value, hp.max) : applyHealing(current, value))) setAmount("");
  };
  return (
    <section className={CARD} aria-label={t("hp")} data-dnd-creature-hp={hp.current ?? ""} data-dnd-creature-hp-max={hp.max ?? ""}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="font-display text-lg leading-tight">{t("hp")}</h3>
        {hp.max !== null && hp.current !== null && (
          <span className="text-2xl font-bold tabular-nums" data-dnd-creature-hp-value>{t("hpValue", { current: hp.current, max: hp.max })}</span>
        )}
      </div>
      {hp.temp > 0 && <p className="text-sm" data-dnd-creature-temp>{t("temp")} {hp.temp}</p>}
      {hp.special && <p className={MUTED}>{t("hpSpecial", { text: hp.special })}</p>}
      {canWrite && !editing && hp.max !== null && (
        <form className="mt-2 flex flex-wrap items-end gap-2" onSubmit={(event) => { event.preventDefault(); apply("damage"); }}>
          <label className="grid gap-1 text-sm" htmlFor={`${field}-amount`}>
            {t("amount")}
            <Input id={`${field}-amount`} inputMode="numeric" value={amount} onChange={(event) => setAmount(event.target.value.replace(/\D/g, "").slice(0, 6))} className="min-h-11 w-24" />
          </label>
          <Button type="submit" variant="outline" className="min-h-11" disabled={!valid} data-dnd-creature-damage>{t("damage")}</Button>
          <Button type="button" variant="outline" className="min-h-11" disabled={!valid} onClick={() => apply("heal")} data-dnd-creature-heal>{t("heal")}</Button>
        </form>
      )}
      {canWrite && editing && (
        <div className="mt-2 grid grid-cols-2 gap-2">
          <NumberField label={t("maxOverride")} value={card.maxOverride} min={1} testId="max"
            onCommit={(next) => write((current) => {
              const { maxOverride: _drop, ...rest } = current;
              return next === undefined ? rest : { ...current, maxOverride: next };
            })} />
          <NumberField label={t("temp")} value={card.temp} min={0} testId="temp"
            onCommit={(next) => write((current) => ({ ...current, temp: next ?? 0 }))} />
        </div>
      )}
    </section>
  );
}

function NumberField({ label, value, min, testId, onCommit }: {
  label: string;
  value: number | undefined;
  min: number;
  testId: string;
  onCommit: (value: number | undefined) => void;
}) {
  const field = useId();
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? (value === undefined ? "" : String(value));
  const commit = () => {
    if (draft === null) return;
    const trimmed = draft.trim();
    const next = trimmed === "" ? undefined : Number(trimmed);
    if (next === undefined || (Number.isInteger(next) && next >= min)) {
      onCommit(next);
      setDraft(null);
    }
  };
  return (
    <label className="grid gap-1 text-sm" htmlFor={field}>
      {label}
      <Input id={field} inputMode="numeric" value={shown} data-dnd-creature-field={testId}
        onChange={(event) => setDraft(event.target.value.replace(/\D/g, "").slice(0, 6))} onBlur={commit}
        onKeyDown={(event) => { if (event.key === "Enter") commit(); }} className="min-h-11" />
    </label>
  );
}

function AbilitiesCard({ meta, rolls, editing }: { meta: Data; rolls: Rolls; editing: boolean }) {
  const t = useTranslations("play.creature");
  const tAbility = useTranslations("ability");
  const tSkill = useTranslations("skill");
  const skills = skillsOf(meta);
  return (
    <section className={CARD} aria-label={t("abilities")} data-dnd-creature-abilities>
      <h3 className="mb-2 font-display text-lg leading-tight">{t("abilities")}</h3>
      <ul className="grid grid-cols-2 gap-2 @lg:grid-cols-3 @3xl:grid-cols-6">
        {ABILITIES.map((ability) => {
          const { score, check, save } = abilityRolls(meta, ability);
          const name = tAbility(ability as never);
          return (
            <li key={ability} className="grid gap-1 rounded-lg border p-2" data-dnd-creature-ability={ability}>
              <span className="flex items-baseline justify-between gap-1">
                <span className="text-sm font-semibold">{name}</span>
                <span className="tabular-nums">{score ?? "—"}</span>
              </span>
              <D20Button label={t("rollCheck", { ability: name })} mod={check} rollKey={`dnd-creature:check:${ability}`} rolls={rolls} disabled={editing}>
                {t("check")} {signed(check)}
              </D20Button>
              <D20Button label={t("rollSave", { ability: name })} mod={save} rollKey={`dnd-creature:save:${ability}`} rolls={rolls} disabled={editing}>
                {t("save")} {signed(save)}
              </D20Button>
            </li>
          );
        })}
      </ul>
      {skills.length > 0 && (
        <div className="mt-3">
          <p className={LABEL}>{t("skills")}</p>
          <div className="mt-1 flex flex-wrap gap-2">
            {skills.map(({ skill, mod }) => {
              const key = skill.replace(/ (\w)/g, (_, letter: string) => letter.toUpperCase());
              const label = tSkill.has(key as never) ? tSkill(key as never) : skill;
              return (
                <D20Button key={skill} label={t("rollSkill", { skill: label })} mod={mod} rollKey={`dnd-creature:skill:${key}`} rolls={rolls} disabled={editing}>
                  {label} {signed(mod)}
                </D20Button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}

function ConditionsCard({ card, canWrite, write, nameOf }: {
  card: DndCreature;
  canWrite: boolean;
  write: (change: (card: DndCreature) => DndCreature | null) => boolean;
  nameOf: (kind: "condition" | "language", id: string) => string | undefined;
}) {
  const t = useTranslations("play.creature");
  const shown = canWrite ? CREATURE_CONDITIONS : CREATURE_CONDITIONS.filter((id) => card.conditions.includes(id));
  if (shown.length === 0) return null;
  return (
    <section className={CARD} aria-label={t("conditions")} data-dnd-creature-conditions>
      <h3 className="mb-2 font-display text-lg leading-tight">{t("conditions")}</h3>
      <div className="flex flex-wrap gap-1.5">
        {shown.map((id) => {
          const on = card.conditions.includes(id);
          return (
            <button key={id} type="button" aria-pressed={on} disabled={!canWrite} data-dnd-creature-condition={id}
              onClick={() => write((current) => toggleCondition(current, id))}
              className={cn("min-h-11 rounded-full border px-3 text-sm disabled:cursor-default @3xl:min-h-9", on ? "border-foreground bg-foreground text-background" : "border-border bg-background")}>
              {nameOf("condition", id) ?? id}
            </button>
          );
        })}
      </div>
    </section>
  );
}

function NotesCard({ card, canWrite, write }: {
  card: DndCreature;
  canWrite: boolean;
  write: (change: (card: DndCreature) => DndCreature | null) => boolean;
}) {
  const t = useTranslations("play.creature");
  const field = useId();
  const [draft, setDraft] = useState<string | null>(null);
  if (!canWrite) {
    return (
      <section className={CARD} aria-label={t("notes")}>
        <h3 className="mb-1 font-display text-lg leading-tight">{t("notes")}</h3>
        <p className="whitespace-pre-wrap text-sm">{card.notes}</p>
      </section>
    );
  }
  return (
    <section className={CARD} aria-label={t("notes")}>
      <label htmlFor={field} className="mb-1 block font-display text-lg leading-tight">{t("notes")}</label>
      <Textarea id={field} value={draft ?? card.notes ?? ""} maxLength={MAX_NOTES}
        onChange={(event) => setDraft(event.target.value)}
        onBlur={() => {
          if (draft === null) return;
          const text = draft;
          if (write((current) => {
            const { notes: _drop, ...rest } = current;
            return text ? { ...current, notes: text } : rest;
          }) || text === (card.notes ?? "")) setDraft(null);
        }} />
    </section>
  );
}

/** A d20 Test: a tap rolls, a long-press offers advantage, a modifier and extra dice. */
function D20Button({ label, mod, rollKey, rolls, disabled, children }: {
  label: string;
  mod: number;
  rollKey: string;
  rolls: Rolls;
  disabled?: boolean;
  children: ReactNode;
}) {
  const gesture = useD20RollGesture({
    d20: true,
    rollName: label,
    roll: (adv, transform, extra) => void rolls.d20(label, mod, rollKey, adv, transform, extra),
  });
  return (
    <>
      <button type="button" className={ROLL} disabled={disabled || !rolls.available} data-dnd-creature-roll={rollKey}
        aria-label={`${label} ${signed(mod)}`} {...gesture.buttonProps}>
        <Dices className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <span>{children}</span>
      </button>
      {gesture.dialog}
    </>
  );
}

/** A stat block tag's roll; its desk key names the roll (`dnd-creature:<kind>:<what>`), never a player sheet's. */
function TagRollButton({ roll, text, rolls }: {
  roll: NonNullable<ReturnType<typeof creatureRollOf>>;
  text: ReactNode;
  rolls: Rolls;
}) {
  const t = useTranslations("play.creature");
  if (roll.kind === "d20") {
    return (
      <D20Button label={t("rollAttack")} mod={roll.mod} rollKey={`dnd-creature:attack:${roll.mod}`} rolls={rolls}>
        {text}
      </D20Button>
    );
  }
  if (roll.kind === "recharge") {
    const label = t("rollRecharge", { min: roll.min });
    return (
      <button type="button" className={cn(ROLL, "mx-0.5 align-baseline")} data-dnd-creature-roll={`dnd-creature:recharge:${roll.min}`} aria-label={label}
        onClick={async () => {
          const result = await rolls.dice(label, roll.expression, `dnd-creature:recharge:${roll.min}`);
          const rolled = result && typeof result === "object" && "rolled" in result ? Number((result as { rolled: unknown }).rolled) : NaN;
          if (Number.isFinite(rolled)) toast(rolled >= roll.min ? t("recharged") : t("notRecharged"));
        }}>
        <Dices className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        <span>{text}</span>
      </button>
    );
  }
  const label = `${t("rollDamage")} ${roll.expression}`;
  return (
    <button type="button" className={cn(ROLL, "mx-0.5 align-baseline")} data-dnd-creature-roll={`dnd-creature:damage:${roll.expression}`} aria-label={label}
      onClick={() => void rolls.dice(label, roll.expression, `dnd-creature:damage:${roll.expression}`)}>
      <Dices className="size-4 shrink-0 text-muted-foreground" aria-hidden />
      <span>{text}</span>
    </button>
  );
}
