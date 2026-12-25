import { createContext, createElement, useContext, type ReactNode } from "react";
import { Clock, FileText, Image, KeyRound, Mail, MapPin, Package, Paperclip, Search, Ticket, type LucideIcon } from "lucide-react";
import { CardImage } from "./card-image";
import { cn } from "@skald/sheet-sdk/lib/utils";
import type { CLUE_ICONS } from "../../domain/model";

/** The level of a card's title where the board sits: h3 by default, h4 under a host's h3 board heading. */
export const BoardCardHeading = createContext<"h3" | "h4">("h3");

/** One card on a case board; the board knows nothing of clues, handouts or RPCs (ADR 0026 §案件板組件). */
export interface BoardCardData {
  readonly key: string;
  readonly kind: "clue" | "pin";
  readonly title: string;
  readonly body?: string;
  readonly icon?: (typeof CLUE_ICONS)[number];
  /** The host's own icon for the card (a handout's page type), drawn instead of `icon`. */
  readonly glyph?: ReactNode;
  /** A thumbnail (a handout's first image). */
  readonly imageSrc?: string;
  /** A short line under the card's text (a time, a citation). */
  readonly meta?: string;
  /** A state word shown as a badge (a revoked handout). */
  readonly badge?: string;
  /** What a pinned card says it is, instead of the board's handout label (a team handbook page). */
  readonly kindLabel?: string;
  /** Buttons on the card (take a handout down); pressing them never drags the card. */
  readonly actions?: ReactNode;
}

const ICONS: Record<(typeof CLUE_ICONS)[number] | "handout" | "clue", LucideIcon> = {
  handout: Paperclip,
  clue: Search,
  ticket: Ticket,
  letter: Mail,
  key: KeyRound,
  clock: Clock,
  photo: Image,
  document: FileText,
  object: Package,
  place: MapPin,
};

/** Three paper tints; status never shows through the border (ui-design rule). */
const TINTS = ["bg-chart-2/15", "bg-chart-1/15", "bg-chart-3/15"] as const;

/**
 * A card's paper tint, from its key alone: it keeps its colour wherever it is moved and on every
 * viewer's board, whatever else is on it.
 */
export function cardTint(key: string): (typeof TINTS)[number] {
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  return TINTS[hash % TINTS.length];
}

/** A card's icon: a clue's own, a plain one for a clue without, a paperclip for a handout. */
export function CardIcon({ card, className }: { card: Pick<BoardCardData, "kind" | "icon">; className?: string }) {
  const Icon = ICONS[card.kind === "pin" ? "handout" : card.icon ?? "clue"];
  return <Icon className={className} aria-hidden="true" />;
}

/**
 * A card's face. On a wide board it fills its tile; on a phone's single column its icon sits beside
 * the title. A handout card is tinted like paper too, and says it is a handout.
 */
export function BoardCard({ card, label, menu, fill = false }: {
  menu?: ReactNode;
  card: BoardCardData;
  /** What a handout card says it is. */
  label?: string;
  /** Fill a fixed tile on the arranged board (the text is clipped, not the tile grown). */
  fill?: boolean;
}) {
  const heading = useContext(BoardCardHeading);
  const menuTrigger = menu && <div className="relative z-10 ml-auto shrink-0" onPointerDown={event => event.stopPropagation()}>{menu}</div>;
  return (
    <article
      data-testid="board-card"
      data-card-key={card.key}
      className={cn(
        "relative flex min-w-0 flex-col gap-2 rounded-md border border-border/60 bg-card shadow-xs",
        fill ? "h-full gap-1.5 overflow-hidden p-3" : "p-4 sm:min-h-40",
      )}
    >
      <span aria-hidden="true" className={cn("pointer-events-none absolute inset-0 rounded-md", cardTint(card.key))} />
      {/* the pin on top is decoration */}
      <span aria-hidden="true" className="absolute left-1/2 top-1.5 size-1.5 -translate-x-1/2 rounded-full bg-foreground/70" />
      {fill ? (
        // A tile: the icon and any thumbnail share the top row, so the title keeps the tile's width.
        <div className="relative flex shrink-0 flex-col gap-1.5">
          <div className="flex items-start justify-between gap-2">
            <span className="shrink-0 text-primary [&>svg]:size-6">{card.glyph ?? <CardIcon card={card} className="size-6" />}</span>
            {card.imageSrc && <CardImage src={card.imageSrc} className="size-10 shrink-0 rounded object-cover" />}
            {menuTrigger}
          </div>
          {createElement(heading, { className: "line-clamp-2 font-serif text-base font-semibold leading-snug break-words" }, card.title)}
        </div>
      ) : (
        <div className="relative flex shrink-0 items-start gap-3">
          <div className="flex min-w-0 flex-1 items-center gap-3 sm:flex-col sm:items-start">
            <span className="shrink-0 text-primary [&>svg]:size-6">
              {card.glyph ?? <CardIcon card={card} className="size-6" />}
            </span>
            {createElement(heading, { className: "font-serif text-lg font-semibold leading-snug break-words" }, card.title)}
          </div>
          {card.imageSrc && <CardImage src={card.imageSrc} className="size-14 shrink-0 rounded object-cover" />}
          {menuTrigger}
        </div>
      )}
      {(label || card.badge) && (
        <p className="relative flex shrink-0 flex-wrap items-center gap-2 text-xs font-medium text-muted-foreground">
          {label && <span>{label}</span>}
          {card.badge && <span className="rounded-full bg-destructive/10 px-2 py-0.5 text-destructive">{card.badge}</span>}
        </p>
      )}
      {card.body && (
        <p className={cn("relative min-h-0 whitespace-pre-wrap break-words text-sm text-foreground/80", fill && "line-clamp-2 shrink")}>
          {card.body}
        </p>
      )}
      {(card.meta || card.actions) && (
        <div className="relative mt-auto flex shrink-0 items-center justify-between gap-2 pt-1">
          {card.meta && <p className="text-xs text-muted-foreground">{card.meta}</p>}
          {card.actions && (
            <div className="relative z-10 ml-auto flex gap-1" onPointerDown={(event) => event.stopPropagation()}>{card.actions}</div>
          )}
        </div>
      )}
    </article>
  );
}
