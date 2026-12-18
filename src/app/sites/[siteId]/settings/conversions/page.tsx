import { ActionForm, ConversionFields } from "@/components/forms";
import { Card } from "@/components/ui";
import { loadSettings } from "../shared";

export const metadata = { title: "Settings: Calls to action" };

export default async function ConversionsSettings({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { c, save, suggest } = await loadSettings(siteId);

  return (
    <Card title="Calls to action and conversion pages">
      <ActionForm action={save("conversions")} id="form-conversions">
        <ConversionFields key={JSON.stringify([c.ctas, c.conversionUrls])} initialCtas={c.ctas} initialUrls={c.conversionUrls} suggest={suggest} />
      </ActionForm>
    </Card>
  );
}
