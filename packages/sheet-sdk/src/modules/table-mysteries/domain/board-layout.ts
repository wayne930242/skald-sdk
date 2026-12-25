import type { Position } from "./model";
export interface BoardItem {
  key: string;
  at: string;
  position: Position | null;
}
export const GRID = {
  width: 24,
  height: 96,
  cardWidth: 6,
  cardHeight: 4,
} as const;
const axis = (n: number, max: number) =>
  Math.max(0, Math.min(max, Number.isFinite(n) ? Math.trunc(n) : 0));
export function clamp({ x, y }: Position): Position {
  return { x: axis(x, 18), y: axis(y, 92) };
}
export function keyboardStep(
  p: Position,
  arrow: "left" | "right" | "up" | "down",
  shift = false,
): Position {
  const step = shift ? GRID.cardWidth : 1;
  return clamp({
    x: p.x + (arrow === "right" ? step : arrow === "left" ? -step : 0),
    y: p.y + (arrow === "down" ? step : arrow === "up" ? -step : 0),
  });
}
const byTime = (a: BoardItem, b: BoardItem) =>
  Date.parse(a.at) - Date.parse(b.at) ||
  (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
export function readingOrder<T extends BoardItem & { position: Position }>(
  cards: readonly T[],
): T[] {
  return [...cards].sort(
    (a, b) =>
      a.position.y - b.position.y ||
      a.position.x - b.position.x ||
      byTime(a, b),
  );
}
export function autoPlace<T extends BoardItem>(cards: readonly T[]) {
  const placed = cards.flatMap((c) =>
    c.position ? [{ ...c, position: c.position }] : [],
  );
  for (const c of cards.filter((c) => !c.position).sort(byTime)) {
    let first: Position | undefined;
    for (let y = 0; y <= 92 && !first; y += 4)
      for (let x = 0; x <= 18; x += 6) {
        if (
          !placed.some(
            (p) =>
              Math.abs(p.position.x - x) < 6 && Math.abs(p.position.y - y) < 4,
          )
        ) {
          first = { x, y };
          break;
        }
      }
    // Off-grid placed cards can intersect several slots. Overlap is legal on a full wall.
    placed.push({ ...c, position: first ?? { x: 18, y: 92 } });
  }
  return readingOrder(placed);
}
/** The fewest grid columns a wide board shows: three cards fill its width. */
export const MIN_VISIBLE_COLUMNS = GRID.cardWidth * 3;
/**
 * How many of the grid's columns a wide board spreads over its width: through the rightmost card's
 * edge, at least three cards' worth. A few cards then fill the row instead of a quarter each;
 * positions stay grid cells, so every viewer keeps the same arrangement.
 */
export function visibleColumns(cards: readonly { position: Position }[]): number {
  const right = Math.max(0, ...cards.map((card) => card.position.x + GRID.cardWidth));
  return Math.min(GRID.width, Math.max(MIN_VISIBLE_COLUMNS, right));
}
/**
 * How many earlier cards (in the order given) sit on exactly the same cell as each card: the
 * board draws a card that many small steps down and right, so a stack stays readable.
 */
export function stackDepths<T extends { key: string; position: Position }>(cards: readonly T[]): Map<string, number> {
  const seen = new Map<string, number>();
  const depths = new Map<string, number>();
  for (const card of cards) {
    const cell = `${card.position.x},${card.position.y}`;
    const depth = seen.get(cell) ?? 0;
    depths.set(card.key, depth);
    seen.set(cell, depth + 1);
  }
  return depths;
}
