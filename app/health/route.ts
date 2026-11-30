import { healthHandler } from "next-app-kit/next";
import { runtime } from "@/app/_lib/runtime";

// What Docker's health check and Playwright wait for (next-app-kit); outside app/[lang], so the proxy leaves it alone.
export const dynamic = "force-dynamic";

export const { GET } = healthHandler(() => runtime().store.answers());
