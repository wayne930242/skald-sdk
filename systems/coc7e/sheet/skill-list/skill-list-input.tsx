"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { cn } from "@skald/sheet-sdk/lib/utils";
import { X } from "lucide-react";
import { useSchemaI18n } from "@skald/sheet-sdk/lib/i18n/use-schema-i18n";
import { useDifficultySupported } from "@skald/sheet-sdk/modules/rolls/ui/hooks/use-difficulty-supported";
import { ImeTextInput } from "@skald/sheet-sdk/components/shared/ime-text-input";
import { SkillListEditor } from "./skill-list-editor";
import {
  parseSkillId,
  type SkillItemRowProps,
  type SkillListInputProps,
} from "./skill-list-model";
import type { SkillItemData } from "@skald/system-coc7e/public/types";

export { skillDisplayName, skillTargetValue } from "./skill-list-model";
export type {
  SkillCategory,
  SkillListInputProps,
  SkillPointsState,
} from "./skill-list-model";
import { CocRollButton } from "../roll-options/coc-roll-button";

export function SkillListInput(props: SkillListInputProps) {
  return <SkillListEditor {...props} SkillItemRow={SkillItemRow} />;
}

// 移除字串中的括號（全形和半形）
function stripBrackets(str: string): string {
  return str.replace(/[()（）\[\]【】]/g, "").trim();
}

