export function readStorage({ key }: { key: string }): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeStorage({ key, value }: { key: string; value: string | null }): void {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // In-memory preferences still work when WebKit storage is unavailable.
  }
}
