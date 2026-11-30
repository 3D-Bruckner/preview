import type { Page } from "@playwright/test";

/** With SECOND, the addresses the e2e server's PREVIEW_ALLOWED_EMAILS lets in: whoever runs the instance. */
export const OWNER = "owner@example.com";

/** Someone whose sessions, passkeys and assistants one test may end (the others are signed in as OWNER at the same time). */
export const SECOND = "second@example.com";

/** Signs the browser in through the kit's test-only route (PREVIEW_E2E=1) and opens `next`. */
export async function signIn(page: Page, next = "/", email = OWNER): Promise<void> {
  await page.goto(`/api/test/sign-in?${new URLSearchParams({ email, next })}`);
}
