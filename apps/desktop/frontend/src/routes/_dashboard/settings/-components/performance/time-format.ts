/* Time labels for the performance charts. */
export function clockTime({ at }: { at: number }) {
  return new Date(at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function dayTime({ at }: { at: number }) {
  return new Date(at).toLocaleString([], {
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}
