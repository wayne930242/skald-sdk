import { normalizeCoc7eSkillId } from "@skald/system-coc7e/public/skill-id-normalization";

type SkillSelectionRecord = {
  id: string;
  specializationName?: string;
};

type SkillChoice = {
  type: "group" | "list" | "any";
  group?: string;
  options?: string[];
  count: number;
};

type OccupationSkillsDef = {
  fixed?: string[];
  choices?: SkillChoice[];
  personal?: number;
};

function isOccupationSkillDebugEnabled(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const windowWithDebug = window as Window & {
      __COC7E_OCC_DEBUG__?: boolean;
    };
    return (
      windowWithDebug.__COC7E_OCC_DEBUG__ === true ||
      window.localStorage.getItem("debug:coc7e-occupation-skills") === "1"
    );
  } catch {
    return false;
  }
}

function debugOccupationSkill(label: string, payload: Record<string, unknown>) {
  if (!isOccupationSkillDebugEnabled()) return;
  console.info(`[coc7e:occupation-skill] ${label}`, payload);
}

function getParentSkillId(skillId: string): string {
  const blankMatch = skillId.match(/^(.+)\[\d+\]$/);
  if (blankMatch) return blankMatch[1];

  const specMatch = skillId.match(/^(.+):(.+)$/);
  if (specMatch) return specMatch[1];

  return skillId;
}

function normalizeText(input: string): string {
  return input.replace(/[()（）\[\]【】]/g, "").trim().toLowerCase();
}

function parseLegacySpecializationEntry(
  entry: string,
): { parentId: string; specializationName: string } | null {
  const match = entry.match(/^(.+?)[(（](.+)[)）]$/);
  if (!match) return null;

  const parentId = match[1].trim();
  const specializationName = match[2].trim();
  if (!parentId || !specializationName) return null;

  return { parentId, specializationName };
}

function parseCanonicalSpecializationEntry(
  entry: string,
): { parentId: string; specializationName: string; localizationKey: string } | null {
  const match = entry.match(/^(.+):(.+)$/);
  if (!match) return null;

  const rawParentId = match[1].trim();
  const rawSpec = match[2].trim();
  if (!rawParentId || !rawSpec) return null;

  const parentAliasMap: Record<string, string> = {
    art: "art_craft",
    lang: "language",
  };
  const parentId = parentAliasMap[rawParentId] || rawParentId;

  // Keep a readable fallback value for blank slot hydration.
  const specializationName = rawSpec
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");

  return {
    parentId,
    specializationName,
    localizationKey: `${parentId}:${rawSpec}`,
  };
}

function isSkillMatchAllowed(skillId: string, allowedId: string): boolean {
  if (skillId === allowedId) return true;
  const parentSkillId = getParentSkillId(skillId);
  if (parentSkillId === allowedId) return true;
  const allowedParentId = getParentSkillId(allowedId);
  return parentSkillId === allowedParentId;
}

/**
 * `systemId` in the three functions below is the CoC 7e family System whose
 * skill ids the selections are normalized to (classic coc7e when omitted).
 */
