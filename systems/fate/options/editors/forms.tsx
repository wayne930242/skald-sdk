"use client";

import type { ComponentType } from "react";
import { useTranslations } from "next-intl";
import { FATE_CUSTOM_LIMITS, FATE_LIST_SKILL_PREFIX, FATE_SEVERITIES, type FateAxisValues, type FateSkillLink } from "../../domain/custom";
import type { FateHitKind } from "../../domain/engine";
import type { FatePresetAxis, FatePresetLabels, FateSeverityId } from "../../domain/presets";
import { CheckField, ChoiceField, NameField, newRowId, NumberField, Rows } from "./fields";

/** What each axis's custom form gets: the draft (possibly unfinished) and where to send the next one. */
export interface FateAxisFormProps<A extends FatePresetAxis> {
  readonly id: string;
  readonly value: FateAxisValues[A];
  readonly onChange: (value: FateAxisValues[A]) => void;
  readonly labels: FatePresetLabels;
  readonly disabled?: boolean;
}

const R = FATE_CUSTOM_LIMITS;
type SkillRow = NonNullable<FateAxisValues["skills"]["skills"]>[number];
type ConditionRow = NonNullable<FateAxisValues["injuries"]["conditions"]>[number];

function SkillsForm({ id, value, onChange, disabled }: FateAxisFormProps<"skills">) {
  const t = useTranslations("fateOptionsEditor.skills");
  const skills = value.skills ?? [];
  const links: readonly { value: FateSkillLink | "none"; label: string }[] = (["none", "physical", "mental", "both"] as const)
    .map((link) => ({ value: link, label: t(`links.${link}`) }));
  // One skill lengthens each track at most.
  const taken = (["physical", "mental"] as const).some((kind) => skills.filter((skill) => skill.link === kind || skill.link === "both").length > 1);
  return (
    <div className="grid gap-2">
      <Rows
        label={t("label")}
        rows={skills}
        max={R.skills}
        addLabel={t("add")}
        disabled={disabled}
        make={(): SkillRow => ({ id: newRowId(FATE_LIST_SKILL_PREFIX), name: "" })}
        onChange={(next) => onChange({ ...value, skills: next })}
        render={(skill, index, change) => (
          <>
            <NameField id={`${id}-skill-${index}`} label={t("name")} value={skill.name} disabled={disabled}
              className="basis-full sm:basis-auto sm:flex-[2]" onChange={(name) => change({ ...skill, name })} />
            <ChoiceField id={`${id}-link-${index}`} label={t("link")} value={skill.link ?? "none"} options={links} disabled={disabled}
              className="flex-1"
              onChange={(link) => {
                const next = { ...skill };
                if (link === "none") delete next.link;
                else next.link = link;
                change(next);
              }} />
          </>
        )}
      />
      {taken ? <p role="alert" className="text-xs text-destructive">{t("linkTaken")}</p> : null}
    </div>
  );
}

function AllocationForm({ id, value, onChange, disabled }: FateAxisFormProps<"allocation">) {
  const t = useTranslations("fateOptionsEditor.allocation");
  const method = value.method ?? "shape";
  const ranks = value.ranks ?? [];
  const repeated = new Set(ranks.map((row) => row.rank)).size !== ranks.length;
  return (
    <div className="grid gap-3">
      <ChoiceField id={`${id}-method`} label={t("method")} value={method} disabled={disabled}
        options={(["shape", "pointBuy"] as const).map((each) => ({ value: each, label: t(`methods.${each}`) }))}
        onChange={(next) => onChange(next === "pointBuy"
          ? { option: value.option, method: next, budget: value.budget ?? 20, cap: value.cap }
          : { option: value.option, method: next, ranks: ranks.length ? ranks : [{ rank: 1, count: 1 }], cap: value.cap })} />
      {method === "shape" ? (
        <Rows
          label={t("ranks")}
          rows={ranks}
          max={R.ranks}
          addLabel={t("addRank")}
          disabled={disabled}
          make={() => ({ rank: Math.max(-1, ...ranks.map((row) => row.rank)) + 1, count: 1 })}
          onChange={(next) => onChange({ ...value, ranks: next })}
          render={(row, index, change) => (
            <>
              <NumberField id={`${id}-rank-${index}`} label={t("rank")} value={row.rank} min={0} max={value.cap ?? R.rating} disabled={disabled}
                className="flex-1" onChange={(rank) => change({ ...row, rank: rank as number })} />
              <NumberField id={`${id}-count-${index}`} label={t("count")} value={row.count} min={1} max={R.skills} disabled={disabled}
                className="flex-1" onChange={(count) => change({ ...row, count: count as number })} />
            </>
          )}
        />
      ) : (
        <NumberField id={`${id}-budget`} label={t("budget")} value={value.budget} min={1} max={100} disabled={disabled}
          onChange={(budget) => onChange({ ...value, budget })} />
      )}
      {repeated ? <p role="alert" className="text-xs text-destructive">{t("repeated")}</p> : null}
      <NumberField id={`${id}-cap`} label={t("cap")} value={value.cap} min={1} max={R.rating} disabled={disabled}
        onChange={(cap) => onChange({ ...value, cap })} />
    </div>
  );
}

