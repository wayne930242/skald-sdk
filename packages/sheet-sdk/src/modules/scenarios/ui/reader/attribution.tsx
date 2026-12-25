"use client";

import { useFormatter, useTranslations } from "next-intl";
import { Badge } from "@skald/sheet-sdk/components/ui/badge";
import {
  creativeCommonsName,
  isSourceLicence,
  licenceUrl,
  storedDerivedFromSchema,
  type DerivedFrom,
  type LibraryLocale,
  type SourceLicence,
} from "@skald/sheet-sdk/modules/library/licensing";
import { isSafeExternalUrl } from "../../domain/blocks-schema";
import { ScenarioHeading } from "./heading";

/** The version's `derived_from` as stored, or null when it is absent or not the expected shape. */
export function readDerivedFrom(raw: unknown): DerivedFrom | null {
  if (raw === null || raw === undefined) return null;
  const parsed = storedDerivedFromSchema.safeParse(raw);
  return parsed.success ? parsed.data : null;
}

function LicenceBadge({ licence }: { licence: SourceLicence }) {
  const t = useTranslations("scenarios.attribution.licenceName");
  const name = creativeCommonsName(licence)
    ?? (licence === "original" ? t("original") : t("publicDomain"));
  const url = licenceUrl(licence);
  if (!url) return <Badge variant="outline">{name}</Badge>;
  return (
    <Badge variant="outline" asChild>
      <a href={url} target="_blank" rel="noopener noreferrer license">{name}</a>
    </Badge>
  );
}

export interface ScenarioAttributionProps {
  locale: LibraryLocale;
  /** The version's licence as stored; null before it is submitted. */
  licence: string | null;
  derivedFrom: DerivedFrom | null;
  credits: readonly string[];
}

export function ScenarioAttribution({ locale, licence, derivedFrom, credits }: ScenarioAttributionProps) {
  const t = useTranslations("scenarios.attribution");
  const format = useFormatter();
  const changes = derivedFrom ? derivedFrom.changes[locale] ?? Object.values(derivedFrom.changes)[0] : undefined;
  return (
    <footer className="mt-12 space-y-3 rounded-lg border p-4 text-sm wrap-anywhere">
      <ScenarioHeading depth={1} className="text-base font-semibold">{t("title")}</ScenarioHeading>
      {isSourceLicence(licence) && (
        <p className="flex flex-wrap items-center gap-2">
          <span>{t("licence")}</span>
          <LicenceBadge licence={licence} />
        </p>
      )}
      {credits.length > 0 && (
        <div>
          <p className="font-medium">{t("credits")}</p>
          <ul className="text-muted-foreground list-disc ps-5">
            {credits.map((line, index) => <li key={index}>{line}</li>)}
          </ul>
        </div>
      )}
      {derivedFrom && (
        <div className="space-y-1">
          <p className="font-medium">{t("derivedFrom", { title: derivedFrom.title })}</p>
          <p>{t("authors", { names: format.list(derivedFrom.authors, { type: "conjunction" }) })}</p>
          {derivedFrom.publisher && <p>{t("publisher", { name: derivedFrom.publisher })}</p>}
          {derivedFrom.url && isSafeExternalUrl(derivedFrom.url) && (
            <p>
              <a href={derivedFrom.url} target="_blank" rel="noopener noreferrer nofollow" className="text-primary underline underline-offset-2">
                {t("source")}
              </a>
            </p>
          )}
          <p className="flex flex-wrap items-center gap-2">
            <span>{t("sourceLicence")}</span>
            <LicenceBadge licence={derivedFrom.licence} />
          </p>
          {derivedFrom.notice && <p className="text-muted-foreground whitespace-pre-line">{derivedFrom.notice}</p>}
          {changes && <p>{t("changes", { changes })}</p>}
        </div>
      )}
    </footer>
  );
}
