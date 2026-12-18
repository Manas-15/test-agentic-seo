// Public company details for the marketing site and legal pages. Set them with environment variables before launch.
// Legal pages show the {{company.*}} tokens filled from here.

export const SITE_URL = (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");

/** The public marketing site, where blog posts are read. Set NEXT_PUBLIC_MARKETING_URL to change it. */
export const MARKETING_URL = (process.env.NEXT_PUBLIC_MARKETING_URL || "https://www.agenticseo.tools").replace(/\/$/, "");

/** Official social profiles, shown in the site footer. */
export const socialLinks = [
  {
    label: "LinkedIn",
    href: "https://www.linkedin.com/company/agenticseo.tools/",
    icon: "M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433a2.062 2.062 0 1 1 0-4.125 2.062 2.062 0 0 1 0 4.125zM7.119 20.452H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z",
  },
  {
    label: "X",
    href: "https://x.com/Agentic_SEO",
    icon: "M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z",
  },
];

export const company = {
  name: "AgenticSEO",
  legalName: process.env.COMPANY_LEGAL_NAME || "Andolasoft Inc.",
  address: process.env.COMPANY_ADDRESS || "2059 Camden Ave, #118, San Jose, CA 95124, USA",
  email: process.env.COMPANY_EMAIL || "support@agenticseo.tools",
  privacyEmail: process.env.COMPANY_PRIVACY_EMAIL || process.env.COMPANY_EMAIL || "support@agenticseo.tools",
  jurisdiction: process.env.COMPANY_JURISDICTION || "California, United States",
  hosting: process.env.COMPANY_HOSTING || "Amazon Web Services (AWS)",
  url: SITE_URL,
};

/** Replaces {{company.key}} tokens in legal and docs text. */
export function fillCompanyTokens(text: string) {
  return text.replace(/\{\{company\.(\w+)\}\}/g, (m, k: string) => (k in company ? String(company[k as keyof typeof company]) : m));
}
