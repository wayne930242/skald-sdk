"use client";

import { useTranslations } from "next-intl";
import { Share } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import { creativeCommonsName, isSourceLicence, licenceUrl } from "@skald/sheet-sdk/modules/library/licensing";
import { resolveScenarioPromotion, type PromotionAssets, type PromotionOptions, type PublicPromotionPage, type ResolvedScenarioPromotion } from "../../promotion";
import { CatAndEnvelope, Stamp, WaxSeal } from "./letter-art";
import s from "./promotion.module.css";

interface HostSlots {
  /** Force the static composition in SDK preview. False never overrides the OS preference. */
  reducedMotion?: boolean;
  share?: ReactNode;
  login?: ReactNode;
  notice?: ReactNode;
  footnote?: ReactNode;
}

export type ScenarioPromotionProps = PromotionSlots & {
  /** One locale's separate public payload, not a scenario or a table record. */
  promotion: unknown;
  publicAssets?: PromotionAssets;
};

type PromotionSlots = HostSlots & (
  | { kind: "work"; codeEntry: ReactNode; openTable?: ReactNode }
  | {
      kind: "invitation";
      themeOverride?: PromotionOptions["themeOverride"];
      tableInfo: ReactNode;
      join: ReactNode;
      /** The complete original invitation, if the host already has one. */
      fallback?: ReactNode;
    }
);

type View = Omit<ResolvedScenarioPromotion, "issues">;

function PublicLetter({ view, reducedMotion, lang }: { view: View; reducedMotion?: boolean; lang?: string }) {
  const t = useTranslations("scenarios.promotion");
  const { content, metadata: { image }, styles } = view;
  const illustrated = view.animation === "cat-letter";
  const details = [content?.players, content?.duration, content?.version].filter(Boolean).join(" · ");
  const title = content?.title ?? t("title");
  const lineBreak = title.indexOf("\n");
  return (
    <article lang={lang} className={s.art} data-motion={illustrated && !reducedMotion ? "auto" : "static"}>
      <div className={s.sheet}>
        <div className={s.letter} style={styles.letter}>
          {illustrated && <Stamp />}
          {content?.kicker && <p className={s.kicker} style={styles.kicker}>{content.kicker}</p>}
          <h1 className={s.title} style={styles.title}>
            {lineBreak < 0 ? title : <>{title.slice(0, lineBreak)}<span>{title.slice(lineBreak + 1)}</span></>}
          </h1>
          {content?.subtitle && <p className={s.subtitle} style={styles.subtitle}>{content.subtitle}</p>}
          {image && (
            // eslint-disable-next-line @next/next/no-img-element -- allowlisted public package asset, also served by the standalone SDK
            <img className={s.cover} src={image.url} alt={image.alt} style={styles.cover} />
          )}
          {illustrated && <CatAndEnvelope />}
          <div className={illustrated ? s.envelope : undefined}>
            <p className={s.teaser} style={styles.teaser}>{content?.teaser ?? t("teaser")}</p>
            {illustrated && <WaxSeal />}
          </div>
          {details && <p className={s.details} style={styles.details}>{details}</p>}
        </div>
      </div>
    </article>
  );
}

/** The host decides availability, recruitment, identity and all control behavior. The public
 * payload can change neither the slots nor their container, even when author CSS is valid. */
export function ScenarioPromotion(props: ScenarioPromotionProps) {
  const view = resolveScenarioPromotion(props.promotion, {
    publicAssets: props.publicAssets,
    themeOverride: props.kind === "invitation" ? props.themeOverride : undefined,
  });
  return <PromotionLayout slots={props} view={view} />;
}

function PromotionLayout({ slots: props, view, page }: {
  slots: PromotionSlots; view: View; page?: PublicPromotionPage;
}) {
  const { content, metadata } = view;
  if (props.kind === "work" && view.theme === "paper") return <Poster slots={props} view={view} page={page} />;
  const summaryDetails = [content?.players, content?.duration].filter(Boolean).join(" · ");
  const controls = (
    <div className={s.controls}>
      {props.kind === "invitation" && props.tableInfo}
      {props.notice}
      {props.kind === "work" ? props.codeEntry : props.join}
      {props.kind === "work" && props.openTable}
      {props.login}
      {props.footnote}
    </div>
  );
  if (!content && props.kind === "invitation") return props.fallback ?? <>{props.share}{controls}</>;

  return (
    <div className={s.root} data-kind={props.kind} data-theme={view.theme}>
      <div className={s.layout}>
        <header className={s.brand}><strong>Skald</strong>{props.share}</header>
        <PublicLetter view={view} reducedMotion={props.reducedMotion} lang={page?.locale} />
        <div className={s.host}>
          {props.kind === "work" && content && (
            <div className={s.summary} aria-hidden="true">
              {content.kicker && <p>{content.kicker}</p>}
              {metadata.title && <strong>{metadata.title}</strong>}
              {content.subtitle && <em>{content.subtitle}</em>}
              {summaryDetails && <p>{summaryDetails}</p>}
            </div>
          )}
          {controls}
        </div>
        {page ? <footer className={s.credit}><Attribution page={page} /></footer>
          : content?.credit && <footer className={s.credit}>{content.credit}</footer>}
      </div>
    </div>
  );
}

