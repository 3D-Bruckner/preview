import { switchHandler } from "next-app-kit/next";
import { isLocale, LANG_COOKIE } from "@/components/copy";

// The language switch (components/LanguageSwitch.tsx) posts here (next-app-kit): the picked language goes into a cookie that wins over the
// browser's languages, and the browser goes back to the page it came from. A plain form, so it works without JavaScript.
export const { POST } = switchHandler({ field: "lang", cookie: LANG_COOKIE, allowed: isLocale });
