"use client";

import { Skeleton } from "@skald/sheet-sdk/components/ui/skeleton";
import { EditPanels } from "./editor-host";
import { useCocInteraction } from "./interaction";
import { CombatPlay } from "./combat/combat-play";
import { PlayLoadBoundary } from "@skald/sheet-sdk/modules/systems/ui/play-load-boundary";

function PanelLoading() {
  return <Skeleton className="h-40 rounded-xl bg-muted/40" aria-hidden="true" />;
}

/**
 * 戰鬥. Play: weapon cards (a tap on 命中 rolls the weapon's skill, a firearm spends a
 * round, 裝填 reloads), dodge and fight back. Edit mode lists the weapons for editing,
 * adds from the library or a custom entry, and overrides MOV, damage bonus and build.
 */
export function CombatTab({ compact }: { compact: boolean }) {
  const editing = useCocInteraction().mode === "edit";
  return (
    <div className="space-y-3" data-coc-combat-tab={editing ? "edit" : "play"}>
      <PlayLoadBoundary marker="coc" fallback={<PanelLoading />}>
        {editing ? <EditPanels.Combat /> : <CombatPlay compact={compact} />}
      </PlayLoadBoundary>
    </div>
  );
}
