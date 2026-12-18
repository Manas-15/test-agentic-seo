import type { Metadata } from "next";
import { adminListModelsAction, adminSaveAiAction, adminTestAiAction } from "@/app/actions";
import { requireAdmin } from "@/lib/auth";
import { loadPlatformAi } from "@/lib/platform-ai";
import { getDb } from "@/db";
import { ActionForm, LlmFields, SecretInput, TestButton } from "@/components/forms";
import { AppShell } from "@/components/app-shell";
import { adminNav } from "@/components/app-nav";
import { UserFooter } from "@/components/user-footer";
import { Card, Field, Input } from "@/components/ui";
import { DEFAULT_MODELS, DEFAULT_TASK_MODELS, LLM_TASKS, defaultSiteConfig } from "@/lib/site-config";

export const metadata: Metadata = { title: "Admin: AI settings" };

function mask(v?: string) {
  return v ? `••••${v.slice(-4)}` : undefined;
}

export default async function AdminAiPage() {
  const user = await requireAdmin();
  const db = await getDb();
  const saved = await loadPlatformAi(db);
  const base = defaultSiteConfig().llm;
  const llm = saved?.llm ?? { ...base, taskModels: { ...DEFAULT_TASK_MODELS } };
  const keys = saved?.keys ?? {};
  const models = saved?.models ?? { chatgpt: defaultSiteConfig().aiVisibility.chatgptModel, gemini: defaultSiteConfig().aiVisibility.geminiModel };

  return (
    <AppShell groups={adminNav()} title="Admin: AI settings" footer={<UserFooter name={user.name} email={user.email} admin />}>
      <div className="mx-auto w-full max-w-9xl">
        <div className="mb-6">
          <h1 className="text-xl font-semibold tracking-tight">AI settings (admin)</h1>
          <p className="mt-1 text-sm text-gray-600">
            Set the AI model and keys once for the whole platform. Every site uses them. Tenants do not enter AI keys.
          </p>
        </div>

        <Card title="AI model" actions={<TestButton run={adminTestAiAction} formId="form-admin-ai" />}>
          <ActionForm action={adminSaveAiAction} id="form-admin-ai">
            <LlmFields
              key={JSON.stringify(llm)}
              initial={llm}
              savedKey={mask(keys.llmApiKey)}
              defaults={DEFAULT_MODELS}
              tasks={LLM_TASKS}
              loadModels={adminListModelsAction}
            />
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              <Field label="OpenAI API key" help={llm.provider === "openai" ? "Empty = use the main AI key." : "Used for ChatGPT prompt checks. Separate from the main AI key."}>
                <SecretInput name="openaiKey" saved={mask(keys.openaiKey)} placeholder="sk-..." />
              </Field>
              <Field label="Gemini API key" help={llm.provider === "gemini" ? "Empty = use the main AI key." : "Used for Gemini prompt checks. Free key at aistudio.google.com."}>
                <SecretInput name="geminiKey" saved={mask(keys.geminiKey)} />
              </Field>
            </div>
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              <Field label="ChatGPT model" help="Used for ChatGPT prompt checks. A small model keeps the cost low; each check also pays for a web search.">
                <Input name="aiChatgptModel" defaultValue={models.chatgpt} />
              </Field>
              <Field label="Gemini model" help="Used for Gemini prompt checks.">
                <Input name="aiGeminiModel" defaultValue={models.gemini} />
              </Field>
            </div>
            <p className="mt-4 text-xs text-gray-500">
              Keys are encrypted. A blank key field keeps the saved key. Admins are set with the ADMIN_EMAILS environment variable.
            </p>
          </ActionForm>
        </Card>
      </div>
    </AppShell>
  );
}
