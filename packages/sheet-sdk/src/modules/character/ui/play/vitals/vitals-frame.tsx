import type { ReactNode } from "react";
import { useTranslations } from "next-intl";

interface CompactVital {
  id: string;
  name: string;
  current: number;
  max?: number;
}

type VitalsFrameProps = { marker: string } & (
  | { layout: "strip"; items: readonly CompactVital[] }
  | { layout: "wide" | "card"; tiles: readonly ReactNode[]; status: ReactNode; footer?: ReactNode }
);

export function VitalsFrame(props: VitalsFrameProps) {
  const t = useTranslations("sheetPlay.vitals");
  const hook = { [`data-${props.marker}-vitals`]: props.layout };
  if (props.layout === "strip") {
    const count = props.items.length;
    return (
      <div className="grid grid-cols-4 divide-x divide-border border-b border-border py-1.5 text-center" {...hook}
        style={count !== 4 ? { gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` } : undefined}>
        {props.items.map(({ id, name, current, max }) => (
          <p key={id} className="flex flex-col leading-tight" aria-label={max === undefined ? t("valueNoMax", { name, current }) : t("value", { name, current, max })}>
            <span className="text-xs text-muted-foreground">{name}</span>
            <span className="text-base font-medium tabular-nums">{max === undefined ? current : `${current}/${max}`}</span>
          </p>
        ))}
      </div>
    );
  }
  const { layout, tiles, status, footer } = props;
  if (layout === "wide") {
    const count = tiles.length;
    return (
      <section className="grid grid-cols-[repeat(4,minmax(0,1fr))_minmax(14rem,1.2fr)] grid-rows-[auto_1fr] items-start gap-x-4 gap-y-3 rounded-2xl border border-border bg-card p-4"
        aria-label={t("label")} {...hook}
        style={count !== 4 ? { gridTemplateColumns: `repeat(${count}, minmax(0, 1fr)) minmax(14rem, 1.2fr)` } : undefined}>
        <div className="contents">
          {tiles}
          <div className="row-span-2 min-w-0 space-y-2 self-stretch border-l border-border pl-4">{status}</div>
        </div>
        {footer && <div className="col-span-4 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3"
          style={count !== 4 ? { gridColumn: `span ${count}` } : undefined}>{footer}</div>}
      </section>
    );
  }
  return (
    <section className="space-y-3 rounded-2xl border border-border bg-card p-3" aria-label={t("label")} {...hook}>
      <div className="grid grid-cols-2 gap-2">{tiles}</div>
      <div className="flex flex-wrap items-center justify-between gap-2">{status}</div>
    </section>
  );
}
