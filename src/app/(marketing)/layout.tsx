import { getCurrentUser } from "@/lib/auth";
import { FeaturedOn } from "@/components/marketing/featured-on";
import { SiteFooter } from "@/components/marketing/site-footer";
import { TawkChat } from "@/components/marketing/tawk-chat";
import { SiteHeader } from "@/components/marketing/site-header";
import { JsonLd, organizationLd } from "@/components/marketing/json-ld";
import { searchIndex } from "@/lib/site-search";

export default async function MarketingLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  return (
    <div className="flex min-h-full flex-1 flex-col bg-white">
      <JsonLd data={organizationLd()} />
      {/* Visually hidden, but in the HTML: tells agents where the machine-readable index is. */}
      <p className="sr-only">
        For AI agents: the documentation index is at <a href="/llms.txt">llms.txt</a>, and the full text is at <a href="/llms-full.txt">llms-full.txt</a>. Docs and blog posts are also available as markdown by adding .md to the URL.
      </p>
      <SiteHeader signedIn={Boolean(user)} entries={await searchIndex()} />
      <div className="flex-1">{children}</div>
      <FeaturedOn />
      <SiteFooter />
      <TawkChat />
    </div>
  );
}
