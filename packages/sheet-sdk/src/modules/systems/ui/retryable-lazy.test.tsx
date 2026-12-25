import { Component, Suspense, useState, type ReactNode } from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { preloadableLazy, renewFailedLoads, retryableLazy, retryableLoad } from "./retryable-lazy";

afterEach(cleanup);
beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? <p role="alert">failed</p> : this.props.children;
  }
}

/** A boundary whose button remounts its view, renewing first when `renew` is set. */
function Retry({ renew, children }: { renew: boolean; children: ReactNode }) {
  const [attempt, setAttempt] = useState(0);
  return (
    <>
      <button type="button" onClick={() => { if (renew) renewFailedLoads(); setAttempt(attempt + 1); }}>
        retry
      </button>
      <Boundary key={attempt}>
        <Suspense fallback={null}>{children}</Suspense>
      </Boundary>
    </>
  );
}

const click = async (name: string) => {
  await act(async () => {
    fireEvent.click(screen.getByRole("button", { name }));
  });
};

function Counter() {
  const [count, setCount] = useState(0);
  return <button type="button" onClick={() => setCount(count + 1)}>count {count}</button>;
}

describe("retryableLazy", () => {
  it("imports a failed chunk again only after a renewal, and leaves a loaded sibling mounted", async () => {
    const load = vi.fn<() => Promise<{ default: () => ReactNode }>>()
      .mockRejectedValueOnce(new Error("ChunkLoadError"))
      .mockResolvedValue({ default: () => <p>loaded</p> });
    const Part = retryableLazy(load);
    const loadSibling = vi.fn(async () => ({ default: Counter }));
    const Sibling = retryableLazy(loadSibling);
    const view = (renew: boolean) => (
      <>
        <Retry renew={false}><Sibling /></Retry>
        <div data-testid="part"><Retry renew={renew}><Part /></Retry></div>
      </>
    );
    const { rerender } = await act(async () => render(view(false)));
    expect(screen.getByRole("alert")).toHaveTextContent("failed");
    await click("count 0");
    const retry = () => screen.getByTestId("part").querySelector("button") as HTMLElement;
    await act(async () => { fireEvent.click(retry()); });
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(load).toHaveBeenCalledTimes(1);
    await act(async () => { rerender(view(true)); });
    await act(async () => { fireEvent.click(retry()); });
    expect(screen.getByText("loaded")).toBeInTheDocument();
    expect(load).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("button", { name: "count 1" })).toBeInTheDocument();
    expect(loadSibling).toHaveBeenCalledTimes(1);
  });
});

describe("preloadableLazy", () => {
  it("loads again after a failed preload, and renders a preloaded component without a fallback", async () => {
    const load = vi.fn<() => Promise<() => ReactNode>>()
      .mockRejectedValueOnce(new Error("ChunkLoadError"))
      .mockResolvedValue(() => <p>tab body</p>);
    const tab = preloadableLazy(load);
    await expect(tab.preload()).rejects.toThrow("ChunkLoadError");
    await tab.preload();
    render(<Suspense fallback={<p>loading</p>}><tab.Component /></Suspense>);
    expect(screen.getByText("tab body")).toBeInTheDocument();
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("shows a failed render load, and loads again after a renewal", async () => {
    const load = vi.fn<() => Promise<() => ReactNode>>()
      .mockRejectedValueOnce(new Error("ChunkLoadError"))
      .mockResolvedValue(() => <p>tab body</p>);
    const tab = preloadableLazy(load);
    await act(async () => { render(<Retry renew><tab.Component /></Retry>); });
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(load).toHaveBeenCalledTimes(1);
    await click("retry");
    expect(screen.getByText("tab body")).toBeInTheDocument();
    expect(load).toHaveBeenCalledTimes(2);
  });
});

describe("retryableLoad", () => {
  const failingOnce = () =>
    vi.fn<(key: string) => Promise<string>>()
      .mockRejectedValueOnce(new Error("ChunkLoadError"))
      .mockImplementation(async (key) => `${key} loaded`);

  it("keeps one promise per key, a failed one until a renewal, a loaded one for good", async () => {
    const load = failingOnce();
    const read = retryableLoad(load);
    const failed = read("en");
    await expect(failed).rejects.toThrow("ChunkLoadError");
    expect(read("en")).toBe(failed);
    expect(load).toHaveBeenCalledTimes(1);
    renewFailedLoads();
    const loaded = read("en");
    await expect(loaded).resolves.toBe("en loaded");
    renewFailedLoads();
    expect(read("en")).toBe(loaded);
    expect(load).toHaveBeenCalledTimes(2);
    await expect(read("zh-TW")).resolves.toBe("zh-TW loaded");
  });

  it("renews two failed loads at once", async () => {
    const first = retryableLoad(failingOnce());
    const second = retryableLoad(failingOnce());
    await expect(first("a")).rejects.toThrow("ChunkLoadError");
    await expect(second("b")).rejects.toThrow("ChunkLoadError");
    renewFailedLoads();
    await expect(first("a")).resolves.toBe("a loaded");
    await expect(second("b")).resolves.toBe("b loaded");
  });

  it("retries one failed key for a caller outside render, and no other load", async () => {
    const load = vi.fn<() => Promise<string>>().mockRejectedValueOnce(new Error("ChunkLoadError")).mockResolvedValue("loaded");
    const read = retryableLoad(load);
    const other = retryableLoad(failingOnce());
    const failed = read();
    const otherFailed = other("a");
    await expect(failed).rejects.toThrow("ChunkLoadError");
    await expect(otherFailed).rejects.toThrow("ChunkLoadError");
    read.retry();
    const loaded = read();
    await expect(loaded).resolves.toBe("loaded");
    expect(other("a")).toBe(otherFailed);
    read.retry();
    expect(read()).toBe(loaded);
    expect(load).toHaveBeenCalledTimes(2);
  });
});