function Licence({ value }: { value: string }) {
  const t = useTranslations("scenarios.attribution.licenceName");
  if (!isSourceLicence(value)) return null;
  const href = licenceUrl(value);
  const label = creativeCommonsName(value) ?? t(value === "original" ? "original" : "publicDomain");
  return href ? <a href={href} rel="license noopener noreferrer" target="_blank">{label}</a> : label;
}

function Attribution({ page, compact = false }: { page: PublicPromotionPage; compact?: boolean }) {
  const t = useTranslations("scenarios.promotion");
  const { source, licence, credits } = page;
  return <div className={s.attribution}>
    {!compact && <p>{credits.join(" · ") || source?.authors.join(", ")} <Licence value={licence} /></p>}
    {compact && !page.view.content?.credit && credits.map((line, i) => <p key={i}>{line}</p>)}
    {source && <p>
      {t("adapted")} {source.url ? <a href={source.url} target="_blank" rel="noopener noreferrer nofollow">{source.title}</a> : source.title}
      {" · "}{source.authors.join(", ")}
      {source.publisher && !source.authors.includes(source.publisher) && ` · ${source.publisher}`}
      {source.licence !== licence && <> · <Licence value={source.licence} /></>}
    </p>}
    {source?.notice && <p className={s.notice}>{source.notice}</p>}
  </div>;
}

function Poster({ view, slots, page }: {
  view: View; slots: Extract<PromotionSlots, { kind: "work" }>; page?: PublicPromotionPage;
}) {
  const t = useTranslations("scenarios.promotion");
  const { content, metadata: { title, image }, styles } = view;
  const author = content?.credit || page?.source?.authors.join(", ") || page?.credits.join(" · ");
  const line = content?.subtitle ?? (!content?.kicker && page?.system);
  return <div className={s.poster} data-kind="work" data-theme="paper">
    <header className={s.masthead}><strong>Skald</strong>{slots.share}</header>
    <article className={s.panel}>
      <div className={s.hero}>
        {image && (
          // eslint-disable-next-line @next/next/no-img-element -- public package cover or local SDK object URL
          <img className={s.backdrop} src={image.url} alt={image.alt} style={styles.cover} />
        )}
        <div lang={page?.locale} className={s.heading} style={styles.letter}>
          {content?.kicker && <p style={styles.kicker}>{content.kicker}</p>}
          <h1 style={styles.title}>{title ?? t("title")}</h1>
          {line && <p style={styles.subtitle}>{line}</p>}
        </div>
        <div className={s.actions}>{slots.notice}{slots.openTable}{slots.codeEntry}{slots.login}{slots.footnote}</div>
      </div>
      <div className={s.body}>
        <section>
          <h2>{t("story")}</h2>
          <p lang={page?.locale} className={s.story} style={styles.teaser}>{content?.teaser ?? t("teaser")}</p>
        </section>
        <section className={s.facts}>
          <h2>{t("facts")}</h2>
          <dl>
            <dt>{t("system")}</dt><dd>{page?.system ?? t("anySystem")}</dd>
            {content?.players && <><dt>{t("players")}</dt><dd lang={page?.locale} style={styles.details}>{content.players}</dd></>}
            {content?.duration && <><dt>{t("duration")}</dt><dd lang={page?.locale} style={styles.details}>{content.duration}</dd></>}
            {author && <><dt>{t("author")}</dt><dd lang={page?.locale}>{author}</dd></>}
            {page && <><dt>{t("licence")}</dt><dd><Licence value={page.licence} /></dd></>}
            {content?.version && <><dt>{t("version")}</dt><dd lang={page?.locale}>{content.version}</dd></>}
          </dl>
        </section>
        {page?.source && <footer><Attribution page={page} compact /></footer>}
      </div>
    </article>
  </div>;
}

interface WorkProps {
  page: PublicPromotionPage;
  reducedMotion?: boolean;
  signedIn?: boolean;
  openLink?: (label: string) => ReactElement;
  onCodeEntry?: () => void;
  onShare?: () => void;
}

/** SDK uses the same host controls without binding them to real tables or sharing a draft. */
export function ScenarioPromotionPage({ page, signedIn, reducedMotion, openLink, onCodeEntry, onShare }: WorkProps) {
  const t = useTranslations("scenarios.promotion");
  const letter = page.view.theme === "letter";
  const label = t(letter && !signedIn ? "loginOpen" : "open");
  const variant = letter ? "outline" : "default";
  return <PromotionLayout view={page.view} page={page} slots={{
    kind: "work", reducedMotion,
    share: <Button type="button" variant="ghost" size="lg" disabled={!onShare} onClick={onShare}><Share />{t("share")}</Button>,
    codeEntry: <Button type="button" size="lg" variant={letter ? "default" : "secondary"} disabled={!onCodeEntry} onClick={onCodeEntry}>{t("join")}</Button>,
    openTable: openLink ? <Button asChild size="lg" variant={variant}>{openLink(label)}</Button>
      : <Button type="button" size="lg" variant={variant} disabled>{label}</Button>,
  }} />;
}
