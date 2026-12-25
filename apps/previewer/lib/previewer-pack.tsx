"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useMemo, useRef, useState } from "react";
import { SystemProvider } from "@skald/sheet-sdk/components/providers";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import { SystemRulesDialog } from "@skald/sheet-sdk/modules/rules-reference/ui/pack/system-rules-dialog";
import { systemRulesPort } from "@skald/sheet-sdk/modules/systems/ui/core-ports";
import { bindHostPort, HostPortsProvider } from "@skald/sheet-sdk/modules/systems/ui/host-ports";
import { AgentChat } from "./agent-chat";
import { usePackTrial, type PackSelection, type Prepared } from "./pack-trial";
import { LocaleSwitch } from "./previewer-nav";
import { SheetBody } from "./previewer-sheet";
import { Live } from "./scenario/report";
import { MODES, type PreviewMode } from "./systems";

interface PackSheetProps {
  preview: Prepared;
  data: Record<string, unknown>;
  onChange: (data: Record<string, unknown>) => void;
}

function PackSheet({ preview, data, onChange }: PackSheetProps) {
  const t = useTranslations('previewer');
  const [mode, setMode] = useState<PreviewMode>('play');
  const [open, setOpen] = useState(false);
  const { system, reader } = preview;
  const slug = system.config.id;
  const ports = useMemo(() => [bindHostPort(systemRulesPort, async (id: string) => {
    if (id !== slug) throw new Error(`Unknown system: ${id}`);
    return reader;
  })], [slug, reader]);
  // The key opens a saved pack's sheet anew; the mode above it stays.
  return <HostPortsProvider ports={ports}><SystemProvider key={system.runtime?.templateVersionId} system={system}>
    <h2 className="text-xl font-semibold">{system.config.name} · {system.config.version}</h2>
    <div className="flex flex-wrap gap-2">
      {MODES.map(m => <button key={m} className="rounded-btn border px-3 py-1 aria-pressed:bg-muted" aria-pressed={m === mode} onClick={() => setMode(m)}>{t(`modes.${m}`)}</button>)}
      <button className="rounded-btn border px-3 py-1" onClick={() => setOpen(true)}>{t('systemPack.rules')}</button>
    </div>
    <SystemRulesDialog systemId={slug} open={open} onOpenChange={setOpen} />
    <SheetBody preview={preview} slug={slug} mode={mode} initialData={data} onChange={onChange} onClosePrint={() => setMode('play')} />
  </SystemProvider></HostPortsProvider>;
}

function Trial({ selection, iconNames, onChecked }: {
  selection: PackSelection; iconNames: string[]; onChecked: (compiled: boolean) => void;
}) {
  const t = useTranslations('previewer');
  const { trial, keep } = usePackTrial(selection, iconNames);
  useEffect(() => { if (trial) onChecked(trial.ok); }, [trial, onChecked]);
  if (!trial) return <p role="status">{t('packs.checking')}</p>;
  const { shown, ok, problems, live } = trial;
  return <>
    {live && <Live report={{ ok }} stale={!ok && !!shown} {...live} />}
    {problems.length > 0 && <ul role={ok ? undefined : 'alert'} className="space-y-1 font-mono text-sm wrap-anywhere">
      {problems.map((problem, n) => <li key={n}>{problem}</li>)}
    </ul>}
    {!ok && problems.length === 0 && <p role="alert">{t('systemPack.failed')}</p>}
    {shown && <PackSheet preview={shown.preview} data={shown.data} onChange={keep} />}
  </>;
}

export function PreviewerPack({ iconNames, folders = [] }: { iconNames: string[]; folders?: readonly string[] }) {
  const t = useTranslations('previewer');
  const locale = useLocale();
  const own = folders.find((dir) => dir.startsWith('system-packs/'));
  const [choice, setChoice] = useState<{ id: number; selection?: PackSelection }>({
    id: 0, selection: own ? { kind: 'folder', dir: own } : undefined,
  });
  const [checked, setChecked] = useState<boolean>();
  const area = useRef<HTMLDivElement>(null);
  const { selection } = choice;
  const select = (next: PackSelection) => {
    setChecked(undefined);
    setChoice((last) => ({ id: last.id + 1, selection: next }));
  };
  return <main className="mx-auto max-w-7xl space-y-4 px-4 py-8">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <Link href={`/${locale}`} className="underline">{t('home')}</Link>
      <LocaleSwitch path={(next) => `/${next}/pack`} />
    </div>
    <h1 className="text-2xl font-semibold">{t('systemPack.title')}</h1>
    <p>{t('systemPack.note')}</p>
    {folders.length > 0 && <div role="group" aria-label={t('systemPack.folders')} className="flex flex-wrap gap-2">
      {folders.map((dir) => {
        const chosen = selection?.kind === 'folder' && selection.dir === dir;
        return <Button key={dir} size="sm" variant={chosen ? 'default' : 'secondary'} aria-pressed={chosen} title={dir}
          onClick={() => select({ kind: 'folder', dir })}>{dir.startsWith('system-packs/') ? dir : t('systemPack.example')}</Button>;
      })}
    </div>}
    <label className="block">{t('packs.load')} <input type="file" accept=".json,application/json" onChange={e => {
      const file = e.target.files?.[0]; e.target.value = ''; if (file) select({ kind: 'file', file });
    }} /></label>
    {selection && <div ref={area} className="space-y-4">
      <Trial key={choice.id} selection={selection} iconNames={iconNames} onChecked={setChecked} />
    </div>}
    {selection && checked !== undefined &&
      <AgentChat about={selection.kind === 'folder' ? selection.dir : selection.file.name} compiled={checked} area={area} own={selection.kind === 'folder'} />}
  </main>;
}
