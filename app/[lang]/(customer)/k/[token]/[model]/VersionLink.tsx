"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import type { ComponentProps } from "react";
import { DRAWINGS, withTab } from "@/components/reviewtab";

/** A link to another version of the model, which keeps the tab that is shown. Not prefetched: that would count as a look. */
export function VersionLink({ path, version, ...props }: { path: string; version: number } & Omit<ComponentProps<typeof Link>, "href" | "prefetch">) {
  const drawings = useSearchParams().get("view") === DRAWINGS;
  return <Link {...props} prefetch={false} href={path + withTab(`v=${version}`, drawings)} />;
}
