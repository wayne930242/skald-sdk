/** Game rules translated into visual encodings. Components own geometry and interaction. */
export interface RelationsPresentation<Entity, Tie> {
  nodeStyle(entity: Entity): { shape: "circle" | "diamond"; size: number; filled: boolean };
  tieStyle(tie: Tie): { line: "solid" | "dashed" | "double"; color: string; arrow: boolean; showValue: boolean } | null;
  side(tie: Tie): "left" | "right" | null;
  boardAxes: {
    readonly columns: readonly number[];
    danger(row: number, column: number, centreRow: number): boolean;
  };
  scaleLabelKey(value: number): string;
  /** Short text inside a node, such as a tier; null for none. */
  nodeBadge?(entity: Entity): string | null;
  /** The words of the map layers (ADR 0023 §補記：圖層); without them the System has no relations layers. */
  mapWords?: RelationsMapWords<Entity, Tie>;
}

/** Reads one of the System's messages (its own namespace), with ICU values. */
export type RelationsTranslate = (key: string, values?: Readonly<Record<string, string | number>>) => string;

/**
 * What the relations layers and a node's card say, from the System's messages: message keys for the
 * fixed words, and functions for the words that depend on an entity or a tie.
 */
export interface RelationsMapWords<Entity, Tie> {
  /** The layer menu's group heading, the entities layer (such as 派系) and the ties layer (such as 張力). */
  readonly layerKeys: { readonly group: string; readonly entities: string; readonly ties: string };
  /** The card's ties heading, what it says without one, the GM-only mark and its two buttons. */
  readonly cardKeys: {
    readonly ties: string;
    readonly noTies: string;
    readonly gmOnly: string;
    readonly centre: string;
    readonly detail: string;
  };
  /** A node's accessible name, the word above its name in the card, and the facts the card lists. */
  node(entity: Entity, name: string, t: RelationsTranslate): {
    readonly aria: string;
    readonly kicker: string;
    readonly facts: readonly { readonly label: string; readonly value: string }[];
  };
  /** A tie in words, such as 「+2 友好」. */
  tie(tie: Tie, t: RelationsTranslate): string;
}
