/** Leaf validators shared by scenarios and their nested documents. */
import { z } from "zod";
import { LIBRARY_LOCALES } from "@skald/sheet-sdk/modules/library/licensing";

/** Zod reads inherited object fields too. Only a record's own fields are author-supplied. */
export const ownFields = <T extends z.ZodType>(schema: T) => z.preprocess((value) =>
  value && typeof value === "object" && !Array.isArray(value) ? { ...value } : value, schema);

export const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const idSchema = z.string().max(64).regex(ID_PATTERN);
export const IMAGE_NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9_-]*(?:\.[A-Za-z0-9_-]+)*\.(?:png|jpe?g|webp)$/;
export const imageNameSchema = z.string().max(120).regex(IMAGE_NAME_PATTERN);

/** An image's stored file: `<sha256>.<ext>` in the item's folder, with its size. */
export const scenarioImageSchema = z.strictObject({
  assetPath: z.string().regex(/^[0-9a-f]{64}\.(?:png|jpg|webp)$/),
  width: z.number().int().min(1).max(20_000),
  height: z.number().int().min(1).max(20_000),
});

/** One value per locale. Partial records otherwise silently drop a __proto__ locale. */
export const localizedOwn = <T extends z.ZodType>(value: T) => z.unknown()
  .refine((data) => data == null || !Object.hasOwn(data, "__proto__"), "__proto__ key")
  .pipe(ownFields(z.partialRecord(z.enum(LIBRARY_LOCALES), ownFields(value))));

/** Only `https:` URLs without credentials, whitespace or control characters. */
export function isSafeExternalUrl(value: string): boolean {
  if (value.length > 2000 || /[\s\u0000-\u001f\u007f]/.test(value)) return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && url.hostname.length > 0;
  } catch {
    return false;
  }
}

/** A safe external URL already in its normalised form, as the compiler stores it. */
export function isNormalizedExternalUrl(value: string): boolean {
  if (!isSafeExternalUrl(value)) return false;
  try {
    return new URL(value).href === value;
  } catch {
    return false;
  }
}

/** Whether a JSON value has a `__proto__` key anywhere, which a later merge could turn into a prototype. */
export function hasProtoKey(value: unknown): boolean {
  const stack: unknown[] = [value];
  while (stack.length) {
    const current = stack.pop();
    if (current === null || typeof current !== "object") continue;
    if (Object.hasOwn(current, "__proto__")) return true;
    for (const child of Object.values(current)) stack.push(child);
  }
  return false;
}

/** JSON nesting depth, measured without recursion so hostile input cannot overflow the stack. */
export function exceedsDepth(value: unknown, limit: number): boolean {
  const stack: [unknown, number][] = [[value, 0]];
  while (stack.length) {
    const [current, depth] = stack.pop()!;
    if (current === null || typeof current !== "object") continue;
    if (depth >= limit) return true;
    for (const child of Object.values(current)) stack.push([child, depth + 1]);
  }
  return false;
}
