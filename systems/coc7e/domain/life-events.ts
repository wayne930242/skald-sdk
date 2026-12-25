import type { SkillItemData } from "@skald/types/schema";
import type { LifeEvent, LifeEventState } from "@skald/system-coc7e/domain/types";

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function withDerivedAttribute(value: number, prev: Record<string, unknown>) {
  return {
    ...prev,
    value,
    half: Math.floor(value / 2),
    fifth: Math.floor(value / 5),
  };
}

function matchSkillTarget(skillId: string, target: string): boolean {
  if (skillId === target) return true;

  if (target === "art_craft") {
    return skillId.startsWith("art_craft:") || skillId.startsWith("art_craft[");
  }

  return false;
}

export function applyLifeEventEffects(
  currentData: Record<string, unknown>,
  event: LifeEvent,
): Record<string, unknown> {
  const updates: Record<string, unknown> = { ...currentData };
  applyEventDelta(updates, currentData, event, 1);

  updates.lifeEventRoll = event.roll;
  updates.lifeEventState = {
    applied: true,
    eventId: event.id,
    roll: event.roll,
  } as LifeEventState;

  return updates;
}

function applyEventDelta(
  updates: Record<string, unknown>,
  originalData: Record<string, unknown>,
  event: LifeEvent,
  multiplier: 1 | -1,
): Record<string, unknown> {
  for (const effect of event.effects) {
    const delta = effect.delta * multiplier;

    if (effect.type === "attribute") {
      const target = effect.target;
      const prevAttr = (updates[target] as Record<string, unknown> | undefined) || {};
      const prevValue =
        (prevAttr.value as number | undefined) ??
        ((originalData[target] as { value?: number } | undefined)?.value ?? 0);
      const nextValue = clamp(prevValue + delta, 0, 99);
      updates[target] = withDerivedAttribute(nextValue, prevAttr);
      continue;
    }

    if (effect.type === "skill") {
      const skills = updates.skills as SkillItemData[] | undefined;
      if (!Array.isArray(skills)) continue;

      let changed = false;
      updates.skills = skills.map((skill) => {
        if (changed) return skill;
        if (!matchSkillTarget(skill.id, effect.target)) return skill;

        changed = true;
        const base = typeof skill.baseValue === "number" ? skill.baseValue : 0;
        const current = typeof skill.value === "number" ? skill.value : base;
        const next = clamp(current + delta, 0, 99);
        return {
          ...skill,
          value: next,
        };
      });
    }
  }

  return updates;
}

export function applyLifeEventSelection(
  currentData: Record<string, unknown>,
  event: LifeEvent,
  allEvents: LifeEvent[],
): Record<string, unknown> {
  const updates: Record<string, unknown> = { ...currentData };
  const state = currentData.lifeEventState as LifeEventState | undefined;

  // Revert previously applied life event if present, then apply selected one.
  if (state?.eventId) {
    const previousEvent = allEvents.find((e) => e.id === state.eventId);
    if (previousEvent) {
      applyEventDelta(updates, currentData, previousEvent, -1);
    }
  }

  applyEventDelta(updates, currentData, event, 1);

  updates.lifeEventRoll = event.roll;
  updates.lifeEventState = {
    applied: true,
    eventId: event.id,
    roll: event.roll,
  } as LifeEventState;

  return updates;
}

export function clearLifeEventEffects(
  currentData: Record<string, unknown>,
  allEvents: LifeEvent[],
): Record<string, unknown> {
  const updates: Record<string, unknown> = { ...currentData };
  const state = currentData.lifeEventState as LifeEventState | undefined;

  if (state?.eventId) {
    const previousEvent = allEvents.find((e) => e.id === state.eventId);
    if (previousEvent) {
      applyEventDelta(updates, currentData, previousEvent, -1);
    }
  }

  updates.lifeEventRoll = null;
  updates.lifeEventState = {
    applied: false,
    eventId: "",
    roll: null,
  } as LifeEventState;

  return updates;
}
