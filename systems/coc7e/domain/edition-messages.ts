/** The shape of a next-intl catalog; domain code imports no React or Next.js. */
interface Labels { [key: string]: string | Labels }

/** A label catalog with a host edition's labels laid over it; the catalog itself on a host without one. */
export function withEditionMessages(own: Labels, edition: Labels | undefined): Labels {
  if (!edition) return own;
  const merged = { ...own };
  for (const [key, value] of Object.entries(edition)) {
    const base = merged[key];
    merged[key] = typeof value === "object" && typeof base === "object" ? withEditionMessages(base, value) : value;
  }
  return merged;
}
