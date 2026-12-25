"use client";

/**
 * The closed block set of `skald/scenario/v1`, rendered as React elements only. Text reaches the
 * DOM as text nodes; URLs come from the re-parsed document and are checked again here. Nesting
 * rules keep the HTML valid whatever a payload nests: inline content never holds a block, a link
 * never holds a link, and a card never renders another card (a card that names itself would
 * otherwise render forever).
 */
import { BookOpen, Eye, HeartCrack, NotebookPen, Zap, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { cn } from "@skald/sheet-sdk/lib/utils";
import { isSafeExternalUrl } from "../../domain/blocks-schema";
import type { Block, CalloutKind } from "../../domain/document";
import { ScenarioHeading } from "./heading";
import { useScenarioReader } from "./reader-context";
import { sceneAnchor } from "./reader-text";
import { LocationCard, NpcCard } from "./cards";

export interface BlockScope {
  /** Inside a card: nested cards render as links to their drawer. */
  inCard?: boolean;
  /** Inside a link: nested links render their text only. */
  inLink?: boolean;
}

const calloutIcons: Record<CalloutKind, LucideIcon> = {
  observation: Eye,
  action: Zap,
  stress: HeartCrack,
  gm: NotebookPen,
  sidebar: BookOpen,
};

// Theme tokens, so every genre and both modes tint the callouts in their own colours.
const calloutTints: Record<CalloutKind, string> = {
  observation: "bg-info/10",
  action: "bg-success/10",
  stress: "bg-destructive/10",
  gm: "bg-entity-gm/10",
  sidebar: "bg-muted",
};

const alignClass = { left: "text-left", right: "text-right", center: "text-center" } as const;

/** Block content: paragraphs, lists, tables, callouts, cards, and inline content as a fallback. */
export function FlowBlocks({ blocks, scope = {} }: { blocks: readonly Block[]; scope?: BlockScope }) {
  return <>{blocks.map((block, index) => <FlowBlock key={index} block={block} scope={scope} />)}</>;
}

/** Phrasing content: text and inline marks only; a block nested here renders nothing. */
export function InlineBlocks({ blocks, scope = {} }: { blocks: readonly Block[]; scope?: BlockScope }) {
  return <>{blocks.map((block, index) => <InlineBlock key={index} block={block} scope={scope} />)}</>;
}

function FlowBlock({ block, scope }: { block: Block; scope: BlockScope }): ReactNode {
  switch (block.type) {
    case "paragraph":
      return <p className="my-3 leading-relaxed"><InlineBlocks blocks={block.children} scope={scope} /></p>;
    case "heading": {
      // Markdown ### and #### inside a scene, one and two levels under the scene's heading.
      return (
        <ScenarioHeading depth={block.depth} className={cn("mt-6 mb-2 font-semibold", block.depth === 3 ? "text-lg" : "text-base")}>
          <InlineBlocks blocks={block.children} scope={scope} />
        </ScenarioHeading>
      );
    }
    case "thematicBreak":
      return <hr className="my-6" />;
    case "list": {
      const items = block.children.map((child, index) => (
        <li key={index}>{child.type === "listItem" ? <FlowBlocks blocks={child.children} scope={scope} /> : <FlowBlock block={child} scope={scope} />}</li>
      ));
      return block.ordered
        ? <ol start={block.start} className="my-3 list-decimal space-y-1 ps-6">{items}</ol>
        : <ul className="my-3 list-disc space-y-1 ps-6">{items}</ul>;
    }
    case "listItem":
    case "tableRow":
    case "tableCell":
      return <div><FlowBlocks blocks={block.children} scope={scope} /></div>;
    case "table":
      return <ScenarioTable block={block} scope={scope} />;
    case "blockquote":
      return <blockquote className="my-4 rounded-lg bg-muted/60 px-4 py-2 italic"><FlowBlocks blocks={block.children} scope={scope} /></blockquote>;
    case "callout":
      return <Callout kind={block.kind} title={block.title} blocks={block.children} scope={scope} />;
    case "npcCard":
      return scope.inCard ? <p><CardLink kind="npc" id={block.id} scope={scope} /></p> : <NpcCard id={block.id} />;
    case "locationCard":
      return scope.inCard ? <p><CardLink kind="location" id={block.id} scope={scope} /></p> : <LocationCard id={block.id} />;
    default:
      return <InlineBlock block={block} scope={scope} />;
  }
}

function InlineBlock({ block, scope }: { block: Block; scope: BlockScope }): ReactNode {
  switch (block.type) {
    case "text":
      return block.value;
    case "code":
      return <code className="rounded bg-muted px-1 py-0.5 font-mono text-sm">{block.value}</code>;
    case "break":
      return <br />;
    case "strong":
      return <strong><InlineBlocks blocks={block.children} scope={scope} /></strong>;
    case "emphasis":
      return <em><InlineBlocks blocks={block.children} scope={scope} /></em>;
    case "link":
      if (scope.inLink) return <InlineBlocks blocks={block.children} scope={scope} />;
      if (block.target.kind === "scene") {
        return (
          <a href={`#${sceneAnchor(block.target.id)}`} className="text-primary underline underline-offset-2">
            <InlineBlocks blocks={block.children} scope={{ ...scope, inLink: true }} />
          </a>
        );
      }
      return (
        <CardLink kind={block.target.kind} id={block.target.id} scope={scope}>
          <InlineBlocks blocks={block.children} scope={{ ...scope, inLink: true }} />
        </CardLink>
      );
    case "external":
      return <ExternalLink url={block.url} blocks={block.children} scope={scope} />;
    case "image":
      return <ScenarioImageView name={block.name} alt={block.alt} />;
    default:
      return null;
  }
}

function ExternalLink({ url, blocks, scope }: { url: string; blocks: readonly Block[]; scope: BlockScope }) {
  const t = useTranslations("scenarios.reader");
  const label = <InlineBlocks blocks={blocks} scope={{ ...scope, inLink: true }} />;
  if (scope.inLink || !isSafeExternalUrl(url)) return label;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer nofollow ugc" className="text-primary underline underline-offset-2">
      {label}
      <span className="sr-only"> {t("opensInNewTab")}</span>
    </a>
  );
}

