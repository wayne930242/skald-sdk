import { ActionContextMenu, ActionMenuButton } from "@skald/sheet-sdk/components/ui/action-menu";
import { autoPlace, readingOrder } from "../../domain/board-layout";
import { BoardCard } from "./board-card";
import { boardMenu } from "./board-menu";
import type { CaseBoardCard } from "./case-board";

export function BoardPhoneList({ cards, handoutLabel, onOpen, openLabel }: {
  cards: readonly CaseBoardCard[];
  handoutLabel: string;
  onOpen: (card: CaseBoardCard) => void;
  openLabel: (card: CaseBoardCard) => string;
}) {
  return <ol className="grid grid-cols-1 gap-3" data-testid="board-phone-list">
    {readingOrder(autoPlace(cards)).map(card => {
      const items = boardMenu(card, openLabel(card), onOpen);
      const face = <BoardCard card={card} label={card.kind === "pin" ? card.kindLabel ?? handoutLabel : undefined}
        menu={items.length > 0 && <ActionMenuButton items={items} label={card.menuLabel ?? card.title} />} />;
      return <li key={card.key} className="relative min-w-0">
        {card.opens ? <>{face}<ActionContextMenu items={items}><button type="button" onClick={() => onOpen(card)} aria-label={openLabel(card)} className="absolute inset-0 rounded-md focus-visible:outline-2 focus-visible:outline-ring" /></ActionContextMenu></>
          : <ActionContextMenu items={items}><div>{face}</div></ActionContextMenu>}
      </li>;
    })}
  </ol>;
}