function StressForm({ id, value, onChange, disabled, labels }: FateAxisFormProps<"stress">) {
  const t = useTranslations("fateOptionsEditor.stress");
  const thresholds = value.thresholds ?? [];
  const repeated = new Set(thresholds.map((row) => row.min)).size !== thresholds.length;
  const noBase = !thresholds.some((row) => row.min === 0);
  return (
    <div className="grid gap-3">
      <ChoiceField id={`${id}-tracks`} label={t("tracks")} value={value.tracks ?? "split"} disabled={disabled}
        options={[
          { value: "split", label: t("split", { physical: labels.tracks.physical, mental: labels.tracks.mental }) },
          { value: "unified", label: t("unified") },
        ]}
        onChange={(tracks) => onChange({ ...value, tracks })} />
      <Rows
        label={t("thresholds")}
        rows={thresholds}
        max={R.thresholds}
        addLabel={t("add")}
        disabled={disabled}
        make={() => ({ min: Math.max(-1, ...thresholds.map((row) => row.min)) + 1, boxes: Math.max(0, ...thresholds.map((row) => row.boxes)) + 1 })}
        onChange={(next) => onChange({ ...value, thresholds: next })}
        render={(row, index, change) => (
          <>
            <NumberField id={`${id}-min-${index}`} label={t("min")} value={row.min} min={0} max={R.rating} disabled={disabled}
              className="flex-1" onChange={(min) => change({ ...row, min: min as number })} />
            <NumberField id={`${id}-boxes-${index}`} label={t("boxes")} value={row.boxes} min={0} max={R.boxes} disabled={disabled}
              className="flex-1" onChange={(boxes) => change({ ...row, boxes: boxes as number })} />
          </>
        )}
      />
      {repeated ? <p role="alert" className="text-xs text-destructive">{t("repeated")}</p> : null}
      {noBase ? <p role="alert" className="text-xs text-destructive">{t("noBase")}</p> : null}
    </div>
  );
}

const HIT_KINDS: readonly FateHitKind[] = ["physical", "mental"];

function InjuriesForm({ id, value, onChange, disabled, labels }: FateAxisFormProps<"injuries">) {
  const t = useTranslations("fateOptionsEditor.injuries");
  const model = value.model ?? "consequences";
  const severities = FATE_SEVERITIES.map((severity) => ({ value: severity, label: labels.slots[severity] ?? severity }));
  const tracks: readonly { value: FateHitKind | "any"; label: string }[] = [
    { value: "any", label: t("anyTrack") },
    ...HIT_KINDS.map((kind) => ({ value: kind, label: labels.tracks[kind] ?? kind })),
  ];
  const switchModel = (next: "consequences" | "conditions") => onChange(next === "conditions"
    ? { option: value.option, model: next, conditions: value.conditions ?? [{ id: newRowId("k-"), name: "", severity: "mild", value: 1, boxes: 1 }] }
    : { option: value.option, model: next, mild: 2, moderate: 4, severe: 6 });
  return (
    <div className="grid gap-3">
      <ChoiceField id={`${id}-model`} label={t("model")} value={model} disabled={disabled}
        options={(["consequences", "conditions"] as const).map((each) => ({ value: each, label: t(each) }))}
        onChange={switchModel} />
      {model === "consequences" ? (
        <>
          <div className="grid grid-cols-3 gap-2">
            {FATE_SEVERITIES.map((severity) => (
              <NumberField key={severity} id={`${id}-${severity}`} label={labels.slots[severity] ?? severity} value={value[severity]}
                min={1} max={R.value} empty={t("unused")} disabled={disabled}
                onChange={(next) => {
                  const copy = { ...value };
                  if (next === undefined) delete copy[severity];
                  else copy[severity] = next;
                  onChange(copy);
                }} />
            ))}
          </div>
          {FATE_SEVERITIES.every((severity) => value[severity] === undefined) ? <p role="alert" className="text-xs text-destructive">{t("noneSet")}</p> : null}
          <NumberField id={`${id}-extra`} label={t("extraMild")} value={value.extraMild} min={1} max={R.rating} empty={t("unused")} disabled={disabled}
            onChange={(extraMild) => {
              const copy = { ...value };
              if (extraMild === undefined) delete copy.extraMild;
              else copy.extraMild = extraMild;
              onChange(copy);
            }} />
          {value.extraMild !== undefined && value.mild === undefined ? <p role="alert" className="text-xs text-destructive">{t("needsMild")}</p> : null}
        </>
      ) : (
        <Rows
          label={t("conditions")}
          rows={value.conditions ?? []}
          max={R.conditions}
          addLabel={t("add")}
          disabled={disabled}
          make={(): ConditionRow => ({ id: newRowId("k-"), name: "", severity: "mild" as FateSeverityId, value: 1, boxes: 1 })}
          onChange={(conditions) => onChange({ ...value, conditions })}
          render={(condition, index, change) => (
            <div className="grid min-w-0 flex-1 grid-cols-2 gap-2 sm:grid-cols-[2fr_1fr_1fr_1fr_1fr]">
              <NameField id={`${id}-name-${index}`} label={t("name")} value={condition.name} disabled={disabled}
                className="col-span-2 sm:col-span-1" onChange={(name) => change({ ...condition, name })} />
              <ChoiceField id={`${id}-severity-${index}`} label={t("severity")} value={condition.severity} options={severities} disabled={disabled}
                onChange={(severity) => change({ ...condition, severity })} />
              <ChoiceField id={`${id}-track-${index}`} label={t("track")} value={condition.track ?? "any"} options={tracks} disabled={disabled}
                onChange={(track) => {
                  const next = { ...condition };
                  if (track === "any") delete next.track;
                  else next.track = track;
                  change(next);
                }} />
              <NumberField id={`${id}-value-${index}`} label={t("value")} value={condition.value} min={1} max={R.value} disabled={disabled}
                onChange={(next) => change({ ...condition, value: next as number })} />
              <NumberField id={`${id}-boxes-${index}`} label={t("boxes")} value={condition.boxes} min={1} max={5} disabled={disabled}
                onChange={(boxes) => change({ ...condition, boxes: boxes as number })} />
            </div>
          )}
        />
      )}
    </div>
  );
}

