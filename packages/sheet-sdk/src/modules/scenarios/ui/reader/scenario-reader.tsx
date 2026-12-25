"use client";

/**
 * The GM reader (ADR 0017, plan §4): a table of contents with an in-scenario search, the scenario
 * text, NPC and location cards inline and in a drawer, and the credits. It takes the stored payload
 * as it is and parses it again with `parseScenarioDocument` on every read, so nothing a payload
 * holds reaches the DOM except through the closed block set.
 */
import { BookOpenText, ListTree } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  Fragment,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type MouseEvent,
  type ReactNode,
  type Ref,
} from "react";
import { createPortal } from "react-dom";
import { Alert, AlertDescription } from "@skald/sheet-sdk/components/ui/alert";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@skald/sheet-sdk/components/ui/dialog";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@skald/sheet-sdk/components/ui/sheet";
import { ToggleGroup, ToggleGroupItem } from "@skald/sheet-sdk/components/ui/toggle-group";
import { cn } from "@skald/sheet-sdk/lib/utils";
import { isLibraryLocale, LIBRARY_LOCALES, type LibraryLocale } from "@skald/sheet-sdk/modules/library/licensing";
import { parseScenarioDocument } from "../../domain/blocks-schema";
import type { ScenarioDocument, ScenarioLocaleText, ScenarioScene } from "../../domain/document";
import { scenarioMysteries } from "../../domain/mysteries/document";
import { ScenarioAttribution, readDerivedFrom } from "./attribution";
import { CardLink, FlowBlocks } from "./blocks";
import { LocationCardBody, NpcCardBody } from "./cards";
import { ScenarioHeading, ScenarioHeadingProvider, type ScenarioHeadingLevel } from "./heading";
import { MysterySection } from "./mystery-section";
import { ScenarioReaderProvider, type ScenarioCardRef, type ScenarioReaderContextValue } from "./reader-context";
import { chapterAnchor, lastReadKey, sceneAnchor, sceneSearchIndex, searchScenes } from "./reader-text";
import { ScenarioToc } from "./toc";

export interface ScenarioReaderProps {
  /** The version's stored payload, untrusted: it is parsed here before anything renders. */
  payload: unknown;
  /** The version's licence as stored (`library_item_versions.licence`). */
  licence: string | null;
  /** The version's `derived_from` as stored. */
  derivedFrom: unknown;
  /** The item's folder in the public library-assets bucket, ending in "/". */
  assetBaseUrl: string;
  /** Scope of the last-read scene in localStorage: the user and the item, or the user and the table. */
  storageKey: string;
  /** For a host that brings a reader back to where they were. Where it keeps that is its own business. */
  readingPlace?: {
    /** The contents and the text. */
    root: Ref<HTMLDivElement>;
    /** The host's part, mounted with the text and after it. */
    keeper: ReactNode;
    /** Asked once, at the start: whoever is brought back is not offered the last-read scene. */
    returning: () => boolean;
  };
  /** The UI locale; the reader starts in it when the scenario has it. */
  preferredLocale: string;
  /** An embedded trial owns its viewport, language, assets and navigation, not the page URL or reading history. */
  localPreview?: {
    viewport: "phone" | "desktop";
    imageUrl: NonNullable<ScenarioReaderContextValue["localImageUrl"]>;
    navigate: (anchor: string) => void;
    locale: LibraryLocale;
    onLocaleChange: (locale: LibraryLocale) => void;
  };
  /** An embedded reader can put its title and contents button in the host's header instead of using a sidebar. */
  compactHeader?: HTMLElement | null;
  /** An embedded table reader keeps its other sections in the same language and returns from them via contents. */
  sections?: {
    onLocaleChange: (locale: LibraryLocale) => void;
    revealText?: (anchor: string) => void;
    desktopSidebar: boolean;
  };
  /** Host's generic header when the payload cannot supply a title. */
  unreadableHeader?: ReactNode;
  /** Host controls shown only for a readable document, before its summary and text. */
  beforeText?: ReactNode;
  /** The host's action on each NPC card, such as adding it to the table (S5). */
  renderNpcAction?: (npcId: string) => ReactNode;
  /** The mounted reader uses the chapter and scene keys from scenarioSections. */
  renderSectionCue?: (sectionKey: string) => ReactNode;
  /**
   * The host's 「載入場景板」 action on a scene that names a scene board, given the board's stored
   * preset as it is (untrusted: the System's provider parses it again). Absent outside a table.
   */
  renderSceneBoardAction?: (board: { sceneId: string; sceneBoardId: string; preset: unknown }) => ReactNode;
  /**
   * The host's block for a GM material a scene names (an inventory key), after the scene's text and
   * in the author's order, with the locale being read. Absent outside a table: the reader shows none.
   */
  renderMaterial?: (material: { key: string; locale: LibraryLocale }) => ReactNode;
  /**
   * The host's 「加入案件牆」 on each mystery (ADR 0026), with the locale being read, whose clue
   * text is the one copied. Absent outside a table and for a reader who may not add.
   */
  onAddMystery?: (mysteryId: string, locale: LibraryLocale) => Promise<unknown> | void;
  /**
   * The level of the scenario's title: 1 (default) where the reader is the page, as on its library
   * page; under a session tab's h2, the level the tab gives a card (3). Chapters and scenes follow.
   */
  headingLevel?: ScenarioHeadingLevel;
}

