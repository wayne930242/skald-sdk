"use client";

import * as AccordionPrimitive from "@radix-ui/react-accordion";
import { AlertCircleIcon, ChevronDownIcon } from "lucide-react";
import { createContext, useContext, useState, type ReactNode } from "react";

import { cn } from "@skald/sheet-sdk/lib/utils";

const OpenSections = createContext<readonly string[]>([]);

export type SettingsSectionTone = "default" | "todo" | "error";

interface SettingsSectionsProps {
  /** `single`: one section open at a time (phone). `multi`: several at once (desktop). */
  mode: "single" | "multi";
  /** Open section ids, controlled. */
  expanded?: readonly string[];
  defaultExpanded?: readonly string[];
  onExpandedChange?: (ids: string[]) => void;
  children: ReactNode;
  className?: string;
}

/** Accordion of settings sections; the host decides `mode` (e.g. by viewport) and may drive the open ids. */
export function SettingsSections({ mode, expanded, defaultExpanded, onExpandedChange, children, className }: SettingsSectionsProps) {
  const [inner, setInner] = useState<string[]>([...(defaultExpanded ?? [])]);
  const current = [...(expanded ?? inner)];
  const open = mode === "single" ? current.slice(0, 1) : current;

  const change = (ids: string[]) => {
    if (expanded === undefined) setInner(ids);
    onExpandedChange?.(ids);
  };

  const shared = { "data-slot": "settings-sections", className: cn("flex flex-col gap-2", className), children };
  return (
    <OpenSections value={open}>
      {mode === "single" ? (
        <AccordionPrimitive.Root {...shared} type="single" collapsible value={open[0] ?? ""} onValueChange={(id) => change(id ? [id] : [])} />
      ) : (
        <AccordionPrimitive.Root {...shared} type="multiple" value={open} onValueChange={change} />
      )}
    </OpenSections>
  );
}

interface SettingsSectionProps {
  id: string;
  title: ReactNode;
  /** Shown under the title while collapsed. */
  summary?: ReactNode;
  /** `todo` colours the summary with the accent (something waits for the user); `error` marks a field to fix. */
  tone?: SettingsSectionTone;
  /** Keep the body mounted (hidden) while collapsed, so editors keep their own state. */
  forceMount?: boolean;
  children: ReactNode;
  className?: string;
}

export function SettingsSection({ id, title, summary, tone = "default", forceMount, children, className }: SettingsSectionProps) {
  const expanded = useContext(OpenSections).includes(id);
  return (
    <AccordionPrimitive.Item
      value={id}
      data-slot="settings-section"
      className={cn("bg-card rounded-xl border", className)}
    >
      <AccordionPrimitive.Header className="flex">
        <AccordionPrimitive.Trigger
          data-slot="settings-section-trigger"
          data-tone={tone}
          className="group/section hover:bg-muted/60 flex h-14 min-h-11 w-full items-center rounded-xl justify-between gap-3 px-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        >
          <span className="flex min-w-0 flex-col">
            <span className="truncate text-sm font-semibold">{title}</span>
            {summary && !expanded ? (
              <span
                className={cn(
                  "truncate text-xs",
                  tone === "todo" && "text-accent",
                  tone === "error" && "text-destructive",
                  tone === "default" && "text-muted-foreground",
                )}
              >
                {summary}
              </span>
            ) : null}
          </span>
          <span className="flex shrink-0 items-center gap-2">
            {tone === "error" ? <AlertCircleIcon className="text-destructive size-4" aria-hidden /> : null}
            <ChevronDownIcon className="text-muted-foreground size-4 transition-transform duration-200 group-data-[state=open]/section:rotate-180 motion-reduce:transition-none" aria-hidden />
          </span>
        </AccordionPrimitive.Trigger>
      </AccordionPrimitive.Header>
      <AccordionPrimitive.Content
        // Radix leaves a force-mounted body visible when closed; hide it ourselves (not focusable, not shown).
        {...(forceMount ? { forceMount: true as const, hidden: !expanded } : {})}
        className="data-[state=closed]:animate-accordion-up data-[state=open]:animate-accordion-down overflow-hidden text-sm motion-reduce:animate-none">
        <div className="border-t px-4 py-4">{children}</div>
      </AccordionPrimitive.Content>
    </AccordionPrimitive.Item>
  );
}
