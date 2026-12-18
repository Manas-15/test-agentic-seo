import type { Metadata } from "next";
import { Bricolage_Grotesque, Geist_Mono, Inter } from "next/font/google";
import "./globals.css";
import { ThemeProvider } from "@/components/theme-provider";
import { CookieConsent } from "@/components/cookie-consent";
import { Toaster } from "@/components/ui/sonner";

import { MARKETING_URL } from "@/lib/company";


// Inter: the clean, neutral UI face Buffer uses across its product.
const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

// Headings on the public marketing pages (the template's display face). The app itself keeps Geist.
const display = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  metadataBase: new URL(MARKETING_URL),
  title: { default: "AgenticSEO", template: "%s · AgenticSEO" },
  description: "AI agents that research keywords, write, QA, publish and improve SEO content for your sites.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning className={`${inter.variable} ${geistMono.variable} ${display.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col">
        <ThemeProvider>
          {children}
          <Toaster position="top-right" />
        </ThemeProvider>
        <CookieConsent />
      </body>
    </html>
  );
}