export function resolveOccupationSkillSelections(
  selectedSkills: string[],
  currentSkills: SkillSelectionRecord[],
  systemId?: string | null,
): string[] {
  const currentSkillIds = new Set(currentSkills.map((skill) => skill.id));
  const parentToSkills = new Map<string, SkillSelectionRecord[]>();

  for (const skill of currentSkills) {
    const parentId = getParentSkillId(skill.id);
    const existing = parentToSkills.get(parentId) || [];
    existing.push(skill);
    parentToSkills.set(parentId, existing);
  }

  const resolved: string[] = [];
  const used = new Set<string>();

  for (const selected of selectedSkills) {
    const normalizedSelected =
      normalizeCoc7eSkillId(selected, systemId) || selected;
    let resolution: string | null = null;
    let reason = "unmatched";

    if (currentSkillIds.has(normalizedSelected) && !used.has(normalizedSelected)) {
      resolved.push(normalizedSelected);
      used.add(normalizedSelected);
      resolution = normalizedSelected;
      reason = "direct";
      debugOccupationSkill("resolve", {
        selected,
        normalizedSelected,
        resolution,
        reason,
      });
      continue;
    }

    const legacySpec = parseLegacySpecializationEntry(selected);
    if (legacySpec) {
      const candidates = parentToSkills.get(legacySpec.parentId) || [];
      const target = candidates.find((skill) => {
        if (!skill.specializationName) return false;
        return (
          normalizeText(skill.specializationName) ===
          normalizeText(legacySpec.specializationName)
        );
      });
      if (target && !used.has(target.id)) {
        resolved.push(target.id);
        used.add(target.id);
        resolution = target.id;
        reason = "legacy-specialization-name";
      }
      debugOccupationSkill("resolve", {
        selected,
        normalizedSelected,
        resolution,
        reason,
      });
      continue;
    }

    const canonicalSpec =
      parseCanonicalSpecializationEntry(normalizedSelected) ||
      parseCanonicalSpecializationEntry(selected);
    if (canonicalSpec) {
      const candidates = parentToSkills.get(canonicalSpec.parentId) || [];
      const targetByName = candidates.find((skill) => {
        if (!skill.specializationName) return false;
        return (
          normalizeText(skill.specializationName) ===
          normalizeText(canonicalSpec.specializationName)
        );
      });
      if (targetByName && !used.has(targetByName.id)) {
        resolved.push(targetByName.id);
        used.add(targetByName.id);
        resolution = targetByName.id;
        reason = "canonical-specialization-name";
        debugOccupationSkill("resolve", {
          selected,
          normalizedSelected,
          resolution,
          reason,
          parentId: canonicalSpec.parentId,
        });
        continue;
      }

      const emptyCandidate = candidates.find(
        (skill) =>
          !used.has(skill.id) &&
          !normalizeText(skill.specializationName || ""),
      );
      if (emptyCandidate) {
        resolved.push(emptyCandidate.id);
        used.add(emptyCandidate.id);
        resolution = emptyCandidate.id;
        reason = "canonical-empty-candidate";
        debugOccupationSkill("resolve", {
          selected,
          normalizedSelected,
          resolution,
          reason,
          parentId: canonicalSpec.parentId,
        });
        continue;
      }

      if (candidates.length === 1 && !used.has(candidates[0].id)) {
        resolved.push(candidates[0].id);
        used.add(candidates[0].id);
        resolution = candidates[0].id;
        reason = "canonical-single-candidate";
      }
      debugOccupationSkill("resolve", {
        selected,
        normalizedSelected,
        resolution,
        reason,
        parentId: canonicalSpec.parentId,
      });
      continue;
    }

    const candidates = parentToSkills.get(normalizedSelected) || [];
    if (candidates.length === 1 && !used.has(candidates[0].id)) {
      resolved.push(candidates[0].id);
      used.add(candidates[0].id);
      resolution = candidates[0].id;
      reason = "parent-single-candidate";
    }
    debugOccupationSkill("resolve", {
      selected,
      normalizedSelected,
      resolution,
      reason,
    });
  }

  return resolved;
}

