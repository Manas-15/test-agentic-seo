import { Trash2 } from "lucide-react";
import { ActionButton, ActionForm, MarketFields } from "@/components/forms";
import { Card, Field, Input, Select } from "@/components/ui";
import { deleteSiteAction, detectPlatformAction } from "@/app/actions";
import { PLATFORMS, PLATFORM_LABEL } from "@/lib/platform";
import { detectMarkdownFormat, MARKDOWN_FORMATS, MARKDOWN_FORMAT_LABEL, type MarkdownFormatId } from "@/lib/markdown-format";
import { loadSettings } from "../shared";

export const metadata = { title: "Settings: General" };

export default async function GeneralSettings({ params, searchParams }: { params: Promise<{ siteId: string }>; searchParams: Promise<{ welcome?: string }> }) {
  const { siteId } = await params;
  const { welcome } = await searchParams;
  const { site, c, save, suggest } = await loadSettings(siteId);

  return (
    <div className="space-y-6">
      {welcome && (
        <div className="rounded-xl border border-brand-200 bg-brand-50 p-4 text-sm text-brand-900">
          Site created. Next: fill in the business profile, the calls to action, Search Console and publishing. Then run keyword research from the Overview.
        </div>
      )}
      <Card title="General">
        <ActionForm action={save("general")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Site name">
              <Input name="name" defaultValue={site.name} />
            </Field>
            <Field label="Website URL">
              <Input name="siteUrl" defaultValue={site.siteUrl} />
            </Field>
            <div className="sm:col-span-2">
              <Field
                label="Website platform"
                help={
                  c.platform.source === "detected"
                    ? `We detected this from your site (${c.platform.signals.join("; ") || "page code"}). Change it if it is wrong.`
                    : c.platform.source === "manual"
                      ? "You chose this. Publishing options will use it."
                      : "We could not tell. Choose it so publishing options fit your site."
                }
              >
                <Select name="platform" defaultValue={c.platform.id}>
                  <option value="">Not set</option>
                  {PLATFORMS.map((p) => (
                    <option key={p} value={p}>
                      {PLATFORM_LABEL[p]}
                    </option>
                  ))}
                </Select>
              </Field>
              <input type="hidden" name="platformDetected" value={c.platform.source === "detected" ? c.platform.id : ""} />
              <input type="hidden" name="platformSignals" value={c.platform.signals.join("\n")} />
              <input type="hidden" name="platformConfidence" value={c.platform.confidence} />
            </div>
            <div className="sm:col-span-2">
              <Field
                label="Article file format (.md download)"
                help={
                  c.markdownFormat.source === "detected"
                    ? "We picked this for your website. Download the article file in this layout so your website's importer accepts it."
                    : c.markdownFormat.source === "manual"
                      ? "You chose this. The .md download uses this layout."
                      : "Standard is the default. The 1ai.tools layout is offered only for the 1ai.tools website."
                }
              >
                <Select name="markdownFormat" defaultValue={c.markdownFormat.id}>
                  {formatOptions(site.siteUrl, c.markdownFormat.id).map((f) => (
                    <option key={f} value={f}>
                      {MARKDOWN_FORMAT_LABEL[f]}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
            <MarketFields key={JSON.stringify(c.market)} initial={c.market} suggest={suggest} />
          </div>
        </ActionForm>
        <div className="mt-4 border-t border-gray-100 pt-4">
          <ActionForm action={detectPlatformAction.bind(null, site.id)} submitLabel="Detect platform">
            <p className="text-sm text-gray-600">Reads your website again and picks the platform and the article file format it finds. This replaces a platform you chose by hand. A file format you chose is kept.</p>
          </ActionForm>
        </div>
      </Card>

      <Card title="Delete site">
        <div className="flex items-center justify-between gap-4">
          <p className="text-sm text-gray-600">Deletes this site with all tickets, drafts, reports and keys. You cannot undo this.</p>
          <ActionButton variant="danger" run={deleteSiteAction.bind(null, site.id)} redirectTo="/sites" confirm={`Delete ${site.name} and all its data?`}>
            <span className="inline-flex items-center gap-2">
              <Trash2 className="size-3.5" aria-hidden />
              Delete site
            </span>
          </ActionButton>
        </div>
      </Card>
    </div>
  );
}

/** The 1ai.tools layout is only for the 1ai.tools website (or a site already saved with it). Other sites see Standard only. */
function formatOptions(siteUrl: string, current: MarkdownFormatId): MarkdownFormatId[] {
  return MARKDOWN_FORMATS.filter((f) => f === "standard" || f === current || detectMarkdownFormat(siteUrl) === f);
}
