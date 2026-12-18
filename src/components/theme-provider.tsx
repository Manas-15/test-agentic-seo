"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";
import type { ComponentProps } from "react";

/**
 * Light, dark or system theme. The class "dark" is set on <html>.
 *
 * next-themes renders a small <script> that sets the theme before the page paints. The server sends it as a normal script, so it runs.
 * When React renders it again in the browser, React 19 warns that scripts in components never run. The browser has already run it,
 * so there it is rendered as a data block (type="application/json"), which React accepts without a warning.
 */
export function ThemeProvider({ children, ...props }: ComponentProps<typeof NextThemesProvider>) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
      scriptProps={typeof window === "undefined" ? undefined : { type: "application/json" }}
      {...props}
    >
      {children}
    </NextThemesProvider>
  );
}
