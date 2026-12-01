// Which tab of a model page is shown is in its address (?view=drawings), so a link can open the drawings and another version keeps the tab.
export const DRAWINGS = "drawings";

/** The address with the tab in it; the 3D model is the one without. */
export function withTab(search: string, drawings: boolean): string {
  const q = new URLSearchParams(search);
  if (drawings) q.set("view", DRAWINGS);
  else q.delete("view");
  return q.size > 0 ? `?${q}` : "";
}
