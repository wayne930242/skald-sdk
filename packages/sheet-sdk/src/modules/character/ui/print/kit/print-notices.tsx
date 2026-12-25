import type { SystemExportNotice } from "@skald/sheet-sdk/modules/systems/domain/system-plugin";
import { PrintAttribution } from "./print-attribution";

/** One line of a book notice as printed: its title first, then every other field in the notice's own order. */
export interface PrintNoticeLine {
  key: string;
  text: string;
  heading: boolean;
}

/**
 * A System's book notice (`SystemPlugin.loadExportNotices`) as lines to print, verbatim: the kit
 * reads no field by name but `id` (never printed) and `title` (printed first, as a heading).
 */
export function printNoticeLines(notice: SystemExportNotice): PrintNoticeLine[] {
  return [
    { key: "title", text: notice.title, heading: true },
    ...Object.entries(notice)
      .filter(([key, text]) => key !== "id" && key !== "title" && typeof text === "string" && text.trim())
      .map(([key, text]) => ({ key, text, heading: false })),
  ];
}

/** One line of a notice: the attribution's small grey type, its URLs as links; the title in bold. */
export function PrintNoticeLine({ line }: { line: PrintNoticeLine }) {
  return (
    <PrintAttribution className={line.heading ? "pk-notice-title" : undefined}>
      {line.text}
    </PrintAttribution>
  );
}

/**
 * The complete notices of the books a character's content comes from, in the page body (never the
 * footer), in English as the books word them. Each notice keeps its lines together on a page.
 */
export function PrintNotices({ notices }: { notices: readonly SystemExportNotice[] }) {
  return (
    <div className="pk-notices" lang="en" data-print-notices="">
      {notices.map((notice) => (
        <section key={notice.id} className="pk-notice" data-print-notice={notice.id}>
          {printNoticeLines(notice).map((line) => <PrintNoticeLine key={line.key} line={line} />)}
        </section>
      ))}
    </div>
  );
}
