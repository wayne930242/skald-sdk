import type { ActionList } from "@skald/sheet-sdk/components/ui/action-menu";
import type { CaseBoardCard } from "./case-board";

export function boardMenu(card: CaseBoardCard, openLabel: string, onOpen: (card: CaseBoardCard) => void): ActionList {
  return [
    ...(card.opens
      ? [
          {
            kind: "item" as const,
            id: "open",
            label: card.openMenuLabel ?? openLabel,
            movesFocus: true,
            onSelect: () => onOpen(card),
          },
        ]
      : []),
    ...(card.menuItems ?? []),
  ];
}
