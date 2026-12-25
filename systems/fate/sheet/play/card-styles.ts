/**
 * Shared frames of the B view (direction 「梯度與代幣」), kept in one place so the slots of other
 * tasks match the shell without importing its components. Controls come from `components/ui`.
 */
export const CARD = "min-w-0 rounded-xl border border-border bg-card p-3 @3xl:p-4";
export const CARD_TITLE = "font-display text-lg leading-tight @3xl:text-xl";
export const CARD_HEAD = "mb-2 flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1";
export const MUTED = "text-sm text-muted-foreground";
/** A skill on the ladder: the same frame whether or not a roll trigger wraps it. */
export const SKILL_CHIP =
  "inline-flex min-h-11 max-w-full items-center rounded-lg border border-border bg-muted/40 px-3 text-sm [overflow-wrap:anywhere] @3xl:min-h-8";
/** The tarot-like aspect card: a double frame with a warm wash. */
export const ASPECT_CARD =
  "relative flex min-w-0 flex-col rounded-xl border border-accent/40 bg-gradient-to-b from-accent/10 via-card to-card p-1.5 shadow-sm";
export const ASPECT_CARD_INNER = "flex min-h-full flex-1 flex-col gap-2 rounded-lg border border-accent/25 px-3 pb-2 pt-2.5";