/** A link to an NPC or location: opens its card in the drawer. */
export function CardLink({ kind, id, scope = {}, children }: { kind: "npc" | "location"; id: string; scope?: BlockScope; children?: ReactNode }) {
  const { text, openCard } = useScenarioReader();
  const name = kind === "npc" ? text.npcs[id]?.name : text.locations[id]?.name;
  const label = children ?? name ?? id;
  if (scope.inLink) return <>{label}</>;
  return (
    <button
      type="button"
      onClick={() => openCard({ kind, id })}
      className="text-primary underline decoration-dotted underline-offset-2 hover:decoration-solid"
    >
      {label}
    </button>
  );
}

export function ScenarioImageView({ name, alt }: { name: string; alt: string }) {
  const { images, assetBaseUrl, localImageUrl } = useScenarioReader();
  const image = Object.hasOwn(images, name) ? images[name] : undefined;
  if (!image) return null;
  const src = localImageUrl ? localImageUrl(image.assetPath) : `${assetBaseUrl}${image.assetPath}`;
  if (!src || (localImageUrl && !src.startsWith("blob:"))) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- immutable public asset with known size, any storage host
    <img
      src={src}
      alt={alt}
      width={image.width}
      height={image.height}
      loading="lazy"
      decoding="async"
      className="my-4 block h-auto max-w-full rounded-md"
    />
  );
}

function ScenarioTable({ block, scope }: { block: Extract<Block, { type: "table" }>; scope: BlockScope }) {
  const rows = block.children.filter((row) => row.type === "tableRow");
  const [head, ...body] = rows;
  const cells = (row: Extract<Block, { type: "tableRow" }>, header: boolean) => row.children.map((cell, index) => {
    const align = block.align[index];
    const className = cn("border px-2 py-1 align-top", align ? alignClass[align] : "text-left", header && "bg-muted font-semibold");
    const content = cell.type === "tableCell" ? <InlineBlocks blocks={cell.children} scope={scope} /> : <InlineBlock block={cell} scope={scope} />;
    return header
      ? <th key={index} scope="col" className={className}>{content}</th>
      : <td key={index} className={className}>{content}</td>;
  });
  if (!head || head.type !== "tableRow") return null;
  return (
    <div className="my-4 overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead><tr>{cells(head, true)}</tr></thead>
        {body.length > 0 && (
          <tbody>
            {body.map((row, index) => row.type === "tableRow" && <tr key={index}>{cells(row, false)}</tr>)}
          </tbody>
        )}
      </table>
    </div>
  );
}

function Callout({ kind, title, blocks, scope }: { kind: CalloutKind; title?: string; blocks: readonly Block[]; scope: BlockScope }) {
  const t = useTranslations("scenarios.callout");
  const Icon = calloutIcons[kind];
  const label = title || t(kind);
  return (
    <div role="note" aria-label={label} className={cn("my-4 rounded-lg px-4 py-3", calloutTints[kind])}>
      <p className="flex items-center gap-2 font-semibold">
        <Icon className="size-4 shrink-0" aria-hidden />
        <span>{label}</span>
        {title && <span className="text-muted-foreground text-xs font-normal">{t(kind)}</span>}
      </p>
      <FlowBlocks blocks={blocks} scope={scope} />
    </div>
  );
}
