// A small queue shared by the QA report and the draft editor. "Insert" in the report adds a fix here,
// and the editor applies the queued fixes when it opens (or straight away, if it is already open).
// Module state only: nothing is saved until the person saves the draft.

import type { FixOption } from "./suggest";

export type QueuedFix = FixOption & { id: number };

let nextId = 1;
const pending: QueuedFix[] = [];
const listeners = new Set<(fix: QueuedFix) => void>();

export function queueFix(option: FixOption) {
  const item: QueuedFix = { ...option, id: nextId++ };
  if (listeners.size > 0) listeners.forEach((l) => l(item));
  else pending.push(item);
}

/** Takes every fix that is waiting. Called when the editor opens. */
export function drainFixes(): QueuedFix[] {
  return pending.splice(0, pending.length);
}

/** Calls `listener` for each fix queued while it stays subscribed. Returns the unsubscribe function. */
export function onQueuedFix(listener: (fix: QueuedFix) => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
