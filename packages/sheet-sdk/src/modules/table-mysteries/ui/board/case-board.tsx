"use client";

import { useId, useRef, useState } from "react";
import { cn } from "@skald/sheet-sdk/lib/utils";
import { autoPlace, GRID, stackDepths, visibleColumns, type BoardItem } from "../../domain/board-layout";
import type { Position } from "../../domain/model";
import { BoardCard, type BoardCardData } from "./board-card";
import { boardMenu } from "./board-menu";
import { BoardPhoneList } from "./board-phone-list";
import { ActionContextMenu, ActionMenuButton, type ActionList } from "@skald/sheet-sdk/components/ui/action-menu";
import { DRAG_THRESHOLD, useBoardDrag } from "./use-board-drag";
import { useBoardKeys } from "./use-board-keys";

export interface CaseBoardCard extends BoardCardData, Omit<BoardItem, "key"> {
  /** Tapping or Enter opens the card (a handout opens in the notes). */
  readonly opens?: boolean;
  readonly menuItems?: ActionList;
  readonly menuLabel?: string;
  readonly openMenuLabel?: string;
}

/** One grid row in pixels; a card is `GRID.cardHeight` rows tall. */
export const CELL_HEIGHT = 44;
/** How far each card of a stack on one cell is drawn down and right. */
const STACK_STEP = 10;

export interface CaseBoardProps {
  readonly cards: readonly CaseBoardCard[];
  /** The board's accessible name. */
  readonly label: string;
  readonly emptyText: string;
  readonly handoutLabel: string;
  /** The viewer may arrange the board (ADR 0026 Q4: GM runners and players, not spectators). */
  readonly canArrange: boolean;
  /** A phone: one column in reading order, no dragging. */
  readonly phone: boolean;
  /** What the arrow keys and Enter do, for screen readers. */
  readonly keyHelp: string;
  /** What a card's role is called (「可移動的卡片」). */
  readonly cardRole: string;
  /** Read out after a card moved. */
  readonly movedText: (position: Position) => string;
  readonly openLabel: (card: CaseBoardCard) => string;
  /** Sends the move; the card stays where it was put until the promise settles. */
  readonly onMove: (card: CaseBoardCard, position: Position) => Promise<unknown>;
  readonly onOpen: (card: CaseBoardCard) => void;
}

/**
 * The case board (ADR 0026 §案件板組件): cards on a 24-wide grid, a card 6 × 4 cells, spread over
 * the columns in use (`visibleColumns`: three cards fill the width). Placed cards
 * keep their cell (overlap allowed, stacks drawn slightly apart); the rest go where `autoPlace`
 * puts them. Whoever may arrange drags a card (one move on release) or moves a focused card with
 * the arrow keys (Shift for a card's width). Data-agnostic: it knows cards, not clues or handouts.
 */
export function CaseBoard(props: CaseBoardProps) {
  const { cards, label, emptyText, handoutLabel, phone } = props;
  return (
    <section
      aria-label={label}
      data-testid="case-board"
      className="rounded-lg border border-border/60 bg-muted/40 bg-[radial-gradient(var(--color-border)_1px,transparent_1px)] bg-size-[12px_12px] p-3"
    >
      {cards.length === 0 ? (
        <p className="px-2 py-8 text-center text-sm text-muted-foreground">{emptyText}</p>
      ) : phone ? (
        <BoardPhoneList cards={cards} handoutLabel={handoutLabel} onOpen={props.onOpen} openLabel={props.openLabel} />
      ) : (
        <ArrangedBoard {...props} />
      )}
    </section>
  );
}

