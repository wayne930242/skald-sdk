"use client";

import { useState, useCallback, useMemo } from "react";
import { useTranslations } from "next-intl";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@skald/sheet-sdk/components/ui/dialog";
import type { LifeEvent, LifeEventState } from "@skald/system-coc7e/public/types";
import { applyLifeEventSelection, clearLifeEventEffects } from "../../index";
import { Button } from "@skald/sheet-sdk/components/ui/button";
import type { SheetAdapterInput } from "@skald/sheet-sdk/modules/character/ui/sheet-host/sheet-adapter-resolution";

export function useLifeEventDialog(system: SheetAdapterInput["system"]) {
  const tLifeEventsModal = useTranslations("lifeEventsModal");
  const tLifeEvent = useTranslations("lifeEvent");

  const [isLifeEventModalOpen, setIsLifeEventModalOpen] = useState(false);
  const [lifeEventModalContext, setLifeEventModalContext] = useState<{
    setData: (
      updater:
        | Record<string, unknown>
        | ((prev: Record<string, unknown>) => Record<string, unknown>),
    ) => void;
    state: LifeEventState;
  } | null>(null);
  const [selectedLifeEventId, setSelectedLifeEventId] = useState<string>("");

  const lifeEventsData = (system.gameData.lifeEvents as
    | { events: LifeEvent[] }
    | undefined) || { events: [] };

  const handleOpenLifeEventModal = useCallback(
    (
      data: Record<string, unknown>,
      setData: (
        updater:
          | Record<string, unknown>
          | ((prev: Record<string, unknown>) => Record<string, unknown>),
      ) => void,
    ) => {
      const state =
        (data.lifeEventState as LifeEventState | undefined) ||
        ({ applied: false, eventId: "", roll: null } as LifeEventState);
      setLifeEventModalContext({ setData, state });
      setSelectedLifeEventId(state.eventId || "");
      setIsLifeEventModalOpen(true);
    },
    [],
  );

  const handleCloseLifeEventModal = useCallback(() => {
    setIsLifeEventModalOpen(false);
    setLifeEventModalContext(null);
    setSelectedLifeEventId("");
  }, []);

  const selectedLifeEvent = useMemo(
    () =>
      lifeEventsData.events.find((event) => event.id === selectedLifeEventId) ||
      null,
    [lifeEventsData.events, selectedLifeEventId],
  );

  const handleRandomLifeEvent = useCallback(() => {
    if (!lifeEventsData.events.length) return;
    const idx = Math.floor(Math.random() * lifeEventsData.events.length);
    const event = lifeEventsData.events[idx];
    setSelectedLifeEventId(event.id);
  }, [lifeEventsData.events]);

  const handleApplyLifeEvent = useCallback(() => {
    if (!lifeEventModalContext || !selectedLifeEventId) return;

    if (selectedLifeEventId === "__none__") {
      lifeEventModalContext.setData((prev) => ({
        ...clearLifeEventEffects(prev, lifeEventsData.events),
        lifeEventTitle: "",
      }));
      handleCloseLifeEventModal();
      return;
    }

    if (!selectedLifeEvent) return;

    const eventTitle = tLifeEvent(`${selectedLifeEvent.id}.name`);
    lifeEventModalContext.setData((prev) => ({
      ...applyLifeEventSelection(prev, selectedLifeEvent, lifeEventsData.events),
      lifeEventTitle: eventTitle,
    }));
    handleCloseLifeEventModal();
  }, [
    lifeEventModalContext,
    selectedLifeEventId,
    selectedLifeEvent,
    lifeEventsData.events,
    tLifeEvent,
    handleCloseLifeEventModal,
  ]);

  const dialog = (
    <Dialog
      open={isLifeEventModalOpen}
      onOpenChange={(open) => !open && handleCloseLifeEventModal()}
    >
      <DialogContent size="reading">
        <DialogHeader>
          <DialogTitle>{tLifeEventsModal("title")}</DialogTitle>
          <DialogDescription>{tLifeEventsModal("description")}</DialogDescription>
        </DialogHeader>

        <div className="space-y-2 max-h-[52vh] overflow-y-auto pr-1">
          <button
            type="button"
            className={`w-full text-left rounded-md border p-3 transition-colors ${
              selectedLifeEventId === "__none__"
                ? "border-primary bg-primary/10"
                : "hover:bg-muted"
            }`}
            onClick={() => setSelectedLifeEventId("__none__")}
          >
            <div className="font-medium text-sm">{tLifeEventsModal("noneOption")}</div>
            <div className="text-xs text-muted-foreground">
              {tLifeEventsModal("noneOptionDescription")}
            </div>
          </button>
          {lifeEventsData.events.map((event) => {
            const isSelected = selectedLifeEventId === event.id;
            return (
              <button
                key={event.id}
                type="button"
                className={`w-full text-left rounded-md border p-3 transition-colors ${
                  isSelected ? "border-primary bg-primary/10" : "hover:bg-muted"
                }`}
                onClick={() => setSelectedLifeEventId(event.id)}
              >
                <div className="font-medium text-sm">
                  {event.roll}. {tLifeEvent(`${event.id}.name`)}
                </div>
                <div className="text-xs text-muted-foreground">
                  {tLifeEvent(`${event.id}.summary`)}
                </div>
              </button>
            );
          })}
        </div>

        <div className="text-xs text-muted-foreground">
          {selectedLifeEventId === "__none__"
            ? tLifeEventsModal("selected", {
                event: tLifeEventsModal("noneOption"),
              })
            : selectedLifeEvent
            ? tLifeEventsModal("selected", {
                event: tLifeEvent(`${selectedLifeEvent.id}.name`),
              })
            : tLifeEventsModal("noSelection")}
        </div>

        {lifeEventModalContext?.state.applied && (
          <div className="text-xs text-amber-600">
            {tLifeEventsModal("alreadyApplied")}
          </div>
        )}

        <div data-mini-clear="" className="flex justify-end gap-2">
          <Button variant="outline" onClick={handleRandomLifeEvent}>
            {tLifeEventsModal("random")}
          </Button>
          <Button variant="outline" onClick={handleCloseLifeEventModal}>
            {tLifeEventsModal("cancel")}
          </Button>
          <Button
            onClick={handleApplyLifeEvent}
            disabled={!selectedLifeEvent && selectedLifeEventId !== "__none__"}
          >
            {tLifeEventsModal("apply")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );

  return { handleOpenLifeEventModal, dialog };
}
