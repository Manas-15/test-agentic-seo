import { ActionForm } from "@/components/forms";
import { Card, Field, Input } from "@/components/ui";
import { Check, loadSettings } from "../shared";

export const metadata = { title: "Settings: QA rules" };

export default async function QaSettings({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { c, save } = await loadSettings(siteId);

  return (
    <Card title="QA rules">
      <ActionForm action={save("qa")}>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Max reading grade" help="Flesch-Kincaid. 7 = 7th grade.">
            <Input name="maxReadingGrade" type="number" step="0.5" min={3} max={16} defaultValue={c.qa.maxReadingGrade} />
          </Field>
          <Field label="Min QA score (of 40)">
            <Input name="minScore" type="number" min={0} max={40} defaultValue={c.qa.minScore} />
          </Field>
          <Field label="Max rewrites before a human looks">
            <Input name="maxRewrites" type="number" min={0} max={10} defaultValue={c.qa.maxRewrites} />
          </Field>
          <Field label="Min words">
            <Input name="minWords" type="number" min={0} defaultValue={c.qa.minWords} />
          </Field>
          <Field label="Min images">
            <Input name="minImages" type="number" min={0} defaultValue={c.qa.minImages} />
          </Field>
        </div>
        <Check name="banEmDash" label="Fail drafts with em dashes" checked={c.qa.banEmDash} />
      </ActionForm>
    </Card>
  );
}
