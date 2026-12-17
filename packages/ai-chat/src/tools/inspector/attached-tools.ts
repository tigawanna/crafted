/**
 * Tools the developer "attached" in the inspector. The dashboard chat sends
 * any attached tool the page's pack lacks (forwarded as `inspectorTools`),
 * so the model can be asked to call it from any page.
 */

let attached: ReadonlyArray<string> = [];
const listeners = new Set<() => void>();

export function subscribeAttachedTools({ listener }: { listener: () => void }) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getAttachedTools(): ReadonlyArray<string> {
  return attached;
}

export function toggleAttachedTool({ name }: { name: string }) {
  attached = attached.includes(name)
    ? attached.filter((current) => current !== name)
    : [...attached, name];
  for (const listener of listeners) listener();
}
