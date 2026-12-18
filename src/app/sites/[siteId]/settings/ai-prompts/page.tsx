import { ActionForm, TestButton } from "@/components/forms";
import { Card, Field, Input, Select } from "@/components/ui";
import { Check, loadSettings } from "../shared";

export const metadata = { title: "Settings: AI prompts" };

export default async function AiPromptsSettings({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { c, save, test } = await loadSettings(siteId);

  return (
    <Card title="AI assistant prompts (ChatGPT and Gemini)">
      <ActionForm action={save("aiVisibility")}>
        <p className="text-xs text-gray-600">
          Every week, after keyword research, the agent lists the prompts people type into ChatGPT and Gemini to find products like yours, estimates the demand,
          maps each prompt to your pages, asks ChatGPT and Gemini (with web search on) whether they name or cite you, and makes tickets for the biggest gaps.
          If the AI is not available, it only lists and maps the prompts.
        </p>
        <Check name="aiEnabled" checked={c.aiVisibility.enabled} label="Run the AI prompts check every week" />
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Prompts to track">
            <Select name="aiPromptCount" defaultValue={String(c.aiVisibility.promptCount)}>
              {[5, 10, 20, 30, 50].map((n) => (
                <option key={n} value={n}>
                  {n}
                </option>
              ))}
            </Select>
          </Field>
          <Field
            label="Runs per prompt"
            help={`AI answers change on almost every run, so each prompt is asked several times and you see the % of runs that name you. Cost: prompts × runs × engines AI calls a week (now ${c.aiVisibility.promptCount * c.aiVisibility.runsPerPrompt} per engine).`}
          >
            <Input name="aiRuns" type="number" min={1} max={10} defaultValue={c.aiVisibility.runsPerPrompt} />
          </Field>
          <Field label="Max new tickets per run" help="New content or updates for prompts where you are not visible.">
            <Input name="aiMaxTickets" type="number" min={0} max={10} defaultValue={c.aiVisibility.maxTicketsPerRun} />
          </Field>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <fieldset className="space-y-3 rounded-md border border-gray-200 p-3">
            <Check name="aiChatgpt" checked={c.aiVisibility.engines.chatgpt} label="Check in ChatGPT (optional, costs more: OpenAI API with web search)" />
            <p className="text-xs text-gray-500">AgenticSEO provides the AI model and keys.</p>
            <TestButton run={test("chatgpt")} label="Test ChatGPT" />
          </fieldset>
          <fieldset className="space-y-3 rounded-md border border-gray-200 p-3">
            <Check name="aiGemini" checked={c.aiVisibility.engines.gemini} label="Check in Gemini (Gemini API with Google Search)" />
            <TestButton run={test("gemini")} label="Test Gemini" />
          </fieldset>
        </div>
      </ActionForm>
    </Card>
  );
}
