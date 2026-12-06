import { useSyncExternalStore } from "react";
import type { IdentityStatus, Role } from "@/api/schemas";

export interface ZeroTrustCheckEvent {
  id: string;
  timestamp: number;
  address: string;
  status: IdentityStatus | "Error";
  role?: Role;
  passed: boolean;
  latencyMs: number;
  source: "chain" | "mock";
  detail: string;
}

const MAX_CHECKS = 12;
let checks: ZeroTrustCheckEvent[] = [];
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) {
    listener();
  }
}

export function recordZeroTrustCheck(entry: Omit<ZeroTrustCheckEvent, "id">) {
  const next: ZeroTrustCheckEvent = {
    ...entry,
    id: `${entry.timestamp}-${Math.random().toString(36).slice(2, 7)}`,
  };
  checks = [next, ...checks].slice(0, MAX_CHECKS);
  emit();
}

export function clearZeroTrustChecks() {
  checks = [];
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function getSnapshot() {
  return checks;
}

export function useZeroTrustChecks() {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
