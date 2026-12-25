import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useRollPanelStore } from "../../../stores/roll-panel-store";
import { useRollFollowUpState, type RollFollowUpCharacter } from "../../roll-follow-ups";
import { useAppliedChanges, useBusy } from "../applied-changes";
import { claim } from "../state";

function record(id: string) {
  useRollPanelStore.getState().recordResult({
    id, timestamp: 1, label: id, total: 1, rolls: [1], visibility: "all", sentToChat: false,
  });
}

function sheet() {
  const data: Record<string, unknown> = { score: 8 };
  return {
    id: "sheet", writable: true, data,
    setField(path: string, next: unknown) {
      data[path] = typeof next === "function" ? next(data[path]) : next;
    },
    save: vi.fn(async () => {}),
  } satisfies RollFollowUpCharacter;
}

beforeEach(() => {
  useRollPanelStore.getState().reset();
  record("one");
  record("two");
});
afterEach(cleanup);

it("claims a key once across a reopen, independently for each result and key", () => {
  const open = (id: string) => renderHook(() => useRollFollowUpState(id));
  const first = open("one");
  act(() => { expect(claim(first.result.current.updateState, "action")).toBe(true); });
  first.unmount();
  const reopened = open("one");
  const second = open("two");
  act(() => {
    expect(claim(reopened.result.current.updateState, "action")).toBe(false);
    expect(claim(reopened.result.current.updateState, "another")).toBe(true);
    expect(claim(second.result.current.updateState, "action")).toBe(true);
  });
});

it("reverts a write on failed save without recording an undo", async () => {
  const character = sheet();
  character.save.mockImplementationOnce(async () => {
    expect(character.data.score).toBe(5);
    throw new Error("offline");
  });
  const failed = vi.fn();
  const { result } = renderHook(() => useAppliedChanges(character, useRollFollowUpState("one"), failed));
  await act(async () => { expect(await result.current.apply({ score: 5 })).toBe(false); });
  expect(character.data.score).toBe(8);
  expect(failed).toHaveBeenCalledOnce();
  expect(result.current.changes).toEqual([]);
  expect(await result.current.undo()).toBe(false);
});

it("allows only one undo, including when the applied card reopens", async () => {
  const character = sheet();
  const open = () => renderHook(() => useAppliedChanges(character, useRollFollowUpState("one"), vi.fn()));
  const first = open();
  await act(async () => { expect(await first.result.current.apply({ score: 5 })).toBe(true); });
  first.unmount();
  const { result } = open();
  expect(result.current.changes).toEqual([{ path: "score", before: 8, after: 5 }]);
  await act(async () => {
    expect(await Promise.all([result.current.undo(), result.current.undo()])).toEqual([true, false]);
    expect(await result.current.undo()).toBe(false);
  });
  expect(result.current.undone).toBe(true);
  expect(character.data.score).toBe(8);
  expect(character.save).toHaveBeenCalledTimes(2);
});

it("keeps a pending action busy across a reopen and releases it when it settles", async () => {
  const open = () => renderHook(() => useBusy(useRollFollowUpState("one")));
  const first = open();
  const { promise, resolve } = Promise.withResolvers<void>();
  let running: Promise<void>;
  act(() => { running = first.result.current.run(() => promise); });
  first.unmount();
  const { result } = open();
  const action = vi.fn(async () => {});
  expect(result.current.busy).toBe(true);
  await result.current.run(action);
  expect(action).not.toHaveBeenCalled();
  await act(async () => { resolve(); await running; });
  expect(result.current.busy).toBe(false);
  await act(async () => { await result.current.run(action); });
  expect(action).toHaveBeenCalledOnce();
});
