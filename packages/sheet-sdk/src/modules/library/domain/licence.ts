/**
 * Licences of Library content (ADR 0017, plan §1). Pure: the submit form, the server and the
 * scenario compiler share these rules, and `library__licence_compatible` in SQL mirrors them.
 */
import { z } from "zod";
import { LIBRARY_LOCALES } from "./locales";

/** Licences a Library Version may carry. `original` is the author's own work, all rights reserved. */
export const OUTGOING_LICENCES = [
  "cc0-1.0",
  "cc-by-4.0",
  "cc-by-sa-4.0",
  "cc-by-nc-4.0",
  "cc-by-nc-sa-4.0",
  "cc-by-nd-4.0",
  "cc-by-nc-nd-4.0",
  "original",
] as const;
export type OutgoingLicence = (typeof OUTGOING_LICENCES)[number];

/** Licences a translated or adapted source may carry: the outgoing set, the CC 3.0 family and the public domain. */
export const SOURCE_LICENCES = [
  ...OUTGOING_LICENCES,
  "cc-by-3.0",
  "cc-by-sa-3.0",
  "cc-by-nc-3.0",
  "cc-by-nc-sa-3.0",
  "cc-by-nd-3.0",
  "cc-by-nc-nd-3.0",
  "public-domain",
] as const;
export type SourceLicence = (typeof SOURCE_LICENCES)[number];

/** Why an outgoing licence cannot follow a source licence. */
export type LicenceRefusal = "no-derivatives" | "all-rights-reserved" | "share-alike" | "non-commercial" | "attribution";
export type LicenceCheck = { ok: true } | { ok: false; reason: LicenceRefusal };

/** Version of the rights declaration text the submitter accepts (plan §1). */
export const RIGHTS_DECLARATION_VERSION = "rights-v1";

interface CcTerms {
  nc: boolean;
  sa: boolean;
  nd: boolean;
}

const ccPattern = /^cc-by((?:-nc)?)((?:-sa|-nd)?)-(?:3\.0|4\.0)$/;

/** The CC BY family's elements, or null for CC0, public domain and original. */
function ccTerms(licence: SourceLicence): CcTerms | null {
  const match = ccPattern.exec(licence);
  if (!match) return null;
  return { nc: match[1] === "-nc", sa: match[2] === "-sa", nd: match[2] === "-nd" };
}

const sameTerms = (left: CcTerms | null, right: CcTerms) =>
  !!left && left.nc === right.nc && left.sa === right.sa && left.nd === right.nd;

export function isOutgoingLicence(value: unknown): value is OutgoingLicence {
  return (OUTGOING_LICENCES as readonly unknown[]).includes(value);
}

export function isSourceLicence(value: unknown): value is SourceLicence {
  return (SOURCE_LICENCES as readonly unknown[]).includes(value);
}

/**
 * Whether a translation or adaptation of a `source` work may be published under `outgoing`.
 * - CC0 and public domain allow anything.
 * - ND forbids adaptation; so does an all-rights-reserved original, whose licence grants none.
 * - SA keeps the same element set (3.0 → 4.0 allowed, since the outgoing set is 4.0).
 * - NC keeps NC.
 * - BY (any CC BY licence) rules out CC0 and original.
 */
export function checkLicence(outgoing: OutgoingLicence, source: SourceLicence): LicenceCheck {
  if (source === "cc0-1.0" || source === "public-domain") return { ok: true };
  if (source === "original") return { ok: false, reason: "all-rights-reserved" };
  const from = ccTerms(source)!;
  if (from.nd) return { ok: false, reason: "no-derivatives" };
  const to = ccTerms(outgoing);
  if (from.sa) return sameTerms(to, from) ? { ok: true } : { ok: false, reason: "share-alike" };
  if (!to) return { ok: false, reason: "attribution" };
  if (from.nc && !to.nc) return { ok: false, reason: "non-commercial" };
  return { ok: true };
}

/** "CC0 1.0", "CC BY-NC-SA 4.0"; null for licences whose name is translated (original, public domain). */
export function creativeCommonsName(licence: SourceLicence): string | null {
  if (licence === "cc0-1.0") return "CC0 1.0";
  const match = /^cc-(by(?:-nc)?(?:-sa|-nd)?)-(3\.0|4\.0)$/.exec(licence);
  return match ? `CC ${match[1].toUpperCase()} ${match[2]}` : null;
}

export function licenceCompatible(outgoing: OutgoingLicence, source: SourceLicence): boolean {
  return checkLicence(outgoing, source).ok;
}

/** The outgoing licences a submitter may choose for an adaptation of `source`, in display order. */
export function compatibleOutgoingLicences(source: SourceLicence): OutgoingLicence[] {
  return OUTGOING_LICENCES.filter((outgoing) => licenceCompatible(outgoing, source));
}

/** The licence deed, or null for original work and the public domain. */
export function licenceUrl(licence: SourceLicence): string | null {
  if (licence === "cc0-1.0") return "https://creativecommons.org/publicdomain/zero/1.0/";
  const match = /^cc-(by(?:-nc)?(?:-sa|-nd)?)-(3\.0|4\.0)$/.exec(licence);
  return match ? `https://creativecommons.org/licenses/${match[1]}/${match[2]}/` : null;
}

const httpsUrl = z.string().max(500).refine((value) => {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch {
    return false;
  }
}, "must be an https URL");

const line = (max: number) => z.string().trim().min(1).max(max);

/** Read existing credits with the original HTTPS, credential and length checks, including old drafts. */
export const storedDerivedFromSchema = z.strictObject({
  title: line(200),
  authors: z.array(line(200)).min(1).max(50),
  publisher: line(200).optional(),
  url: httpsUrl.optional(),
  licence: z.enum(SOURCE_LICENCES),
  /** Copyright and trademark lines, kept verbatim. */
  notice: line(2000).optional(),
  /** What this version changed, per locale, such as 「繁體中文翻譯」. */
  changes: z.partialRecord(z.enum(LIBRARY_LOCALES), line(1000)).refine((value) => Object.keys(value).length > 0, "describe the changes"),
});

// The database's library__derived_from_valid checks the raw string, not the URL parser's
// repaired scheme, slashes or authority. Exclude controls and lone surrogates from JSONB input.
const sourceUrl = /^https:\/\/[^\s\p{Cc}\p{Cs}/?#@\\]+(?:[/?#][^\s\p{Cc}\p{Cs}]*)?$/u;

/** The source of a new translation or adaptation, for both compilation and submission. */
export const derivedFromSchema = storedDerivedFromSchema.extend({
  url: httpsUrl.regex(sourceUrl, "must start with https:// and contain no credentials or whitespace").optional(),
});
export type DerivedFrom = z.infer<typeof derivedFromSchema>;
