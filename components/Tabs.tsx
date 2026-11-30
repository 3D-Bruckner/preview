"use client";
// The kit's tabs (next-app-kit-ui: keyboard, ARIA, ?tab=) in preview's look: the open one in bold on a raised segment, not by colour alone.
import { Tabs as KitTabs, type TabsProps } from "next-app-kit-ui";

const TAB = "tabular min-h-10 rounded-md px-3 text-[0.9375rem]";
const LOOK = {
  list: "grid auto-cols-fr grid-flow-col gap-1 rounded-md bg-surface p-1",
  tab: `${TAB} font-medium text-muted hover:text-ink`,
  selected: `${TAB} bg-paper font-bold text-ink shadow-sm ring-1 ring-border`,
  panel: "pt-2",
};

export function Tabs(props: Omit<TabsProps, "look">) {
  return <KitTabs {...props} look={LOOK} />;
}
