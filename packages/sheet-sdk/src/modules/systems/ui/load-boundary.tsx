"use client";

import { Component, useSyncExternalStore, type ReactNode } from "react";
import { failedLoadRenewals, subscribeFailedLoadRenewals } from "./retryable-lazy";

/**
 * Keeps a failed load inside the part it wraps, showing `error` there. Any retry on the page
 * (`renewFailedLoads`) mounts every failed part again, since several often wait for one chunk; a
 * part that loaded stays as it is.
 */
export function LoadBoundary({ error, children }: { error: ReactNode; children: ReactNode }) {
  const renewals = useSyncExternalStore(subscribeFailedLoadRenewals, failedLoadRenewals, failedLoadRenewals);
  return <Boundary renewals={renewals} error={error}>{children}</Boundary>;
}

interface BoundaryProps {
  renewals: number;
  error: ReactNode;
  children: ReactNode;
}

class Boundary extends Component<BoundaryProps, { failed: boolean; renewals: number }> {
  state = { failed: false, renewals: this.props.renewals };

  static getDerivedStateFromProps({ renewals }: BoundaryProps, state: { renewals: number }) {
    return renewals === state.renewals ? null : { failed: false, renewals };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? this.props.error : this.props.children;
  }
}