function ExtremeForm({ id, value, onChange, disabled }: FateAxisFormProps<"extreme">) {
  const t = useTranslations("fateOptionsEditor.extreme");
  return (
    <NumberField id={`${id}-value`} label={t("value")} value={value.value} min={1} max={R.value} disabled={disabled}
      onChange={(next) => onChange({ ...value, value: next })} />
  );
}

function RatingsForm({ id, value, onChange, disabled }: FateAxisFormProps<"ratings">) {
  const t = useTranslations("fateOptionsEditor.ratings");
  const order = value.min !== undefined && value.max !== undefined && value.min > value.max;
  return (
    <div className="grid gap-2">
      <div className="grid grid-cols-2 gap-2">
        <NumberField id={`${id}-min`} label={t("min")} value={value.min} min={0} max={R.rating} disabled={disabled}
          onChange={(min) => onChange({ ...value, min })} />
        <NumberField id={`${id}-max`} label={t("max")} value={value.max} min={0} max={R.rating} disabled={disabled}
          onChange={(max) => onChange({ ...value, max })} />
      </div>
      {order ? <p role="alert" className="text-xs text-destructive">{t("order")}</p> : null}
      <CheckField id={`${id}-tie`} label={t("weaponOnTie")} checked={value.weaponOnTie ?? false} disabled={disabled}
        onChange={(weaponOnTie) => onChange({ ...value, weaponOnTie })} />
      <CheckField id={`${id}-armor`} label={t("armorZeroBoost")} checked={value.armorZeroBoost ?? false} disabled={disabled}
        onChange={(armorZeroBoost) => onChange({ ...value, armorZeroBoost })} />
    </div>
  );
}

function ScaleForm({ id, value, onChange, disabled }: FateAxisFormProps<"scale">) {
  const t = useTranslations("fateOptionsEditor.scale");
  const modes = ["beforeRoll", "afterSuccess", "freeInvokes"] as const;
  return (
    <div className="grid gap-3">
      <Rows
        label={t("tiers")}
        rows={value.tiers ?? []}
        min={2}
        max={R.tiers}
        addLabel={t("add")}
        disabled={disabled}
        make={() => ({ id: newRowId("t-"), name: "" })}
        onChange={(tiers) => onChange({ ...value, tiers })}
        render={(tier, index, change) => (
          <NameField id={`${id}-tier-${index}`} label={t("name")} value={tier.name} disabled={disabled}
            className="flex-1" onChange={(name) => change({ ...tier, name })} />
        )}
      />
      <div className="grid gap-2 sm:grid-cols-3">
        {modes.map((mode) => (
          <NumberField key={mode} id={`${id}-${mode}`} label={t(mode)} value={value[mode]} min={0} max={R.value} disabled={disabled}
            onChange={(next) => onChange({ ...value, [mode]: next })} />
        ))}
      </div>
      {modes.every((mode) => value[mode] === 0) ? <p role="alert" className="text-xs text-destructive">{t("noMode")}</p> : null}
    </div>
  );
}

/** Each axis's custom form. */
export const FATE_AXIS_FORMS: { [A in FatePresetAxis]: ComponentType<FateAxisFormProps<A>> } = {
  skills: SkillsForm,
  allocation: AllocationForm,
  stress: StressForm,
  injuries: InjuriesForm,
  extreme: ExtremeForm,
  ratings: RatingsForm,
  scale: ScaleForm,
};