function ArrangedBoard({ cards, handoutLabel, canArrange, keyHelp, cardRole, movedText, openLabel, onMove, onOpen }: CaseBoardProps) {
  const helpId = useId();
  const boardRef = useRef<HTMLDivElement>(null);
  const [pending, setPending] = useState<Readonly<Record<string, Position>>>({});
  const [announcement, setAnnouncement] = useState("");
  const placed = autoPlace(cards.map((card) => (pending[card.key] ? { ...card, position: pending[card.key] } : card)));
  const byKey = new Map(placed.map((card) => [card.key, card]));
  const depths = stackDepths(placed);
  const rows = Math.max(GRID.cardHeight * 2, ...placed.map((card) => card.position.y + GRID.cardHeight));
  const columns = visibleColumns(placed);

  const place = (key: string, position: Position) => setPending((current) => ({ ...current, [key]: position }));
  const send = (key: string, position: Position) => {
    const card = byKey.get(key);
    if (!card) return;
    place(key, position);
    setAnnouncement(movedText(position));
    void onMove(card, position).finally(() => setPending(({ [key]: _settled, ...rest }) => rest));
  };
  const open = (key: string) => {
    const card = byKey.get(key);
    if (card?.opens) onOpen(card);
  };
  const { drag, handlers: dragHandlers } = useBoardDrag({
    enabled: canArrange,
    cell: () => ({ width: (boardRef.current?.clientWidth || columns * 40) / columns, height: CELL_HEIGHT }),
    onDrop: send,
    onTap: open,
  });
  const { handlers: keyHandlers } = useBoardKeys({ enabled: canArrange, onStep: place, onCommit: send, onOpen: open });

  return (
    <>
      <p id={helpId} className="sr-only">{keyHelp}</p>
      <p className="sr-only" aria-live="polite">{announcement}</p>
      <div ref={boardRef} className="relative w-full" style={{ height: rows * CELL_HEIGHT + STACK_STEP * 2 }} data-testid="case-board-grid">
        {placed.map((card) => {
          const depth = depths.get(card.key) ?? 0;
          const dragging = drag?.key === card.key ? drag : null;
          const interactive = canArrange || card.opens;
          const items = boardMenu(card, openLabel(card), onOpen);
          const pointer = dragHandlers(card.key, card.position);
          return (
            <ActionContextMenu key={card.key} items={items} dragThreshold={canArrange ? DRAG_THRESHOLD : undefined}
              onOpenChange={open => { if (open) pointer.onPointerCancel(); }}>
            <div
              data-testid="case-board-slot"
              data-card-key={card.key}
              data-x={card.position.x}
              data-y={card.position.y}
              tabIndex={interactive ? 0 : undefined}
              role={interactive ? "group" : undefined}
              aria-roledescription={canArrange ? cardRole : undefined}
              aria-label={interactive ? openLabel(card) : undefined}
              aria-describedby={canArrange ? helpId : undefined}
              className={cn(
                "absolute p-1.5 outline-none focus-visible:z-40 focus-visible:[&>article]:ring-2 focus-visible:[&>article]:ring-ring",
                canArrange && "cursor-grab touch-none select-none",
                dragging && "cursor-grabbing",
                !canArrange && card.opens && "cursor-pointer",
              )}
              style={{
                left: `${(card.position.x / columns) * 100}%`,
                top: card.position.y * CELL_HEIGHT + depth * STACK_STEP,
                width: `${(GRID.cardWidth / columns) * 100}%`,
                height: GRID.cardHeight * CELL_HEIGHT,
                marginLeft: depth * STACK_STEP,
                zIndex: dragging ? 50 : depth + 1,
                transform: dragging ? `translate(${dragging.dx}px, ${dragging.dy}px)` : undefined,
              }}
              onContextMenu={event => { if (dragging) event.preventDefault(); }}
              {...pointer}
              {...keyHandlers(card.key, card.position)}
            >
              <BoardCard card={card} fill label={card.kind === "pin" ? card.kindLabel ?? handoutLabel : undefined}
                menu={items.length > 0 && <ActionMenuButton items={items} label={card.menuLabel ?? card.title} />} />
            </div>
            </ActionContextMenu>
          );
        })}
      </div>
    </>
  );
}
