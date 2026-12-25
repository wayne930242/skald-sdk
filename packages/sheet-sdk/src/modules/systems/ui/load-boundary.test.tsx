import { Suspense, use, useState } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { LoadBoundary } from "./load-boundary";
import { renewFailedLoads, retryableLoad } from "./retryable-lazy";

afterEach(cleanup);

it("one retry mounts every failed part again, and leaves a loaded part as it is", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const load = vi.fn<() => Promise<string>>().mockRejectedValueOnce(new Error("ChunkLoadError")).mockResolvedValue("loaded");
  const read = retryableLoad(load);
  function Part({ name }: { name: string }) {
    return <p>{name} {use(read())}</p>;
  }
  function Typed() {
    const [value, setValue] = useState("");
    return <input aria-label="note" value={value} onChange={(event) => setValue(event.target.value)} />;
  }
  await act(async () => {
    render(
      <>
        <LoadBoundary error={<button type="button" onClick={renewFailedLoads}>retry</button>}><Suspense><Part name="tray" /></Suspense></LoadBoundary>
        <LoadBoundary error={<p>plain chip</p>}><Suspense><Part name="chip" /></Suspense></LoadBoundary>
        <LoadBoundary error={null}><Typed /></LoadBoundary>
      </>,
    );
  });
  expect(screen.getByText("plain chip")).toBeInTheDocument();
  expect(load).toHaveBeenCalledTimes(1);
  fireEvent.change(screen.getByLabelText("note"), { target: { value: "kept" } });
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "retry" })); });
  expect(await screen.findByText("tray loaded")).toBeInTheDocument();
  expect(screen.getByText("chip loaded")).toBeInTheDocument();
  expect(screen.getByLabelText("note")).toHaveValue("kept");
  expect(load).toHaveBeenCalledTimes(2);
});

it("shows the error again when the retry fails too, without loading by itself", async () => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  const load = vi.fn<() => Promise<string>>().mockRejectedValue(new Error("ChunkLoadError"));
  const read = retryableLoad(load);
  function Part() {
    return <p>{use(read())}</p>;
  }
  await act(async () => {
    render(<LoadBoundary error={<button type="button" onClick={renewFailedLoads}>retry</button>}><Suspense><Part /></Suspense></LoadBoundary>);
  });
  await act(async () => { fireEvent.click(screen.getByRole("button", { name: "retry" })); });
  expect(await screen.findByRole("button", { name: "retry" })).toBeInTheDocument();
  expect(load).toHaveBeenCalledTimes(2);
});
