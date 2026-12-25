"use client";

// 武器表：`coc-weapon-list` 在網頁版的呈現。一把武器一列，欄位標題只出現一次，
// 容器夠寬時是單行表格，較窄時折成兩行（版面切換在 weapon-table.css）。
// 這裡只負責呈現；擲骰、技能值查詢與欄位寫入由 WeaponListInput 注入，
// 所以寫入路徑（onWeaponsChange）與擲骰鈕的行為和舊版表格一致。

import { Dices, X } from "lucide-react";
import { cn } from "@skald/sheet-sdk/lib/utils";
import { useSchemaI18n } from "@skald/sheet-sdk/lib/i18n/use-schema-i18n";
import { RollControl, type RollControlPayload } from "@skald/sheet-sdk/modules/rolls/ui/dice/roll-control";
import { useDifficultySupported } from "@skald/sheet-sdk/modules/rolls/ui/hooks/use-difficulty-supported";
import { bandLabels as buildBandLabels, parseWeaponDamage } from "@skald/system-coc7e/sheet/weapons/weapon-damage";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@skald/sheet-sdk/components/ui/dropdown-menu";
import { ImeTextInput, ImeTextarea } from "@skald/sheet-sdk/components/shared/ime-text-input";
import type { WeaponItemData } from "./weapon-list-input";
import "./weapon-table.css";
import { CocRollButton } from "../roll-options/coc-roll-button";

export interface WeaponTableProps {
  weapons: WeaponItemData[];
  /** 沒有擲骰環境（例如唯讀預覽）時為 false，兩顆擲骰鈕都不顯示 */
  canRoll: boolean;
  editable: boolean;
  damageBonus?: string | number;
  /** 傷害語法有誤的武器 id，輸入框標紅 */
  invalidDamageById: ReadonlyMap<string, boolean>;
  getSkillValue: (skillId: string) => number | undefined;
  translateSkill: (skillId: string) => string;
  onFieldChange: (
    weaponId: string,
    field: keyof WeaponItemData,
    value: string,
  ) => void;
  onHit: (
    weapon: WeaponItemData,
    skillValue: number,
    payload: RollControlPayload,
  ) => void | Promise<void>;
  /** `expression` 是使用者在射程分段選單挑的那一段；單一傷害省略 */
  onDamage: (weapon: WeaponItemData, expression?: string) => void | Promise<void>;
  onRemove: (weaponId: string) => void;
}

const ROLL_BUTTON_CLASS =
  "h-6 w-6 rounded-md shadow-none [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11";