export function ScenarioReader({ payload, unreadableHeader, ...props }: ScenarioReaderProps) {
  const t = useTranslations("scenarios.reader");
  const parsed = useMemo(() => parseScenarioDocument(payload), [payload]);
  if (!parsed.ok) {
    return (
      <Alert variant="destructive" role="alert">
        {unreadableHeader}
        <AlertDescription>{t("unreadable")}</AlertDescription>
      </Alert>
    );
  }
  return <ParsedScenarioReader document={parsed.document} {...props} />;
}

function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Private mode or a full quota: the reader works without it.
  }
}

function subscribeToHash(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  window.addEventListener("popstate", onChange);
  return () => {
    window.removeEventListener("hashchange", onChange);
    window.removeEventListener("popstate", onChange);
  };
}

/** Scrolls to and focuses an anchor after the drawer that covered it has closed. */
function revealAnchor(anchor: string) {
  const target = document.getElementById(anchor);
  target?.scrollIntoView?.({ block: "start" });
  target?.focus({ preventScroll: true });
}

function ParsedScenarioReader({
  document: scenario,
  licence,
  derivedFrom,
  assetBaseUrl,
  storageKey,
  readingPlace,
  preferredLocale,
  localPreview,
  compactHeader,
  sections,
  beforeText,
  renderNpcAction,
  renderSceneBoardAction,
  renderMaterial,
  renderSectionCue,
  onAddMystery,
  headingLevel = 1,
}: Omit<ScenarioReaderProps, "payload"> & { document: ScenarioDocument }) {
  const t = useTranslations("scenarios.reader");
  const locales = LIBRARY_LOCALES.filter((locale) => scenario.locales[locale]);
  const [ownLocale, setOwnLocale] = useState<LibraryLocale>(() =>
    isLibraryLocale(preferredLocale) && scenario.locales[preferredLocale] ? preferredLocale : scenario.defaultLocale);
  const locale = localPreview?.locale ?? ownLocale;
  const changeLocale = localPreview?.onLocaleChange ?? ((next: LibraryLocale) => {
    setOwnLocale(next);
    sections?.onLocaleChange(next);
  });
  const viewport = localPreview?.viewport;
  const layout = compactHeader && !sections?.desktopSidebar ? "phone" : viewport;
  const sidebar = sections?.desktopSidebar;
  const columns = sidebar
    ? "@3xl/session-tab:grid @3xl/session-tab:grid-cols-[14rem_minmax(0,1fr)] @3xl/session-tab:gap-6"
    : "lg:grid lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-8";
  const localImageUrl = localPreview?.imageUrl;
  const [returning] = useState(() => !!readingPlace?.returning());
  const text = scenario.locales[locale] ?? scenario.locales[scenario.defaultLocale]!;
  const [query, setQuery] = useState("");
  const index = useMemo(() => sceneSearchIndex(text), [text]);
  const results = useMemo(() => searchScenes(index, query), [index, query]);
  const [tocOpen, setTocOpen] = useState(false);
  const pendingAnchor = useRef<string | null>(null);
  const [card, setCard] = useState<ScenarioCardRef | null>(null);
  const cardFocusTarget = useRef<HTMLElement | string | null>(null);
  const [currentSceneId, setCurrentSceneId] = useState<string | null>(null);
  const storage = lastReadKey(storageKey);
  const scenes = useMemo(() => new Map(text.chapters.flatMap((chapter) => chapter.scenes).map((scene) => [scene.id, scene])), [text]);
  const mysteries = useMemo(() => scenarioMysteries(scenario, text), [scenario, text]);
  const addMystery = useMemo(() => onAddMystery && ((mysteryId: string) => onAddMystery(mysteryId, locale)), [onAddMystery, locale]);

  // The last-read scene, offered on arrival unless the URL points somewhere. It is saved only once
  // the reader has moved, and the offer goes away then, so the offer stays the arrival's value.
  const savedSceneId = useSyncExternalStore(
    viewport ? () => () => {} : subscribeToHash,
    () => (viewport || window.location.hash ? null : readStorage(storage)),
    () => null,
  );
  const [moved, setMoved] = useState(false);

  // Track the scene in view; save it once the reader has moved past the initial position.
  useEffect(() => {
    if (viewport || typeof IntersectionObserver === "undefined") return;
    let initial = true;
    const observer = new IntersectionObserver((entries) => {
      const visible = entries.filter((entry) => entry.isIntersecting)
        .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      const sceneId = visible?.target.getAttribute("data-scene-id");
      if (sceneId) {
        setCurrentSceneId(sceneId);
        if (!initial) {
          writeStorage(storage, sceneId);
          setMoved(true);
        }
      }
      initial = false;
    }, { rootMargin: "0px 0px -70% 0px" });
    for (const element of window.document.querySelectorAll("[data-scene-id]")) observer.observe(element);
    return () => observer.disconnect();
  }, [storage, text, viewport]);

  const openCard = useCallback((next: ScenarioCardRef) => setCard(next), []);
  const context = useMemo<ScenarioReaderContextValue>(
    () => ({ text, inventory: scenario.inventory, images: scenario.images, assetBaseUrl, localImageUrl, openCard, renderNpcAction }),
    [text, scenario.inventory, scenario.images, assetBaseUrl, localImageUrl, openCard, renderNpcAction],
  );

  const navigateFromDrawer = (event: MouseEvent<HTMLAnchorElement>, anchor: string) => {
    event.preventDefault();
    pendingAnchor.current = anchor;
    if (!localPreview) window.history.pushState(null, "", `#${anchor}`);
    setTocOpen(false);
  };

  const toc = (landmark: boolean) => (
    <ScenarioToc
      chapters={text.chapters}
      mysteries={mysteries}
      query={query}
      onQueryChange={setQuery}
      results={results}
      currentSceneId={currentSceneId}
      onNavigate={landmark ? undefined : navigateFromDrawer}
      landmark={landmark}
    />
  );

  const cardName = card ? (card.kind === "npc" ? text.npcs[card.id]?.name : text.locations[card.id]?.name) : undefined;
  const resumeScene = !returning && !moved && savedSceneId ? scenes.get(savedSceneId) : undefined;

  return (
    <ScenarioHeadingProvider value={headingLevel}>
      <ScenarioReaderProvider value={context}>
        {compactHeader && createPortal(<>
          <Button type="button" variant="ghost" size="icon-lg" aria-label={t("openToc")} onClick={() => setTocOpen(true)}
            className={sidebar && !sections?.revealText ? "@3xl/session-tab:hidden" : undefined}>
            <ListTree aria-hidden />
          </Button>
          <ScenarioHeading depth={0} className="font-display min-w-0 text-xl leading-tight [overflow-wrap:anywhere]">{text.title}</ScenarioHeading>
        </>, compactHeader)}
        {beforeText}
        <div ref={readingPlace?.root} className={layout === "desktop" ? "grid grid-cols-[16rem_minmax(0,1fr)] gap-8" : layout ? undefined : columns}>
          {/* First on the page and still, it would be what the browser keeps in place while content above the reader's paragraph loads. */}
          {layout !== "phone" && <div className={cn("[overflow-anchor:none]", !viewport && (sidebar ? "hidden @3xl/session-tab:block" : "hidden lg:block"))}>
            <div className={viewport ? "sticky top-0 flex max-h-[75dvh] flex-col gap-3 overflow-y-auto pb-6" : "sticky top-20 flex max-h-[calc(100dvh-6rem)] flex-col gap-3 overflow-y-auto pb-6"}>
              {locales.length > 1 && <LocalePicker locales={locales} value={locale} onChange={changeLocale} />}
              {toc(true)}
            </div>
          </div>}
          <div className="min-w-0">
            {!compactHeader && viewport !== "desktop" && <div className={viewport ? "bg-background/95 sticky top-0 z-10 mb-4 py-2" : "bg-background/95 sticky top-14 z-10 mb-4 flex flex-wrap items-center gap-2 py-2 lg:hidden"}>
              <Button type="button" variant="outline" size="sm" onClick={() => setTocOpen(true)}>
                <ListTree className="size-4" aria-hidden />
                {t("openToc")}
              </Button>
            </div>}
            {resumeScene && (
              <p className="mb-4">
                <a
                  href={`#${sceneAnchor(resumeScene.id)}`}
                  className="text-primary inline-flex items-center gap-2 text-sm underline underline-offset-2"
                >
                  <BookOpenText className="size-4" aria-hidden />
                  {t("resume", { scene: resumeScene.title })}
                </a>
              </p>
            )}
            <ScenarioText text={text} compact={!!compactHeader} renderSectionCue={renderSectionCue}
              material={renderMaterial && ((key) => renderMaterial({ key, locale: scenario.locales[locale] ? locale : scenario.defaultLocale }))}
              sceneBoardAction={renderSceneBoardAction && ((scene) => scene.sceneBoard && Object.hasOwn(scenario.sceneBoards, scene.sceneBoard)
                ? renderSceneBoardAction({ sceneId: scene.id, sceneBoardId: scene.sceneBoard, preset: scenario.sceneBoards[scene.sceneBoard] }) : null)}>
              <MysterySection mysteries={mysteries} {...(addMystery ? { onAddMystery: addMystery } : {})} />
              <ScenarioAttribution locale={locale} licence={licence} derivedFrom={readDerivedFrom(derivedFrom)} credits={text.credits} />
            </ScenarioText>
          </div>
        </div>

        {readingPlace?.keeper}

        <Sheet open={tocOpen} onOpenChange={setTocOpen}>
          <SheetContent
            side="left"
            closeLabel={t("close")}
            aria-describedby={undefined}
            className="overflow-y-auto"
            onCloseAutoFocus={(event) => {
              const anchor = pendingAnchor.current;
              if (!anchor) return;
              pendingAnchor.current = null;
              event.preventDefault();
              if (localPreview) localPreview.navigate(anchor);
              else if (sections?.revealText) sections.revealText(anchor);
              else revealAnchor(anchor);
            }}
          >
            <SheetHeader>
              <SheetTitle>{t("toc")}</SheetTitle>
            </SheetHeader>
            <div className="flex flex-col gap-3 px-4 pb-6">
              {locales.length > 1 && <LocalePicker locales={locales} value={locale} onChange={changeLocale} />}
              {toc(false)}
            </div>
          </SheetContent>
        </Sheet>

        <Dialog open={card !== null && !!cardName} onOpenChange={(open) => !open && setCard(null)}>
          <DialogContent
            size="reading"
            closeLabel={t("close")}
            aria-describedby={undefined}
            onOpenAutoFocus={localPreview && (() => {
              // Card links open the controlled dialog without a Radix trigger.
              cardFocusTarget.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
            })}
            onClick={localPreview && ((event) => {
              if (event.defaultPrevented || !(event.target instanceof Element)) return;
              const href = event.target.closest("a")?.getAttribute("href");
              if (!href?.startsWith(`#${sceneAnchor("")}`)) return;
              // The portalled click bubbles to the preview workspace. Defer its jump until focus is free.
              event.preventDefault();
              cardFocusTarget.current = href.slice(1);
              setCard(null);
            })}
            onCloseAutoFocus={localPreview && ((event) => {
              const target = cardFocusTarget.current;
              cardFocusTarget.current = null;
              if (!target) return;
              event.preventDefault();
              if (typeof target === "string") localPreview.navigate(target);
              else target.focus({ preventScroll: true });
            })}
          >
            <DialogHeader>
              <DialogTitle>{cardName}</DialogTitle>
            </DialogHeader>
            <div className="max-w-[75ch]">
              {card?.kind === "npc" && <NpcCardBody id={card.id} />}
              {card?.kind === "location" && <LocationCardBody id={card.id} />}
            </div>
          </DialogContent>
        </Dialog>
      </ScenarioReaderProvider>
    </ScenarioHeadingProvider>
  );
}

