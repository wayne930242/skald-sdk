"use client";

import * as React from "react";
import { createPortal } from "react-dom";
import { Slot } from "@radix-ui/react-slot";
import { ChevronDown, ChevronRight, MoreHorizontal, type LucideIcon } from "lucide-react";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import {
  ContextMenu,
  ContextMenuCheckboxItem,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from "@skald/sheet-sdk/components/ui/context-menu";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@skald/sheet-sdk/components/ui/dropdown-menu";
import { useLongPress, type LongPressPoint } from "@skald/sheet-sdk/components/ui/use-long-press";
import { cn } from "@skald/sheet-sdk/lib/utils";

/**
 * One entity's actions, defined once and drawn by both shells: the visible ⋯ dropdown
 * (`ActionMenuButton`) and the right-click / long-press / Shift+F10 / menu-key menu
 * (`ActionContextMenu`). Callers build the list with their existing permission gates and pass
 * localized labels; a `link`'s `href` is already locale-prefixed. An item whose action moves focus
 * (into a field or another panel) sets `movesFocus`: it then runs once the menu has closed, and the
 * menu does not take focus back to its trigger.
 */
export type ActionItem =
  | { kind: "item"; id: string; label: string; icon?: LucideIcon; onSelect(): void; destructive?: boolean; disabled?: boolean; hint?: string; movesFocus?: boolean }
  | { kind: "check"; id: string; label: string; checked: boolean; onCheckedChange(value: boolean): void; disabled?: boolean; hint?: string }
  | { kind: "sub"; id: string; label: string; icon?: LucideIcon; items: readonly ActionItem[] }
  | { kind: "disclosure"; id: string; label: string; icon?: LucideIcon; items: readonly ActionItem[] }
  | { kind: "link"; id: string; label: string; icon?: LucideIcon; href: string; newTab?: boolean }
  | { kind: "separator"; id: string };
export type ActionList = readonly ActionItem[];

/** The list as drawn: empty sub menus dropped, and no separator first, last or next to another. */
function tidy(items: ActionList): ActionItem[] {
  const kept: ActionItem[] = [];
  for (const item of items) {
    if (item.kind === "sub" || item.kind === "disclosure") {
      const inner = tidy(item.items);
      if (inner.length > 0) kept.push({ ...item, items: inner });
    } else if (item.kind !== "separator" || (kept.length > 0 && kept[kept.length - 1].kind !== "separator")) {
      kept.push(item);
    }
  }
  while (kept.length > 0 && kept[kept.length - 1].kind === "separator") kept.pop();
  return kept;
}

function offersLink(items: ActionList): boolean {
  return items.some((item) => item.kind === "link" || ((item.kind === "sub" || item.kind === "disclosure") && offersLink(item.items)));
}

const SHELLS = {
  dropdown: {
    Item: DropdownMenuItem,
    CheckboxItem: DropdownMenuCheckboxItem,
    Separator: DropdownMenuSeparator,
    Sub: DropdownMenuSub,
    SubTrigger: DropdownMenuSubTrigger,
    SubContent: DropdownMenuSubContent,
  },
  context: {
    Item: ContextMenuItem,
    CheckboxItem: ContextMenuCheckboxItem,
    Separator: ContextMenuSeparator,
    Sub: ContextMenuSub,
    SubTrigger: ContextMenuSubTrigger,
    SubContent: ContextMenuSubContent,
  },
} as const;

function Hint({ text }: { text?: string }) {
  return text ? <span className="ml-auto pl-4 text-xs text-muted-foreground">{text}</span> : null;
}

/** Runs a `movesFocus` action after the menu closed; without it (a host's own menu) at once. */
type Defer = (run: () => void) => void;
const runNow: Defer = (run) => run();

function Disclosure({ item, shell, defer }: {
  item: Extract<ActionItem, { kind: "disclosure" }>;
  shell: keyof typeof SHELLS;
  defer: Defer;
}) {
  const [expanded, setExpanded] = React.useState(false);
  const Item = SHELLS[shell].Item;
  const Icon = item.icon;
  const Chevron = expanded ? ChevronDown : ChevronRight;
  return <>
    <Item data-action-id={item.id} aria-expanded={expanded} onSelect={event => {
      event.preventDefault();
      setExpanded(value => !value);
    }}>
      {Icon && <Icon aria-hidden />}<span className="min-w-0 break-words">{item.label}</span><Chevron aria-hidden className="ml-auto" />
    </Item>
    {expanded && <div role="group" aria-label={item.label} className="ps-4">
      {item.items.map(child => renderItem(child, shell, defer))}
    </div>}
  </>;
}

function renderItem(item: ActionItem, shell: keyof typeof SHELLS, defer: Defer): React.ReactNode {
  const parts = SHELLS[shell];
  switch (item.kind) {
    case "item": {
      const Icon = item.icon;
      return (
        <parts.Item
          key={item.id}
          data-action-id={item.id}
          variant={item.destructive ? "destructive" : "default"}
          disabled={item.disabled}
          onSelect={() => (item.movesFocus ? defer(() => item.onSelect()) : item.onSelect())}
        >
          {Icon && <Icon aria-hidden />}
          <span className="min-w-0 break-words">{item.label}</span>
          <Hint text={item.hint} />
        </parts.Item>
      );
    }
    case "check":
      return (
        <parts.CheckboxItem
          key={item.id}
          data-action-id={item.id}
          checked={item.checked}
          disabled={item.disabled}
          onCheckedChange={(value) => item.onCheckedChange(value === true)}
        >
          <span className="min-w-0 break-words">{item.label}</span>
          <Hint text={item.hint} />
        </parts.CheckboxItem>
      );
    case "disclosure":
      return <Disclosure key={item.id} item={item} shell={shell} defer={defer} />;
    case "sub": {
      const Icon = item.icon;
      return (
        <parts.Sub key={item.id}>
          <parts.SubTrigger data-action-id={item.id} className="gap-2">
            {Icon && <Icon aria-hidden />}
            <span className="min-w-0 break-words">{item.label}</span>
          </parts.SubTrigger>
          <parts.SubContent className="max-w-[calc(100vw-1rem)]" collisionPadding={8}>{item.items.map((inner) => renderItem(inner, shell, defer))}</parts.SubContent>
        </parts.Sub>
      );
    }
    case "link": {
      const Icon = item.icon;
      return (
        <parts.Item key={item.id} data-action-id={item.id} asChild>
          <a href={item.href} target={item.newTab ? "_blank" : undefined} rel={item.newTab ? "noopener noreferrer" : undefined}>
            {Icon && <Icon aria-hidden />}
            <span className="min-w-0 break-words">{item.label}</span>
          </a>
        </parts.Item>
      );
    }
    case "separator":
      return <parts.Separator key={item.id} data-action-id={item.id} />;
  }
}

/** The list's items inside a menu the caller already has open (a sheet's own ⋯), in that menu's shell. */
export function ActionMenuItems({ items, shell }: { items: ActionList; shell: "dropdown" | "context" }) {
  return <>{tidy(items).map((item) => renderItem(item, shell, runNow))}</>;
}

/**
 * A menu's `movesFocus` action, held until the menu has closed: Radix's modal menu traps focus while
 * open and returns it to the trigger on close, which would undo the focus the action gives. A given
 * `trigger` has focus as the action runs, so a dialog the action opens can hand it back.
 */
function useAfterClose(trigger?: React.RefObject<HTMLElement | null>) {
  const pending = React.useRef<(() => void) | null>(null);
  const defer = React.useCallback<Defer>((run) => {
    pending.current = run;
  }, []);
  const onCloseAutoFocus = (event: Event) => {
    const run = pending.current;
    if (!run) return;
    pending.current = null;
    event.preventDefault();
    trigger?.current?.focus();
    run();
  };
  return { defer, onCloseAutoFocus };
}

/** A lazy Radix root did not hear the key that mounted it. Match a keyboard-opened menu. */
function useKeyboardEntry() {
  const keyboard = React.useRef(false);
  const onFocus = (event: React.FocusEvent<HTMLElement>) => {
    if (!keyboard.current || event.target !== event.currentTarget) return;
    keyboard.current = false;
    event.currentTarget.querySelector<HTMLElement>('[role^="menuitem"]:not([data-disabled])')?.focus();
  };
  const setKeyboard = (value: boolean) => {
    keyboard.current = value;
  };
  return { setKeyboard, onFocus };
}

/** The visible ⋯ that opens the list as a dropdown. Draws nothing when no action is left. */
export function ActionMenuButton({
  items,
  label,
  className,
  align = "end",
  tabIndex,
  onOpenChange,
}: {
  items: ActionList;
  /** The button's accessible name, e.g. 「訊息動作」. */
  label: string;
  className?: string;
  align?: "start" | "end";
  tabIndex?: number;
  onOpenChange?(open: boolean): void;
}) {
  const shown = tidy(items);
  const afterClose = useAfterClose();
  const [mounted, setMounted] = React.useState(false);
  const [open, setOpen] = React.useState(false);
  const entry = useKeyboardEntry();
  if (shown.length === 0) return null;
  const changeOpen = (next: boolean) => {
    setOpen(next);
    onOpenChange?.(next);
  };
  const button = <Button type="button" variant="ghost" size="icon-sm" tabIndex={tabIndex} aria-label={label} title={label} className={cn("pointer-coarse:size-11", className)}>
    <MoreHorizontal aria-hidden />
  </Button>;
  if (!mounted) {
    const firstOpen = (keyboard: boolean) => {
      entry.setKeyboard(keyboard);
      setMounted(true);
      changeOpen(true);
    };
    return <Slot aria-haspopup="menu" aria-expanded={false} data-state="closed"
      onPointerDown={event => {
        if (event.button !== 0 || event.ctrlKey) return;
        event.preventDefault();
        firstOpen(false);
      }}
      onKeyDown={event => {
        if (!["Enter", " ", "ArrowDown"].includes(event.key)) return;
        event.preventDefault();
        firstOpen(true);
      }}
    >{button}</Slot>;
  }
  return (
    <DropdownMenu open={open} onOpenChange={changeOpen}>
      <DropdownMenuTrigger asChild>{button}</DropdownMenuTrigger>
      <DropdownMenuContent className="max-w-[calc(100vw-1rem)]" collisionPadding={8} align={align} onFocus={entry.onFocus} onCloseAutoFocus={afterClose.onCloseAutoFocus}>
        {shown.map((item) => renderItem(item, "dropdown", afterClose.defer))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * A whole element as the menu's button (a row, a card): a press opens the list under it. A finger
 * opens it on the tap, not on touching down, so a page of such rows still scrolls. With no action
 * left the element stands alone. `children` is one button that takes a ref and passes props on.
 */
export function ActionMenu({ items, children, align = "start", onOpenChange }: {
  items: ActionList;
  children: React.ReactElement;
  align?: "start" | "end";
  onOpenChange?(open: boolean): void;
}) {
  const shown = tidy(items);
  const trigger = React.useRef<HTMLButtonElement>(null);
  const afterClose = useAfterClose(trigger);
  const [open, setOpen] = React.useState(false);
  const touched = React.useRef(false);
  if (shown.length === 0) return children;
  const changeOpen = (next: boolean) => {
    setOpen(next);
    onOpenChange?.(next);
  };
  return (
    <DropdownMenu open={open} onOpenChange={changeOpen}>
      <DropdownMenuTrigger
        ref={trigger}
        asChild
        onPointerDown={(event) => {
          touched.current = event.pointerType === "touch" || event.pointerType === "pen";
          // Radix opens on pointer down; its handler stands aside for a prevented one.
          if (touched.current) event.preventDefault();
        }}
        onClick={() => {
          if (touched.current) changeOpen(true);
          touched.current = false;
        }}
      >
        {children}
      </DropdownMenuTrigger>
      <DropdownMenuContent className="max-w-[calc(100vw-1rem)]" collisionPadding={8} align={align} onCloseAutoFocus={afterClose.onCloseAutoFocus}>
        {shown.map((item) => renderItem(item, "dropdown", afterClose.defer))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Where the browser's own menu wins over ours. */
const NATIVE_MENU = 'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [data-native-menu]';
const NESTED_PRESS = 'button, [role="button"]';

function elementOf(target: EventTarget | null): Element | null {
  if (target instanceof Element) return target;
  return target instanceof Node ? target.parentElement : null;
}

/** The closest match of `selector` from `target` up to and including `trigger`. */
function within(target: EventTarget | null, trigger: Element, selector: string): Element | null {
  const found = elementOf(target)?.closest(selector);
  return found && trigger.contains(found) ? found : null;
}

const clamp = (value: number, max: number) => Math.min(Math.max(value, 0), max);

/**
 * Where a keyboard opening points: under the focused element (the ⋯, or a button in a tall message),
 * kept inside the viewport so the menu never opens off screen.
 */
function keyboardAnchor(focused: Element): LongPressPoint {
  const rect = focused.getBoundingClientRect();
  return { x: clamp(rect.left, window.innerWidth), y: clamp(rect.bottom, window.innerHeight) };
}

function selectsTextIn(trigger: Element): boolean {
  const selection = typeof window === "undefined" ? null : window.getSelection();
  if (!selection || selection.isCollapsed) return false;
  return [selection.anchorNode, selection.focusNode].some((node) => node !== null && trigger.contains(node));
}

/**
 * Opens the list from the element it wraps (`children`, through `asChild`): right click, a touch or
 * pen long press (the shared `useLongPress`), and Shift+F10 or the menu key while the element (or
 * something in it) has focus. The element or something in it (a visible ⋯) must be focusable for the
 * keyboard to reach it; a keyboard opening points under the focused element, inside the viewport.
 *
 * - A long press opens exactly once. The element carries none of Radix's trigger handlers, so its
 *   700 ms touch timer never runs; every opening goes through one hidden Radix trigger, given a
 *   `contextmenu` at the press point. Android's own `contextmenu` during the press takes the press
 *   over instead of opening a second time, and the click that ends a long press is swallowed.
 * - The browser's menu wins in a link (unless the list offers its own `link`), a field, an editor,
 *   `[data-native-menu]`, or over a text selection in the element. A press that starts on a nested
 *   button does not long-press the element.
 */
export function ActionContextMenu({
  items,
  children,
  disabled = false,
  dragThreshold,
  onOpenChange,
}: {
  items: ActionList;
  children: React.ReactElement;
  disabled?: boolean;
  dragThreshold?: number;
  onOpenChange?(open: boolean): void;
}) {
  const shown = tidy(items);
  const off = disabled || shown.length === 0;
  const linkOwned = offersLink(shown);
  // Mounted on the first opening only: a long chat log keeps no hidden trigger per message.
  const [request, setRequest] = React.useState<(LongPressPoint & { seq: number }) | null>(null);
  const anchorRef = React.useRef<HTMLSpanElement>(null);
  const entry = useKeyboardEntry();
  // This touch press already opened the menu: Android's contextmenu after it must not reopen it.
  const openedByPress = React.useRef(false);
  // A touch or pen press is down (Android sends its contextmenu before the finger lifts).
  const touchDown = React.useRef(false);
  // Whether text in the element was selected when the right button went down: Safari on macOS
  // selects the word under the pointer on that mousedown, which must not count as the reader's.
  const selectedBeforeRightPress = React.useRef<boolean | null>(null);
  const afterClose = useAfterClose();

  const openAt = React.useCallback((at: LongPressPoint) => setRequest((last) => ({ ...at, seq: (last?.seq ?? 0) + 1 })), []);
  const press = useLongPress(
    (at) => {
      openedByPress.current = true;
      openAt(at);
    },
    { enabled: !off, dragThreshold },
  );

  React.useLayoutEffect(() => {
    if (!request) return;
    anchorRef.current?.dispatchEvent(
      new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: request.x, clientY: request.y }),
    );
  }, [request]);

  const nativeMenuBesidesSelection = (target: EventTarget | null, trigger: Element) =>
    within(target, trigger, NATIVE_MENU) !== null || (!linkOwned && within(target, trigger, "a[href]") !== null);
  const nativeMenu = (target: EventTarget | null, trigger: Element) =>
    nativeMenuBesidesSelection(target, trigger) || selectsTextIn(trigger);
  const nestedPress = (target: EventTarget | null, trigger: Element) => {
    const found = within(target, trigger, NESTED_PRESS);
    return found !== null && found !== trigger;
  };

  const handlers = {
    onPointerDown: (event: React.PointerEvent<HTMLElement>) => {
      openedByPress.current = false;
      touchDown.current = event.pointerType !== "mouse";
      const trigger = event.currentTarget;
      selectedBeforeRightPress.current = event.button === 2 ? selectsTextIn(trigger) : null;
      if (off || nativeMenu(event.target, trigger) || nestedPress(event.target, trigger)) {
        press.consumeLongPress();
        press.handlers.onPointerUp();
        return;
      }
      press.handlers.onPointerDown(event);
    },
    onPointerMove: press.handlers.onPointerMove,
    onPointerUp: () => {
      touchDown.current = false;
      press.handlers.onPointerUp();
    },
    onPointerCancel: () => {
      touchDown.current = false;
      press.handlers.onPointerCancel();
    },
    onPointerLeave: press.handlers.onPointerLeave,
    onClickCapture: (event: React.MouseEvent) => {
      // The click that ends a long press (or a press Android's menu took over) is not a tap.
      if (!press.consumeLongPress()) return;
      event.preventDefault();
      event.stopPropagation();
    },
    onContextMenu: (event: React.MouseEvent<HTMLElement>) => {
      const trigger = event.currentTarget;
      const selectedBefore = selectedBeforeRightPress.current;
      selectedBeforeRightPress.current = null;
      if (off || event.defaultPrevented) return;
      // The press made the selection (Safari): open ours, and drop the word it selected.
      const pressSelected = selectedBefore === false && selectsTextIn(trigger);
      if (pressSelected ? nativeMenuBesidesSelection(event.target, trigger) : nativeMenu(event.target, trigger)) return;
      if (pressSelected) window.getSelection()?.removeAllRanges();
      if (touchDown.current && nestedPress(event.target, trigger)) return;
      event.preventDefault();
      event.stopPropagation();
      if (openedByPress.current) {
        openedByPress.current = false;
        return;
      }
      press.takeOverPress();
      openAt({ x: event.clientX, y: event.clientY });
    },
    onKeyDown: (event: React.KeyboardEvent<HTMLElement>) => {
      if (off || event.defaultPrevented) return;
      if (event.key !== "ContextMenu" && !(event.key === "F10" && event.shiftKey)) return;
      if (within(event.target, event.currentTarget, NATIVE_MENU)) return;
      // Windows would also fire its own contextmenu; macOS fires none for Shift+F10.
      event.preventDefault();
      event.stopPropagation();
      entry.setKeyboard(!request);
      openAt(keyboardAnchor(elementOf(event.target) ?? event.currentTarget));
    },
  };

  return (
    <>
      <Slot {...handlers} className="[-webkit-touch-callout:none] [&_a[href]]:[-webkit-touch-callout:default] pointer-coarse:select-none">
        {children}
      </Slot>
      {request && <ContextMenu onOpenChange={onOpenChange}>
        {createPortal(
          <ContextMenuTrigger
            ref={anchorRef}
            aria-hidden
            // Our own opening event: no outer menu may also take it.
            onContextMenu={(event) => event.stopPropagation()}
            className="pointer-events-none fixed top-0 left-0 size-0 overflow-hidden"
          />,
          document.body,
        )}
        <ContextMenuContent className="max-w-[calc(100vw-1rem)]" collisionPadding={8} onFocus={entry.onFocus} onCloseAutoFocus={afterClose.onCloseAutoFocus}>
          {shown.map((item) => renderItem(item, "context", afterClose.defer))}
        </ContextMenuContent>
      </ContextMenu>}
    </>
  );
}
