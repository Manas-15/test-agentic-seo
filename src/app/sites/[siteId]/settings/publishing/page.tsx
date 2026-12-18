import { ActionForm } from "@/components/forms";
import { Card } from "@/components/ui";
import { PLATFORM_LABEL, isPlatform } from "@/lib/platform";
import { loadSettings, mask } from "../shared";
import { PublishingFields } from "./publishing-fields";

export const metadata = { title: "Settings: Publishing" };

export default async function PublishingSettings({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { site, c, s, save, test } = await loadSettings(siteId);
  const platform = c.platform.id;
  const unsupported = platform && platform !== "wordpress" && platform !== "other";

  return (
    <div className="space-y-6">
      <Card title="Where do finished articles go?">
        <ActionForm action={save("publishing")}>
          {unsupported && isPlatform(platform) && (
            <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-900">
              {site.cmsType === "wordpress"
                ? `Your website runs ${PLATFORM_LABEL[platform]} and reads its articles from WordPress. We send articles to WordPress only. Rebuild your website afterwards so it picks up the new posts.`
                : `Your website runs ${PLATFORM_LABEL[platform]}. We cannot send articles to ${PLATFORM_LABEL[platform]} itself. If WordPress holds your articles (a headless setup), choose WordPress below and enter the address where you log in to WordPress. Otherwise publish by hand: download or copy each article from its page.`}
            </p>
          )}
          <PublishingFields
            initialTarget={site.cmsType === "wordpress" ? "wordpress" : "manual"}
            url={c.cms.url ?? ""}
            user={c.cms.user ?? ""}
            authMode={c.cms.authMode === "login" ? "login" : "app"}
            savedPassword={mask(s.cms?.appPassword)}
            detected={platform}
            test={test("wordpress")}
          />
        </ActionForm>
      </Card>
    </div>
  );
}