function LocalePicker({ locales, value, onChange }: { locales: LibraryLocale[]; value: LibraryLocale; onChange: (locale: LibraryLocale) => void }) {
  const t = useTranslations("scenarios.reader");
  return (
    <ToggleGroup
      type="single"
      variant="outline"
      size="sm"
      value={value}
      onValueChange={(next) => isLibraryLocale(next) && onChange(next)}
      aria-label={t("language")}
    >
      {locales.map((locale) => (
        <ToggleGroupItem key={locale} value={locale} lang={locale}>
          {t(`localeName.${locale}`)}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

function SceneMeta({ scene }: { scene: ScenarioScene }) {
  const t = useTranslations("scenarios.reader");
  if (!scene.location && scene.npcs.length === 0) return null;
  return (
    <div className="text-muted-foreground mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
      {scene.location && (
        <span className="flex flex-wrap items-center gap-2">
          <span>{t("sceneLocation")}</span>
          <CardLink kind="location" id={scene.location} />
        </span>
      )}
      {scene.npcs.length > 0 && (
        <span className="flex flex-wrap items-center gap-2">
          <span>{t("sceneNpcs")}</span>
          {scene.npcs.map((npc) => <CardLink key={npc} kind="npc" id={npc} />)}
        </span>
      )}
    </div>
  );
}

/** The scenario's own text; `children` is the credits footer. */
function ScenarioText({ text, compact, children, sceneBoardAction, material, renderSectionCue }: {
  text: ScenarioLocaleText;
  compact: boolean;
  renderSectionCue?: ScenarioReaderProps["renderSectionCue"];
  children: ReactNode;
  sceneBoardAction?: (scene: ScenarioScene) => ReactNode;
  material?: (key: string) => ReactNode;
}) {
  return (
    <article className="min-w-0">
      {compact ? (
        text.summary && <p className="text-muted-foreground mb-4 text-ui leading-relaxed">{text.summary}</p>
      ) : (
        <header className="mb-6">
          <ScenarioHeading depth={0} className="text-2xl font-bold">{text.title}</ScenarioHeading>
          {text.summary && <p className="text-muted-foreground mt-2">{text.summary}</p>}
        </header>
      )}
      {text.chapters.map((chapter) => (
        <section key={chapter.id} className="mb-10">
          <ScenarioHeading depth={1} id={chapterAnchor(chapter.id)} tabIndex={-1} className="mb-3 scroll-mt-28 text-xl font-bold focus:outline-none">
            {chapter.title}
          </ScenarioHeading>
          <div data-reading-blocks><FlowBlocks blocks={chapter.intro} /></div>
          {renderSectionCue?.(`chapter:${chapter.id}`)}
          {chapter.scenes.map((scene) => (
            <section key={scene.id} data-scene-id={scene.id} className="mt-8">
              <ScenarioHeading depth={2} id={sceneAnchor(scene.id)} tabIndex={-1} className="mb-2 scroll-mt-28 text-lg font-semibold focus:outline-none">
                {scene.title}
              </ScenarioHeading>
              <SceneMeta scene={scene} />
              {renderSectionCue?.(`scene:${scene.id}`)}
              {sceneBoardAction?.(scene)}
              <div data-reading-blocks><FlowBlocks blocks={scene.blocks} /></div>
              {material && scene.materials?.map((key) => <Fragment key={key}>{material(key)}</Fragment>)}
            </section>
          ))}
        </section>
      ))}
      {children}
    </article>
  );
}
