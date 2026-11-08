const listeners = new Set<() => void>();

/** Chat drafts live in component state. Zeroize notifies mounted composers. */
export function onClearLocalDrafts(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function clearLocalDrafts(): void {
  for (const listener of listeners) listener();
}