// Keep the editable row here so the path-scoped IME lint guard checks its text inputs.
function SkillItemRow({
  skill,
  showBase = true,
  showHalf = true,
  showFifth = true,
  showImproved = true,
  allowRemove = false,
  editable = true,
  isOccupational = false,
  isArchetype = false,
  maxValue: _maxValue = 99,
  viewMode = "print",
  onChange,
  onRemove,
  onRoll,
}: SkillItemRowProps) {
  // web 模式使用更大的字體
  const isWeb = viewMode === "web";
  const textClass = isWeb ? "text-sm" : "text-3xs";
  const smallTextClass = isWeb ? "text-xs" : "text-3xs";
  const { t } = useSchemaI18n();
  const tRenderer = useTranslations("renderer");
  const difficultySupported = useDifficultySupported();

  // 使用 local state 來允許輸入框顯示空白
  // 空白在邏輯上等於基礎值
  const [inputValue, setInputValue] = React.useState<string>(
    String(skill.value),
  );

  // 當外部 skill.value 變化時同步（例如從其他地方修改）
  React.useEffect(() => {
    // value undefined 時顯示空白
    setInputValue(skill.value !== undefined ? String(skill.value) : "");
  }, [skill.value]);

  // 計算實際值：空白（value undefined）視為 baseValue
  const baseValueNum =
    typeof skill.baseValue === "number" ? skill.baseValue : 1;
  const effectiveValue = skill.value ?? baseValueNum;
  const half = Math.floor(effectiveValue / 2);
  const fifth = Math.floor(effectiveValue / 5);

  // 解析技能 ID
  const parsed = parseSkillId(skill.id);

  // 取得技能顯示名稱（優先使用翻譯，否則使用原始名稱）
  const getSkillDisplayName = (s: SkillItemData): string => {
    // 使用 skill name 或 id 作為翻譯 key
    // name 欄位現在存放的是 master ID（如 "charm", "fighting:brawl"）
    const i18nKey = s.name || s.id;

    // 嘗試從翻譯檔取得名稱
    try {
      const fullKey = `skill.${i18nKey}`;
      const translated = t(fullKey);
      // 檢查是否成功翻譯（next-intl 會回傳帶有 namespace 前綴的 key 如果找不到翻譯）
      if (
        translated &&
        !translated.startsWith("skill.") &&
        translated !== fullKey
      ) {
        return translated;
      }
    } catch {
      // 翻譯失敗
    }

    // 如果 name 帶有 unknown_ 前綴，去除之
    const name = s.name || s.id;
    if (name.startsWith("unknown_")) {
      return name.substring(8);
    }
    return name;
  };

  // 取得專門技能的父技能名稱
  const getParentSkillName = (): string | null => {
    if (!skill.isSpecialization || !parsed.parentSkillId) return null;

    // 嘗試從翻譯檔取得父技能名稱
    try {
      const fullKey = `skill.${parsed.parentSkillId}`;
      const translated = t(fullKey);
      if (
        translated &&
        !translated.startsWith("skill.") &&
        translated !== fullKey
      ) {
        return translated;
      }
    } catch {
      // 翻譯失敗
    }
    // 將 snake_case 轉為可讀格式
    return parsed.parentSkillId
      .split("_")
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(" ");
  };

  // 取得專門名稱（不含父技能名稱）
  const getSpecializationOnlyName = (): string => {
    // 如果有自訂的專門名稱，使用它（已去除括號）
    if (skill.specializationName) {
      return stripBrackets(skill.specializationName);
    }

    // 如果是空白欄位，返回空字串讓使用者填入
    if (parsed.isBlankSlot) {
      return "";
    }

    // 如果是特定專門技能（如 fighting:brawl），嘗試翻譯完整 ID
    // 翻譯檔中的 key 是 "fighting:brawl" 這種格式
    const fullKey = skill.name || skill.id;
    try {
      const translated = t(`skill.${fullKey}`);
      if (
        translated &&
        !translated.startsWith("skill.") &&
        translated !== `skill.${fullKey}`
      ) {
        return translated;
      }
    } catch {
      // 翻譯失敗
    }

    // 如果翻譯失敗，使用專門 ID（如 "brawl"）
    if (parsed.specializationId) {
      return parsed.specializationId
        .split("_")
        .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
        .join(" ");
    }

    return "";
  };

  // 處理專門技能名稱變更，自動去除括號
  const handleSpecNameChange = (value: string) => {
    const cleaned = stripBrackets(value);
    onChange("specializationName", cleaned);
  };

  // 判斷是否為需要特殊顯示的專門技能（有父技能）
  const parentSkillName = skill.isSpecialization ? getParentSkillName() : null;
  const specOnlyName = skill.isSpecialization
    ? getSpecializationOnlyName()
    : "";

  // 決定技能行的背景色
  // 職業技能: 藍色, 獎勵技能: 紅色, 兩者都有: 紫色
  const skillBgClass =
    isOccupational && isArchetype
      ? "bg-purple-500/10"
      : isOccupational
        ? "bg-blue-500/10"
        : isArchetype
          ? "bg-red-500/10"
          : "";

  const rollButton = onRoll && (
    <CocRollButton
      ariaLabel={t("skillList.rollSkill", { skill: getSkillDisplayName(skill) })}
      rollName={getSkillDisplayName(skill)}
      targetValue={effectiveValue}
      variant="inline"
      showOnHover
      showDifficulty={difficultySupported}
      className={cn("print:hidden", isWeb ? "ml-1" : "ml-0.5")}
      buttonClassName={cn(
        isWeb ? "h-6 w-6" : "h-5 w-5 pointer-coarse:h-5 pointer-coarse:w-5",
      )}
      onRoll={onRoll}
    />
  );
  const removeButton = allowRemove && (
    <button
      type="button"
      aria-label={tRenderer("removeItem")}
      onClick={onRemove}
      className="reveal-control absolute right-0 top-0 bottom-0 flex items-center justify-center w-4 text-muted-foreground hover:text-destructive hover:bg-destructive/10 group-hover:opacity-100 transition-opacity no-hover:static no-hover:ml-auto print:hidden"
    >
      <X className="w-3 h-3" />
    </button>
  );

  return (
    <div
      className={cn(
        "relative flex items-center gap-0.5 py-[1px] px-1 border-b border-r border-border group min-w-0 overflow-visible",
        textClass,
        isWeb && "py-1 px-2 break-inside-avoid touch:min-h-11",
        // A removable row takes a second line on a narrow phone rather than squeeze its name
        allowRemove && "no-hover:flex-wrap",
        skillBgClass,
      )}
    >
      {/* 成長標記 */}
      {showImproved && (
        <input
          type="checkbox"
          checked={skill.improved || false}
          onChange={(e) => onChange("improved", e.target.checked)}
          disabled={!editable}
          className={cn("flex-shrink-0", isWeb ? "w-4 h-4" : "w-2 h-2")}
        />
      )}

      {/* 技能名稱 */}
      {skill.isSpecialization ? (
        <div className={cn("flex-1 flex items-center min-w-0 gap-0", allowRemove && "no-hover:min-w-20")}>
          {/* 父技能名稱：灰色 */}
          {parentSkillName && (
            <span
              className={cn("text-muted-foreground whitespace-nowrap", smallTextClass)}
            >
              {parentSkillName}:
            </span>
          )}
          {/* 專門名稱輸入框 */}
          <ImeTextInput
            type="text"
            autoComplete="off"
            value={specOnlyName}
            onValueChange={handleSpecNameChange}
            readOnly={!editable}
            placeholder="..."
            className={cn(
              "flex-1 bg-transparent outline-none min-w-[2rem] ml-0.5",
              textClass,
              !editable && "pointer-events-none",
            )}
          />
        </div>
      ) : (
        <span
          className={cn("flex-1 min-w-0 truncate", onRoll && "cursor-pointer", allowRemove && "no-hover:min-w-20")}
          onClick={
            onRoll
              ? () =>
                  void onRoll({
                    bonusDice: 0,
                    difficulty: "regular",
                    flatModifier: 0,
                    extraDice: "",
                  })
              : undefined
          }
        >
          {getSkillDisplayName(skill)}
        </span>
      )}

      {/* 基礎值 */}
      {showBase &&
        (skill.id.startsWith("custom_") && editable ? (
          <input
            type="number"
            autoComplete="off"
            min={0}
            max={99}
            value={skill.baseValue}
            onChange={(e) => {
              const val = parseInt(e.target.value, 10);
              onChange("baseValue", isNaN(val) ? 0 : Math.max(0, val));
            }}
            className={cn(
              "text-muted-foreground text-center flex-shrink-0 bg-transparent outline-none border-b border-dashed border-border [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none",
              smallTextClass,
              isWeb ? "w-10" : "w-6",
            )}
          />
        ) : (
          <span
            className={cn(
              "text-muted-foreground text-center flex-shrink-0",
              smallTextClass,
              isWeb ? "w-8" : "w-5",
            )}
          >
            ({skill.baseValue})
          </span>
        ))}

      {/* 當前值 */}
      <input
        type="number"
        autoComplete="off"
        value={inputValue}
        onChange={(e) => {
          const rawValue = e.target.value;
          setInputValue(rawValue);

          // 空白時不立即更新外部值，讓使用者可以繼續輸入
          if (rawValue === "") {
            return;
          }
          const val = parseInt(rawValue, 10);
          if (!isNaN(val)) {
            onChange("value", val);
          }
        }}
        onBlur={() => {
          // 失焦時，如果是空白則設為基礎值
          if (inputValue === "") {
            const baseVal =
              typeof skill.baseValue === "number" ? skill.baseValue : 1;
            setInputValue(String(baseVal));
            onChange("value", baseVal);
          }
        }}
        readOnly={!editable}
        className={cn(
          "text-center border-b border-foreground print:border-black bg-transparent outline-none flex-shrink-0",
          textClass,
          isWeb ? "w-10" : "w-7",
          "[appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none",
          !editable && "pointer-events-none",
        )}
      />

      {/* 半值 */}
      {showHalf && (
        <span
          className={cn(
            "text-center text-muted-foreground flex-shrink-0",
            isWeb ? "w-6" : "w-4",
          )}
        >
          {half}
        </span>
      )}

      {/* 五分之一值 */}
      {showFifth && (
        <span
          className={cn(
            "text-center text-muted-foreground flex-shrink-0",
            isWeb ? "w-6" : "w-4",
          )}
        >
          {fifth}
        </span>
      )}

      {/* 擲骰按鈕與刪除按鈕：窄手機換行時一起靠右 */}
      {onRoll && allowRemove ? (
        <div className="ml-auto flex shrink-0 items-center gap-0.5 print:hidden">
          {rollButton}
          {removeButton}
        </div>
      ) : (
        <>
          {rollButton}
          {removeButton}
        </>
      )}
    </div>
  );
}
