import type { ButtonHTMLAttributes, ComponentType, ReactNode } from "react";
import { cn } from "@skald/sheet-sdk/lib/utils";

export interface StatTileModel {
  id: string;
  label: string;
  value: number;
  sub: ReactNode;
  roll?: { label: string; buttonProps: ButtonHTMLAttributes<HTMLButtonElement>; hasOptions?: boolean };
  edit?: { label: string; open: () => void };
}

interface TileProps<T extends StatTileModel> {
  marker: string;
  tile: T;
}

const TILE = "flex min-h-[4.5rem] w-full flex-col items-center justify-center gap-0.5 rounded-xl bg-muted/50 px-1 py-1.5 text-center";
const LONG_PRESS = "touch-manipulation select-none [-webkit-touch-callout:none]";

export function StatTile({ marker, tile }: TileProps<StatTileModel>) {
  const { id, label, value, sub, roll, edit } = tile;
  const hook = { [`data-${marker}-attribute`]: id };
  const body = (
    <>
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className="text-2xl font-semibold leading-tight tabular-nums">{value}</span>
      <span className="text-xs text-muted-foreground tabular-nums">{sub}</span>
    </>
  );
  if (edit) return (
    <button type="button" className={cn(TILE, "border border-dashed border-border transition-colors hover:bg-muted")}
      aria-label={edit.label} {...hook} onClick={edit.open}>{body}</button>
  );
  if (roll) return (
    <button type="button" className={cn(TILE, "transition-colors hover:bg-muted", roll.hasOptions && LONG_PRESS)}
      aria-label={roll.label} {...hook} {...roll.buttonProps}>{body}</button>
  );
  return <div className={TILE} {...hook}>{body}</div>;
}

interface StatTileGridProps<T extends StatTileModel> {
  marker: string;
  title: string;
  hint: string;
  tiles: readonly T[];
  className?: string;
  /** Bind a system's per-tile roll hooks or dialogs around StatTile. */
  Tile?: ComponentType<TileProps<T>>;
}

export function StatTileGrid<T extends StatTileModel>({ marker, title, hint, tiles, className, Tile = StatTile }: StatTileGridProps<T>) {
  return (
    <section className={cn("space-y-2", className)} aria-label={title} {...{ [`data-${marker}-attributes`]: true }}>
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="text-sm font-semibold">{title}</h3>
        <span className="text-xs text-muted-foreground">{hint}</span>
      </div>
      <div className="grid grid-cols-4 gap-2">
        {tiles.map((tile) => <Tile key={tile.id} marker={marker} tile={tile} />)}
      </div>
    </section>
  );
}
