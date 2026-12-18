import { ActionForm, ScreenshotFields, SecretInput, SerpFields, TestButton } from "@/components/forms";
import { Card, Field, Input } from "@/components/ui";
import { testScreenshotAction } from "@/app/actions";
import { SCREENSHOT_PROVIDERS, SERP_PROVIDERS } from "@/lib/site-config";
import { loadSettings, mask } from "../shared";

export const metadata = { title: "Settings: Data services" };

export default async function ServicesSettings({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { site, c, s, save, test } = await loadSettings(siteId);

  return (
    <div className="space-y-6">
      <Card title="Search results for briefs (SERP)">
        <ActionForm action={save("serp")}>
          <p className="text-xs text-gray-600">Optional. The brief agent reads the top 10 results (and &quot;People also ask&quot;) for each keyword. This needs your own account with one of these services. Without it, briefs are written from your site and the AI only.</p>
          <SerpFields
            key={c.serp.provider}
            providers={SERP_PROVIDERS}
            initial={c.serp.provider}
            saved={{ serpapiKey: mask(s.serpapiKey), serperKey: mask(s.serperKey), braveKey: mask(s.braveKey) }}
          />
          <TestButton run={test("serp")} label="Test search results" />
        </ActionForm>
      </Card>
      <Card title="DataForSEO (paid, optional)">
        <ActionForm action={save("dataforseo")}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="API login" help="Usually your DataForSEO email. Clear it to remove.">
              <Input name="dataforseoLogin" defaultValue={s.dataforseoLogin ?? ""} autoComplete="off" />
            </Field>
            <Field label="API password">
              <SecretInput name="dataforseoPassword" saved={mask(s.dataforseoPassword)} />
            </Field>
          </div>
          <TestButton run={test("dataforseo")} />
        </ActionForm>
      </Card>
      <Card title="Screenshots (article images)">
        <ActionForm action={save("screenshots")}>
          <ScreenshotFields
            key={c.screenshots.provider}
            providers={SCREENSHOT_PROVIDERS}
            initial={c.screenshots.provider}
            savedScreenshotOne={mask(s.screenshotoneAccessKey)}
            savedMicrolink={mask(s.microlinkApiKey)}
            test={testScreenshotAction.bind(null, site.id)}
          />
        </ActionForm>
      </Card>
    </div>
  );
}
