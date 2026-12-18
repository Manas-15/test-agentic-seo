import { SETTINGS_TABS } from "./shared";
import { SettingsTabs } from "./settings-tabs";

export default async function SettingsLayout({ children, params }: { children: React.ReactNode; params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="mt-1 text-sm text-muted-foreground">Each setting has its own page. All keys are encrypted at rest.</p>
      </div>
      <div className="grid gap-8 md:grid-cols-[13rem_minmax(0,1fr)]">
        <aside className="md:sticky md:top-6 md:self-start">
          <SettingsTabs siteId={siteId} tabs={[...SETTINGS_TABS]} />
        </aside>
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}
