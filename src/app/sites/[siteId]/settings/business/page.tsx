import { ActionForm, BusinessFields, TestButton } from "@/components/forms";
import { Card } from "@/components/ui";
import { BUSINESS_FIELDS, loadSettings } from "../shared";

export const metadata = { title: "Settings: Business" };

export default async function BusinessSettings({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { c, save, suggest, checkFacts } = await loadSettings(siteId);

  return (
    <Card title="Business profile">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-300 bg-amber-50 p-3 dark:border-amber-500/40 dark:bg-amber-500/10">
        <p className="min-w-0 flex-1 text-sm text-amber-900 dark:text-amber-100">
          <strong className="font-semibold">Keep your facts up to date.</strong> Outdated facts give wrong articles. Compare the approved facts with your live pricing and documentation pages.
        </p>
        <TestButton run={checkFacts} label="Check facts against my website" />
      </div>
      <p className="mb-4 text-sm text-gray-600">The more the agents know about your business and customers, the better they work. QA fails any claim that is not in the product facts.</p>
      <ActionForm action={save("business")}>
        <BusinessFields key={JSON.stringify(c.business)} fields={BUSINESS_FIELDS} initial={c.business} suggest={suggest} />
      </ActionForm>
    </Card>
  );
}
