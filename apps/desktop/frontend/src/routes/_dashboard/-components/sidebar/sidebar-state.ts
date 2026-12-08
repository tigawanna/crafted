/* The shared SidebarProvider writes `sidebar_state` to a cookie but never reads it; restore it here. */
export function readSidebarOpen(): boolean {
  const match = document.cookie.match(/(?:^|;\s*)sidebar_state=(true|false)/);
  return match ? match[1] === "true" : true;
}