export function WeaponTable({
  weapons,
  canRoll,
  editable,
  damageBonus,
  invalidDamageById,
  getSkillValue,
  translateSkill,
  onFieldChange,
  onHit,
  onDamage,
  onRemove,
}: WeaponTableProps) {
  const { t } = useSchemaI18n();
  const difficultySupported = useDifficultySupported();

  if (weapons.length === 0) {
    return <p className="skald-weapon-table__empty">{t("weaponList.cards.empty")}</p>;
  }

  const header = {
    weapon: t("weaponList.header.weapon"),
    skill: t("weaponList.header.skill"),
    percent: t("weaponList.header.percent"),
    half: t("weaponList.header.half"),
    fifth: t("weaponList.header.fifth"),
    damage: t("weaponList.header.damage"),
    range: t("weaponList.header.range"),
    attacks: t("weaponList.header.attacks"),
    ammo: t("weaponList.header.ammo"),
    malfunction: t("weaponList.header.malfunction"),
  };
  // 縮寫只用在畫面上的欄位標題；無障礙名稱與提示用完整字詞
  const fieldName = {
    damage: t("weaponList.fieldName.damage"),
    range: t("weaponList.fieldName.range"),
    attacks: t("weaponList.fieldName.attacks"),
    ammo: t("weaponList.fieldName.ammo"),
    malfunction: t("weaponList.fieldName.malfunction"),
  };
  const level = {
    regular: t("weaponList.level.regular"),
    hard: t("weaponList.level.hard"),
    extreme: t("weaponList.level.extreme"),
  };

  return (
    <div className="skald-weapon-table" data-weapon-table>
      <div
        className="skald-weapon-table__frame"
        role="table"
        aria-label={t("weaponList.tableLabel")}
      >
        {/* 欄位標題只在單行表格版面顯示；兩行版面靠各欄位自己的標籤與 aria-label */}
        <div className="skald-weapon-table__head" role="row">
          <div role="columnheader" aria-colindex={1}>
            {header.weapon}
          </div>
          <div
            role="columnheader"
            aria-colindex={2}
            aria-colspan={2}
            className="skald-weapon-table__th--skill"
            style={{ gridColumn: "2 / span 2" }}
          >
            {header.skill}
          </div>
          <div
            role="columnheader"
            aria-colindex={4}
            title={level.regular}
            aria-label={level.regular}
          >
            {header.percent}
          </div>
          <div
            role="columnheader"
            aria-colindex={5}
            title={level.hard}
            aria-label={level.hard}
          >
            {header.half}
          </div>
          <div
            role="columnheader"
            aria-colindex={6}
            title={level.extreme}
            aria-label={level.extreme}
          >
            {header.fifth}
          </div>
          <div
            role="columnheader"
            aria-colindex={7}
            aria-colspan={2}
            aria-label={fieldName.damage}
            title={fieldName.damage}
            className="skald-weapon-table__th--damage"
            style={{ gridColumn: "7 / span 2" }}
          >
            {header.damage}
          </div>
          <div role="columnheader" aria-colindex={9} aria-label={fieldName.range}>
            {header.range}
          </div>
          <div role="columnheader" aria-colindex={10} aria-label={fieldName.attacks} title={fieldName.attacks}>
            {header.attacks}
          </div>
          <div role="columnheader" aria-colindex={11} aria-label={fieldName.ammo}>
            {header.ammo}
          </div>
          <div role="columnheader" aria-colindex={12} aria-label={fieldName.malfunction} title={fieldName.malfunction}>
            {header.malfunction}
          </div>
          <div role="columnheader" aria-colindex={13} className="skald-weapon-table__th--action">
            <span className="sr-only">{t("weaponList.header.actions")}</span>
          </div>
        </div>

        {weapons.map((weapon) => {
          const skillName = translateSkill(weapon.skill) || weapon.skill;
          const displayName = weapon.name || skillName || t("weaponList.unnamedWeapon");
          const skillValue = getSkillValue(weapon.skill) ?? weapon.skillValue;
          // 「stun」之類的非骰式傷害只顯示，不給擲骰鈕
          const parsedDamage = parseWeaponDamage(weapon.damage, damageBonus);
          const bandLabels =
            parsedDamage?.kind === "bands"
              ? buildBandLabels(parsedDamage.expressions, weapon.range)
              : [];
          const damageInvalid = invalidDamageById.get(weapon.id) === true;
          const fieldLabel = (field: string) =>
            t("weaponList.fieldLabel", { weapon: displayName, field });

          const textField = (
            field: "range" | "attacks" | "ammo" | "malfunction",
            label: string,
            colIndex: number,
            wide = false,
          ) => (
            <div
              role="cell"
              aria-colindex={colIndex}
              className={cn(
                "skald-weapon-table__cell skald-weapon-table__cell--field",
                wide && "skald-weapon-table__cell--field-wide",
                `skald-weapon-table__cell--${field}`,
              )}
            >
              <span className="skald-weapon-table__label" aria-hidden="true">
                {label}
              </span>
              <ImeTextInput
                type="text"
                autoComplete="off"
                aria-label={fieldLabel(fieldName[field])}
                integerArrows
                min={0}
                value={weapon[field] ?? ""}
                onValueChange={(next) => onFieldChange(weapon.id, field, next)}
                readOnly={!editable}
                className="skald-weapon-table__input skald-weapon-table__input--center"
              />
            </div>
          );

          return (
            <div
              key={weapon.id}
              role="row"
              className="skald-weapon-table__row"
              data-weapon-id={weapon.id}
            >
              <div className="skald-weapon-table__line skald-weapon-table__line--main">
                <div
                  role="cell"
                  aria-colindex={1}
                  className="skald-weapon-table__cell skald-weapon-table__cell--name"
                >
                  {/* 窄版讓長名稱折成兩行（textarea 才能折行）；寬版固定單行 */}
                  <ImeTextarea
                    rows={1}
                    autoComplete="off"
                    spellCheck={false}
                    aria-label={header.weapon}
                    value={weapon.name}
                    onValueChange={(next) =>
                      onFieldChange(weapon.id, "name", next.replace(/\s*\n\s*/g, " "))
                    }
                    onKeyDown={(event) => {
                      if (event.key === "Enter") event.preventDefault();
                    }}
                    readOnly={!editable}
                    title={weapon.name}
                    className="skald-weapon-table__input skald-weapon-table__input--name"
                    placeholder={t("weaponList.weaponNamePlaceholder")}
                  />
                </div>
                <div
                  role="cell"
                  aria-colindex={3}
                  className="skald-weapon-table__cell skald-weapon-table__cell--roll skald-weapon-table__cell--skill-roll"
                >
                  {canRoll && skillValue ? (
                    <CocRollButton
                      ariaLabel={t("weaponList.cards.attackWith", { weapon: displayName })}
                      rollName={displayName}
                      targetValue={skillValue}
                      variant="inline"
                      showOnHover={false}
                      showDifficulty={difficultySupported}
                      className="skald-weapon-table__roll print:hidden"
                      buttonClassName={ROLL_BUTTON_CLASS}
                      onRoll={(payload) => onHit(weapon, skillValue, payload)}
                    />
                  ) : null}
                </div>
                <div
                  role="cell"
                  aria-colindex={7}
                  className="skald-weapon-table__cell skald-weapon-table__cell--damage"
                >
                  <ImeTextInput
                    type="text"
                    autoComplete="off"
                    aria-label={fieldLabel(fieldName.damage)}
                    aria-invalid={damageInvalid || undefined}
                    integerArrows
                    min={0}
                    value={weapon.damage}
                    onValueChange={(next) => onFieldChange(weapon.id, "damage", next)}
                    readOnly={!editable}
                    title={`${weapon.damage} — ${
                      damageInvalid
                        ? t("weaponList.damageSyntaxInvalid")
                        : t("weaponList.damageSyntaxHint")
                    }`}
                    className="skald-weapon-table__input skald-weapon-table__input--center"
                  />
                </div>
                <div
                  role="cell"
                  aria-colindex={8}
                  className="skald-weapon-table__cell skald-weapon-table__cell--roll skald-weapon-table__cell--damage-roll"
                >
                  {canRoll && parsedDamage?.kind === "single" ? (
                    <RollControl
                      ariaLabel={t("weaponList.cards.rollDamage", { weapon: displayName })}
                      variant="inline"
                      showOnHover={false}
                      className="skald-weapon-table__roll print:hidden"
                      buttonClassName={ROLL_BUTTON_CLASS}
                      onRoll={async () => onDamage(weapon)}
                    />
                  ) : null}
                  {canRoll && parsedDamage?.kind === "bands" ? (
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button
                          type="button"
                          aria-label={t("weaponList.cards.rollDamage", { weapon: displayName })}
                          className={cn(
                            "skald-weapon-table__roll inline-flex items-center justify-center border border-border bg-background text-foreground transition-colors duration-150 hover:bg-muted print:hidden",
                            ROLL_BUTTON_CLASS,
                          )}
                        >
                          <Dices className="h-[18px] w-[18px]" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        {parsedDamage.expressions.map((expression, index) => (
                          <DropdownMenuItem
                            key={`${index}-${expression}`}
                            className="min-h-11 [@media(pointer:fine)]:min-h-0"
                            onSelect={() => void onDamage(weapon, expression)}
                          >
                            {bandLabels[index]}
                          </DropdownMenuItem>
                        ))}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  ) : null}
                </div>
              </div>

              <div className="skald-weapon-table__line skald-weapon-table__line--meta">
                <div
                  role="cell"
                  aria-colindex={2}
                  className="skald-weapon-table__cell skald-weapon-table__cell--skill"
                  title={skillName}
                >
                  <span className="skald-weapon-table__label" aria-hidden="true">
                    {header.skill}
                  </span>
                  <span className="skald-weapon-table__skill-name">{skillName}</span>
                </div>
                <span
                  className="skald-weapon-table__levels"
                  data-empty={skillValue ? undefined : ""}
                >
                  <span className="skald-weapon-table__label" aria-hidden="true">
                    {header.percent} / {header.half} / {header.fifth}
                  </span>
                  <span className="skald-weapon-table__levels__values">
                    <span
                      role="cell"
                      aria-colindex={4}
                      className="skald-weapon-table__cell skald-weapon-table__cell--pct"
                      title={level.regular}
                      aria-label={`${level.regular} ${skillValue ?? ""}`}
                    >
                      {skillValue ?? ""}
                    </span>
                    <span
                      role="cell"
                      aria-colindex={5}
                      className="skald-weapon-table__cell skald-weapon-table__cell--half"
                      title={level.hard}
                      aria-label={`${level.hard} ${skillValue ? Math.floor(skillValue / 2) : ""}`}
                    >
                      {skillValue ? Math.floor(skillValue / 2) : ""}
                    </span>
                    <span
                      role="cell"
                      aria-colindex={6}
                      className="skald-weapon-table__cell skald-weapon-table__cell--fifth"
                      title={level.extreme}
                      aria-label={`${level.extreme} ${skillValue ? Math.floor(skillValue / 5) : ""}`}
                    >
                      {skillValue ? Math.floor(skillValue / 5) : ""}
                    </span>
                  </span>
                </span>
                {textField("range", header.range, 9, true)}
                {textField("attacks", header.attacks, 10)}
                {textField("ammo", header.ammo, 11)}
                {textField("malfunction", header.malfunction, 12)}
              </div>

              {editable ? (
                <div role="cell" aria-colindex={13} className="skald-weapon-table__action">
                  <button
                    type="button"
                    className="skald-weapon-table__remove print:hidden"
                    aria-label={t("weaponList.cards.remove", { weapon: displayName })}
                    onClick={() => onRemove(weapon.id)}
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
