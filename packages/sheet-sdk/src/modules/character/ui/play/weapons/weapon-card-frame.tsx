import { copyListSeparator } from "@skald/sheet-sdk/i18n/copy-separators";
import type { ReactNode } from "react";

/** One action tile of a weapon card (attack, damage): a 64 px block, value over a caption. */
export const WEAPON_TILE_CLASS = "flex min-h-16 min-w-0 flex-col items-start justify-center gap-0.5 rounded-xl bg-muted/60 px-4 py-2 text-left";

interface WeaponCardFrameProps {
  marker: string;
  id: string;
  title: string;
  meta: readonly string[];
  locale?: string;
  /** A control beside the title (the card's ✎). */
  action?: ReactNode;
  actions: ReactNode;
  ammo?: ReactNode;
  alert?: ReactNode;
  dialog?: ReactNode;
}

export function WeaponCardFrame({ marker, id, title, meta, locale = "en", action, actions, ammo, alert, dialog }: WeaponCardFrameProps) {
  return (
    <li className="space-y-3 rounded-2xl border border-border bg-card p-4" {...{ [`data-${marker}-weapon-card`]: id }}>
      {action ? (
        <div className="flex items-start gap-2">
          <Title title={title} meta={meta} locale={locale} />
          <div className="shrink-0">{action}</div>
        </div>
      ) : <Title title={title} meta={meta} locale={locale} />}
      <div className="grid grid-cols-2 gap-2">{actions}</div>
      {ammo}
      {alert}
      {dialog}
    </li>
  );
}

function Title({ title, meta, locale }: { title: string; meta: readonly string[]; locale: string }) {
  const separator = copyListSeparator(locale);
  return (
    <div className="min-w-0 flex-1">
      <h3 className="truncate text-lg font-semibold">{title}</h3>
      {meta.length > 0 && <p className="text-sm text-muted-foreground">{meta.join(separator)}</p>}
    </div>
  );
}
