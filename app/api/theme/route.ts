import { switchHandler } from "next-app-kit/next";
import { isTheme, THEME_COOKIE } from "@/components/theme";

// The theme switch (components/ThemeSwitch.tsx) posts here, as the language switch posts to /api/language.
export const { POST } = switchHandler({ field: "theme", cookie: THEME_COOKIE, allowed: isTheme });
