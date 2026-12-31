/* Three-way merge for an open form: what it started from, what is saved now, what the user has. */

export type MergeResult<T> = {
  draft: T;
  /** Fields both sides changed to different values. The user's version stays in the draft. */
  conflicts: (keyof T & string)[];
};

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isBlank(value: unknown): boolean {
  if (value === undefined || value === null || value === "") return true;
  if (Array.isArray(value)) return value.length === 0;
  if (isPlainObject(value)) return Object.values(value).every(isBlank);
  return false;
}

/**
 * A value without what saving changes on its own: edge spaces, blank rows the
 * user is still filling in, and the ids rows get once they are stored.
 */
function canonical(value: unknown): unknown {
  if (typeof value === "string") return value.trim().replace(/\s+/g, " ");
  if (Array.isArray(value)) return value.map(canonical).filter((item) => !isBlank(item));
  if (isPlainObject(value)) {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key, item]) => key !== "id" && item !== undefined)
        .map(([key, item]) => [key, canonical(item)]),
    );
  }
  return value;
}

export function sameValue(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Equal apart from the differences saving makes by itself. */
export function sameContent(a: unknown, b: unknown): boolean {
  return sameValue(canonical(a), canonical(b));
}

/**
 * Merges lists item by item, keeping rows either side added at the end.
 * Undefined when an item was changed on both sides, or items were removed or
 * moved past each other: positions no longer name the same item then.
 */
function mergeList(base: unknown[], saved: unknown[], draft: unknown[]): unknown[] | undefined {
  if (saved.length < base.length || draft.length < base.length) return undefined;
  const merged: unknown[] = [];
  for (const [index, original] of base.entries()) {
    const mineChanged = !sameContent(draft[index], original);
    const theirsChanged = !sameContent(saved[index], original);
    if (mineChanged && theirsChanged) return undefined;
    merged.push(theirsChanged ? saved[index] : draft[index]);
  }
  return [...merged, ...saved.slice(base.length), ...draft.slice(base.length)];
}

/**
 * `base` is the saved value the draft last agreed with. A field the user left
 * alone takes the saved value; a field they changed stays theirs.
 */
export function mergeDraft<T extends object>({
  base,
  saved,
  draft,
}: {
  base: T;
  saved: T;
  draft: T;
}): MergeResult<T> {
  const merged = { ...draft };
  const conflicts: (keyof T & string)[] = [];
  for (const key in saved) {
    // Keeps the user's exact text (a trailing space, an empty new row) when
    // the saved copy is only a tidied version of it.
    if (sameContent(draft[key], saved[key])) continue;
    if (sameContent(draft[key], base[key])) {
      merged[key] = saved[key];
      continue;
    }
    if (sameContent(saved[key], base[key])) continue;
    const [baseList, savedList, draftList] = [base[key], saved[key], draft[key]];
    if (Array.isArray(baseList) && Array.isArray(savedList) && Array.isArray(draftList)) {
      const list = mergeList(baseList, savedList, draftList);
      if (list) {
        Object.assign(merged, { [key]: list });
        continue;
      }
    }
    conflicts.push(key);
  }
  return { draft: merged, conflicts };
}
