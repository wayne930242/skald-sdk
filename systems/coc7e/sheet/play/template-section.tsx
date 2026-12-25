"use client";

import { Skeleton } from "@skald/sheet-sdk/components/ui/skeleton";
import { Suspense } from "react";
import type { Section, Template } from "@skald/types/schema";
import { useCocPlay } from "./play-context";
import { LazySectionRenderer } from "./template-renderers";

type Node = { id?: string; type?: string; children?: unknown[] };

const found = new WeakMap<Template, Map<string, Section | null>>();

function search(nodes: readonly unknown[] | undefined, id: string): Section | null {
  for (const node of nodes ?? []) {
    const candidate = node as Node;
    if (candidate?.type === "section" && candidate.id === id) return candidate as unknown as Section;
    const inner = search(candidate?.children, id);
    if (inner) return inner;
  }
  return null;
}

/** A section of the built-in template by id, looked up once per template. */
export function templateSection(template: Template, id: string): Section | null {
  let sections = found.get(template);
  if (!sections) {
    sections = new Map();
    found.set(template, sections);
  }
  if (!sections.has(id)) {
    const pages = (template.pages ?? []) as unknown as Node[];
    sections.set(id, search(pages, id));
  }
  return sections.get(id) ?? null;
}

/**
 * A section of today's template form, drawn by its own renderers (setup actions in edit mode,
 * everyday inputs in play), until the play view has a control of its own for it.
 */
export function TemplateSection({ id, className }: { id: string; className?: string }) {
  const { system } = useCocPlay();
  const section = templateSection(system.template, id);
  if (!section) return null;
  return (
    <div className={className} data-coc-template-section={id}>
      <Suspense fallback={<Skeleton className="h-24 rounded-xl bg-muted/40" aria-hidden="true" />}>
        <LazySectionRenderer section={section} />
      </Suspense>
    </div>
  );
}
