"use client";
// The kit's dialogs (next-app-kit-ui: focus, Escape, naming) in preview's look.
import { ConfirmDialog as KitConfirmDialog, Dialog as KitDialog, type ConfirmDialogProps, type DialogProps } from "next-app-kit-ui";

const BUTTON = "inline-flex min-h-11 items-center rounded-md px-4 font-medium";
const look = (wide: boolean) => ({
  dialog: `m-auto w-[calc(100%-2rem)] rounded-md border border-border bg-paper p-5 text-ink ${wide ? "max-w-2xl" : "max-w-md"}`,
  title: "text-lg font-semibold",
  body: "mt-3 space-y-2",
  actions: "mt-5 flex justify-end gap-3",
  cancel: `${BUTTON} border border-line`,
  confirm: `${BUTTON} bg-danger text-paper disabled:opacity-50`,
});

export function Dialog({ wide = false, ...props }: Omit<DialogProps, "look"> & { wide?: boolean }) {
  return <KitDialog {...props} look={look(wide)} />;
}

/** A question with Cancel and a destructive confirm. */
export function ConfirmDialog(props: Omit<ConfirmDialogProps, "look">) {
  return <KitConfirmDialog {...props} look={look(false)} />;
}
