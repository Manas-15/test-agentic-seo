import { ActionForm } from "@/components/forms";
import { Card, Field, Input, Select } from "@/components/ui";
import { LocalHour } from "@/components/local-time";
import { WEEKDAYS } from "@/lib/site-config";
import { Check, loadSettings } from "../shared";

export const metadata = { title: "Settings: Schedule" };

export default async function ScheduleSettings({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { c, save } = await loadSettings(siteId);

  return (
    <Card title="Weekly schedule">
      <ActionForm action={save("schedule")}>
        <Check name="enabled" label="Run the agents on a schedule" checked={c.schedule.enabled} />
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Keyword research day">
            <Select name="researchDay" defaultValue={String(c.schedule.researchDay)}>
              {WEEKDAYS.map((d, i) => (
                <option key={d} value={i}>
                  {d}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Audit day">
            <Select name="auditDay" defaultValue={String(c.schedule.auditDay)}>
              {WEEKDAYS.map((d, i) => (
                <option key={d} value={i}>
                  {d}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Time (UTC)" help={<LocalHour hour={c.schedule.hourUtc} minute={c.schedule.minuteUtc} />}>
            <Input
              name="utcTime"
              type="time"
              required
              defaultValue={`${String(c.schedule.hourUtc).padStart(2, "0")}:${String(c.schedule.minuteUtc).padStart(2, "0")}`}
            />
          </Field>
          <Field label="New tickets per research run">
            <Input name="ticketsPerResearch" type="number" min={1} max={20} defaultValue={c.schedule.ticketsPerResearch} />
          </Field>
          <Field label="Max tickets per audit">
            <Input name="auditTicketsMax" type="number" min={0} max={20} defaultValue={c.schedule.auditTicketsMax} />
          </Field>
          <Field label="Articles the writer picks up per week">
            <Input name="articlesPerWeek" type="number" min={0} max={50} defaultValue={c.schedule.articlesPerWeek} />
          </Field>
        </div>
        <Check name="writerAutoPickup" label="Writer picks up the next to-do ticket by itself (at most one a day)" checked={c.schedule.writerAutoPickup} />
      </ActionForm>
    </Card>
  );
}