export function hydrateSpecializationNamesFromSelections<T extends SkillSelectionRecord>(
  selectedSkills: string[],
  currentSkills: T[],
  options?: {
    localizeCanonicalSpecialization?: (
      fullSkillId: string,
      fallbackName: string,
    ) => string;
    systemId?: string | null;
  },
): T[] {
  const updates = new Map<string, string>();
  const byParent = new Map<string, T[]>();

  for (const skill of currentSkills) {
    const parentId = getParentSkillId(skill.id);
    const list = byParent.get(parentId) || [];
    list.push(skill);
    byParent.set(parentId, list);
  }

  for (const selected of selectedSkills) {
    const normalizedSelected =
      normalizeCoc7eSkillId(selected, options?.systemId) || selected;
    const legacy = parseLegacySpecializationEntry(selected);
    const canonicalRaw =
      parseCanonicalSpecializationEntry(normalizedSelected) ||
      parseCanonicalSpecializationEntry(selected);
    const canonical = canonicalRaw
      ? {
          ...canonicalRaw,
          specializationName:
            options?.localizeCanonicalSpecialization?.(
              canonicalRaw.localizationKey,
              canonicalRaw.specializationName,
            ) || canonicalRaw.specializationName,
        }
      : null;
    const parsed = legacy || canonical;
    if (!parsed) continue;

    const candidates = byParent.get(parsed.parentId) || [];
    if (candidates.length === 0) continue;

    const alreadyMatched = candidates.some(
      (skill) =>
        normalizeText(skill.specializationName || "") ===
        normalizeText(parsed.specializationName),
    );
    if (alreadyMatched) continue;

    const emptyCandidate = candidates.find(
      (skill) => !normalizeText(skill.specializationName || ""),
    );
    if (emptyCandidate) {
      updates.set(emptyCandidate.id, parsed.specializationName);
      debugOccupationSkill("hydrate", {
        selected,
        normalizedSelected,
        targetSkillId: emptyCandidate.id,
        specializationName: parsed.specializationName,
        reason: "empty-candidate",
      });
      continue;
    }

    if (candidates.length === 1) {
      updates.set(candidates[0].id, parsed.specializationName);
      debugOccupationSkill("hydrate", {
        selected,
        normalizedSelected,
        targetSkillId: candidates[0].id,
        specializationName: parsed.specializationName,
        reason: "single-candidate",
      });
    }
  }

  if (updates.size === 0) return currentSkills;

  return currentSkills.map((skill) => {
    const specializationName = updates.get(skill.id);
    if (!specializationName) return skill;
    return {
      ...skill,
      specializationName,
    };
  });
}

export function autoDetectOccupationSkillSelections(
  selectedSkills: string[],
  currentSkills: SkillSelectionRecord[],
  occupationSkills: OccupationSkillsDef | null | undefined,
  systemId?: string | null,
): string[] {
  const baseSelections = resolveOccupationSkillSelections(
    selectedSkills,
    currentSkills,
    systemId,
  );
  if (!occupationSkills) {
    return baseSelections;
  }

  const currentSkillIds = new Set(currentSkills.map((skill) => skill.id));
  const detected = new Set(baseSelections);
  const used = new Set<string>(baseSelections);

  const fixedSkills = occupationSkills.fixed || [];
  for (const fixed of fixedSkills) {
    const normalizedFixed = normalizeCoc7eSkillId(fixed, systemId) || fixed;

    if (currentSkillIds.has(normalizedFixed)) {
      detected.add(normalizedFixed);
      used.add(normalizedFixed);
      debugOccupationSkill("auto-detect-fixed", {
        fixed,
        normalizedFixed,
        resolution: normalizedFixed,
        reason: "direct",
      });
      continue;
    }

    const candidate = currentSkills.find(
      (skill) =>
        !used.has(skill.id) && isSkillMatchAllowed(skill.id, normalizedFixed),
    );
    if (candidate) {
      detected.add(candidate.id);
      used.add(candidate.id);
      debugOccupationSkill("auto-detect-fixed", {
        fixed,
        normalizedFixed,
        resolution: candidate.id,
        reason: "candidate-match",
      });
      continue;
    }

    debugOccupationSkill("auto-detect-fixed", {
      fixed,
      normalizedFixed,
      resolution: null,
      reason: "unmatched",
    });
  }

  // Always preselect credit_rating if present on character sheet.
  if (currentSkillIds.has("credit_rating")) {
    detected.add("credit_rating");
    used.add("credit_rating");
  }

  return Array.from(detected);
}
