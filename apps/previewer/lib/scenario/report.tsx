import { useTranslations } from "next-intl";
import { Badge } from "@skald/sheet-sdk/components/ui/badge";
import type { ScenarioPreview } from "../scenario-preview-input";

export function Versions({ report }: { report: ScenarioPreview }) {
  const t = useTranslations("previewer.scenario");
  return (
    <div className="flex flex-wrap items-center gap-2 border-b px-4 py-2 text-xs">
      <span className="font-mono text-sm">{report.label}</span>
      <Badge variant="secondary">SDK {report.sdkVersion}</Badge>
      <Badge variant="secondary">{report.sourceSchema}</Badge>
      <Badge variant="secondary">{report.documentSchema}</Badge>
      {report.revision && <span className="text-muted-foreground">{t("revision")} <code>{report.revision}</code></span>}
    </div>
  );
}

export function Files({ report }: { report: ScenarioPreview }) {
  const t = useTranslations("previewer.scenario");
  const flagged = new Set(report.issues.map((issue) => issue.path));
  return (
    <aside className="order-last space-y-4 bg-muted/70 p-5 text-sm lg:order-none lg:max-h-[85dvh] lg:overflow-y-auto">
      <h2 className="font-semibold">{t("files", { count: report.files.length })}</h2>
      <p className="text-muted-foreground">{t("local")}</p>
      <ul className="space-y-2 font-mono text-xs">
        {report.files.map((path) => <li key={path}>{flagged.has(path) && <strong className="text-destructive">! </strong>}{path}</li>)}
      </ul>
    </aside>
  );
}

export function Checks({ report }: { report: ScenarioPreview }) {
  const t = useTranslations("previewer.scenario");
  const errors = report.issues.filter((issue) => issue.severity === "error").length;
  const warnings = report.issues.length - errors;
  return (
    <section className="space-y-3 text-sm" aria-label={t("checks")}>
      <div className="flex flex-wrap gap-2" role="status">
        {report.ok && <Badge className="bg-success/15 text-foreground">{t("passed")}</Badge>}
        {errors > 0 && <Badge variant="destructive">{t("errors", { count: errors })}</Badge>}
        {warnings > 0 && <Badge variant="outline">{t("warnings", { count: warnings })}</Badge>}
        <Badge variant="secondary">{t("skipped", { count: report.skippedChecks.length })}</Badge>
      </div>
      {report.issues.length > 0 && (
        <ul role={errors ? "alert" : undefined} className="max-h-80 space-y-3 overflow-auto rounded-card border bg-card p-4">
          {report.issues.map(({ code, path, line, detail, severity }, index) => (
            <li key={index}>
              <p className={severity === "error" ? "font-semibold text-destructive" : "font-semibold"}>
                {t(severity)} · {path || report.label} {line != null && t("line", { line })}
              </p>
              <p>{t(`issues.${code}`)} <code>{code}</code>{detail && <> · <code>{detail}</code></>}</p>
            </li>
          ))}
        </ul>
      )}
      <div className="space-y-1 rounded-card border bg-warning/10 p-4">
        {report.missingSystems.length > 0 && <p className="font-semibold">{t("missing", { systems: report.missingSystems.join(", ") })}</p>}
        <p>{t("notChecked", { checks: report.skippedChecks.map((key) => t(`skips.${key}`)).join(t("separator")) })}</p>
        <p className="text-muted-foreground">{t("handoff")}</p>
      </div>
    </section>
  );
}
