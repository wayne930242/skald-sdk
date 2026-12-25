"use client";

import { retryableLazy } from "@skald/sheet-sdk/modules/systems/ui/retryable-lazy";

/**
 * Today's template renderers, loaded when a part of the play view first shows a template section or
 * field (edit mode, the later tabs). The play view loads from the layout's plugin registry, which
 * does not know the sheet page's chunks: a static import here would load a second copy of the
 * renderer set with the CoC sheet.
 */
export const LazySectionRenderer = retryableLazy(() =>
  import("@skald/sheet-sdk/modules/character/ui/renderer/section-renderer").then((module) => ({ default: module.SectionRenderer })),
);

export const LazyFieldRenderer = retryableLazy(() =>
  import("@skald/sheet-sdk/modules/character/ui/renderer/field-renderer").then((module) => ({ default: module.FieldRenderer })),
);
