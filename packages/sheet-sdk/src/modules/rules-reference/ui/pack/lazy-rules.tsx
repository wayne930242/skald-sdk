"use client";
import { Suspense, useState } from "react";
import { useTranslations } from "next-intl";
import { retryableLazy } from "@skald/sheet-sdk/modules/systems/ui/retryable-lazy";

const Dialog = retryableLazy(() => import("./system-rules-dialog").then(m => ({ default: m.SystemRulesDialog })));
export function LazyRulesDialog(props: React.ComponentProps<typeof Dialog>) {
  // The caller can be a sheet header; loading feedback belongs inside the dialog.
  return props.open && <Suspense fallback={null}><Dialog {...props} /></Suspense>;
}
export function PackRulesButton({ systemId }: { systemId: string }) {
  const t = useTranslations("packRules");
  const [open, setOpen] = useState(false);
  return <><button className="rounded border px-3 py-2" onClick={() => setOpen(true)}>{t("title")}</button>
    <LazyRulesDialog systemId={systemId} open={open} onOpenChange={setOpen} /></>;
}
