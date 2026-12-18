"use client";

import { GoogleLogo } from "@/components/google-connect";
import { createContext, useActionState, useContext, useEffect, useRef, useState, useTransition, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { useRouter } from "next/navigation";
import type { FormState } from "@/app/actions";
import { Button, buttonClass, Card, cx, Field, Input, Select, Textarea } from "./ui";
import type { CmsType, LlmProvider, LlmTask, ScreenshotProvider, SerpProvider } from "@/lib/site-config";
import { checkServiceAccountKey, type KeyCheck } from "@/lib/integrations/gsc-key";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useSiteBusy } from "@/components/site-jobs";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";

/** Spinning icon shown while an action runs, so the wait is visible. */
function Spinner() {
  return <Loader2 className="mr-1.5 size-3.5 animate-spin" aria-hidden />;
}

/** The submit button the user clicked in the enclosing ActionForm (null when none). */
const ActiveSubmitKey = createContext<string | null>(null);

export function SubmitButton({
  children,
  variant = "primary" as const,
  size = "md" as const,
  pending: pendingProp,
  submitKey,
}: {
  children: ReactNode;
  variant?: "primary" | "secondary" | "danger";
  size?: "sm" | "md";
  pending?: boolean;
  /**
   * Set when several Save buttons share one form. Only the clicked one shows "Working...",
   * the others stay as they are while the form submits.
   */
  submitKey?: string;
}) {
  const status = useFormStatus();
  const active = useContext(ActiveSubmitKey);
  const pending = pendingProp ?? (status.pending && (!submitKey || active === submitKey));
  return (
    <Button type="submit" data-submit-key={submitKey} disabled={pending} variant={variant} size={size}>
      {pending ? (
        <>
          <Spinner />
          Working...
        </>
      ) : (
        children
      )}
    </Button>
  );
}

/** Shows a form's result as a toast. Messages never render inline, so they cannot break a dialog or table layout. */
export function Message({ state }: { state: FormState }) {
  useEffect(() => {
    if (!state?.message) return;
    if (state.ok) toast.success(state.message);
    else toast.error(state.message);
  }, [state]);
  return null;
}

/**
 * A form bound to a server action that returns FormState. Shows the result message next to the submit button.
 *
 * It submits through onSubmit, not the `action` prop: React clears forms after an `action` runs, which made
 * saved values look lost. After a successful save the form remounts, so every field shows the saved
 * value from the server (and secret fields show their masked "saved" hint).
 */
export function ActionForm({
  action,
  children,
  submitLabel = "Save",
  className,
  id,
  onCancel,
  hideSubmit,
  onSuccess,
}: {
  action: (state: FormState, fd: FormData) => Promise<FormState>;
  children: ReactNode;
  submitLabel?: string;
  className?: string;
  id?: string;
  /** When set, a Cancel button sits next to the submit button, on the right (for forms in a window). */
  onCancel?: () => void;
  /** Hides the form's own Save button, for forms whose sections each have their own. */
  hideSubmit?: boolean;
  /** Runs after a successful save, for example to close the dialog the form sits in. Errors do not call it. */
  onSuccess?: () => void;
}) {
  const [key, setKey] = useState(0);
  const [state, formAction, pending] = useActionState(async (prev: FormState, fd: FormData) => {
    const result = await action(prev, fd);
    if (result?.ok) {
      setKey((k) => k + 1);
      onSuccess?.();
    }
    return result;
  }, null);
  const [, startTransition] = useTransition();
  const [activeKey, setActiveKey] = useState<string | null>(null);
  return (
    <form
      key={key}
      id={id}
      onSubmit={(e) => {
        e.preventDefault();
        const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLElement | null;
        setActiveKey(submitter?.dataset.submitKey ?? null);
        const fd = new FormData(e.currentTarget);
        startTransition(() => formAction(fd));
      }}
      className={cx("space-y-4", className)}
    >
      <ActiveSubmitKey.Provider value={activeKey}>{children}</ActiveSubmitKey.Provider>
      <div className={cx("flex items-center gap-3", onCancel && "flex-row-reverse justify-between")}>
        <div className="flex items-center gap-2">
          {onCancel && (
            <Button type="button" variant="secondary" onClick={onCancel}>
              Cancel
            </Button>
          )}
          {!hideSubmit && <SubmitButton pending={pending}>{submitLabel}</SubmitButton>}
        </div>
        <Message state={state} />
      </div>
    </form>
  );
}

/**
 * "Test connection". Sends the current (maybe unsaved) values of its form: the form it sits in,
 * or the form with id `formId` when the button is outside it.
 */
export function TestButton({ run, label = "Test connection", formId }: { run: (fd?: FormData) => Promise<FormState>; label?: string; formId?: string }) {
  const [pending, start] = useTransition();
  const [state, setState] = useState<FormState>(null);
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button
        type="button"
        variant="secondary"
        size="sm"
        disabled={pending}
        onClick={(e) => {
          const form = (formId ? document.getElementById(formId) : e.currentTarget.closest("form")) as HTMLFormElement | null;
          const fd = form ? new FormData(form) : undefined;
          start(async () => setState(await run(fd)));
        }}
      >
        {pending ? (
          <>
            <Spinner />
            Testing...
          </>
        ) : (
          label
        )}
      </Button>
      <Message state={state} />
    </div>
  );
}

/** Button that runs a server action with no arguments, then refreshes. */
export function ActionButton({
  run,
  children,
  variant = "secondary",
  size = "sm",
  confirm,
  redirectTo,
  allowWhileBusy = false,
}: {
  run: () => Promise<void>;
  /** Stop buttons stay usable while a job runs. */
  allowWhileBusy?: boolean;
  /** Go here after the action succeeds (for example after deleting the page's own item). */
  redirectTo?: string;
  children: ReactNode;
  variant?: "primary" | "secondary" | "danger" | "ghost";
  size?: "sm" | "md";
  confirm?: string;
}) {
  const [pending, start] = useTransition();
  const [asking, setAsking] = useState(false);
  const router = useRouter();
  // While a background job of this site runs, buttons that start work wait for it (see RunningJobsBanner).
  const busy = useSiteBusy();
  // The confirmation is an in-app dialog. The browser's own confirm() box is blocked in some browsers, which made buttons look dead.
  const go = () => {
    setAsking(false);
    start(async () => {
      try {
        await run();
        if (redirectTo) router.push(redirectTo);
        else router.refresh();
      } catch (e) {
        // Errors show as a toast, so they do not break the table row layout.
        toast.error((e as Error).message || "Something went wrong. Try again.");
      }
    });
  };
  return (
    <>
      <Button
        type="button"
        variant={variant}
        size={size}
        disabled={pending || (busy && !allowWhileBusy)}
        title={busy && !pending && !allowWhileBusy ? "Waits until the running job finishes" : undefined}
        onClick={() => (confirm ? setAsking(true) : go())}
      >
        {pending ? (
          <>
            <Spinner />
            Working...
          </>
        ) : (
          children
        )}
      </Button>
      {confirm && (
        <Dialog open={asking} onOpenChange={setAsking}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Are you sure?</DialogTitle>
              <DialogDescription>{confirm}</DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => setAsking(false)}>
                Cancel
              </Button>
              <Button type="button" variant={variant === "danger" ? "danger" : "primary"} onClick={go}>
                Confirm
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </>
  );
}

/** A key or password field. A saved value shows as a masked hint (last 4 characters) with a Remove option. */
export function SecretInput({ name, saved, placeholder }: { name: string; saved?: string; placeholder?: string }) {
  return (
    <div className="space-y-1">
      {saved && (
        <div className="flex items-center justify-between gap-2 rounded-md bg-green-50 px-3 py-1.5 text-xs text-green-800">
          <span>
            Saved: <span className="font-mono">{saved}</span>
          </span>
          <label className="flex items-center gap-1 text-gray-600">
            <input type="checkbox" name={`${name}__clear`} /> Remove
          </label>
        </div>
      )}
      <Input name={name} type="password" autoComplete="off" placeholder={saved ? "Type a new value to replace it" : placeholder} />
    </div>
  );
}

/** Google service account key: upload the .json file, or paste it. Checked in the browser before saving. */
export function GscKeyInput({ savedEmail, saved }: { savedEmail: string; saved: boolean }) {
  const [result, setResult] = useState<KeyCheck | null>(null);
  const [fileName, setFileName] = useState("");
  return (
    <div className="space-y-2">
      {saved && (
        <p className="rounded-md bg-green-50 px-3 py-2 text-xs text-green-800">
          Saved key{savedEmail ? <> for <strong>{savedEmail}</strong></> : ""}. Upload a new file only to replace it.
        </p>
      )}
      <label className="flex cursor-pointer items-center gap-3 rounded-md border border-dashed border-gray-300 bg-gray-50 px-3 py-3 text-sm hover:bg-gray-100">
        <span className={buttonClass("secondary", "sm")}>Upload .json key file</span>
        <span className="truncate text-gray-600">{fileName || "No file chosen"}</span>
        <input
          type="file"
          name="gscKeyFile"
          accept=".json,application/json"
          className="sr-only"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            setFileName(f?.name ?? "");
            setResult(f ? checkServiceAccountKey(await f.text()) : null);
          }}
        />
      </label>
      {result &&
        (result.ok ? (
          <p className="text-xs text-green-700">
            Valid key for <strong>{result.email}</strong>. Click Save. Then add this email as a user on your Search Console property.
          </p>
        ) : (
          <p className="text-xs text-red-700">{result.error}</p>
        ))}
      {saved && (
        <label className="flex items-center gap-1.5 text-xs text-gray-500">
          <input type="checkbox" name="gscServiceAccountJson__clear" /> Remove the saved key
        </label>
      )}
    </div>
  );
}

/** Marketing site type picker with the fields for the selected type. */

type Cta = { id: number; label: string; url: string };
let ctaSeq = 0;
const toRows = (ctas: { label: string; url: string }[]): Cta[] => ctas.map((c) => ({ ...c, id: ++ctaSeq }));

/**
 * Conversion fields: CTA rows and conversion page URLs, with "Suggest from my website".
 * Suggestions are added for review; nothing is saved until the user clicks Save.
 */
export function ConversionFields({
  initialCtas,
  initialUrls,
  suggest,
}: {
  initialCtas: { label: string; url: string }[];
  initialUrls: string[];
  suggest: () => Promise<SuggestResult>;
}) {
  const [rows, setRows] = useState<Cta[]>(() => toRows(initialCtas.length ? initialCtas : [{ label: "", url: "" }]));
  const [urls, setUrls] = useState(initialUrls.join("\n"));
  const [pending, start] = useTransition();
  const [note, setNote] = useState<FormState>(null);
  const update = (id: number, patch: Partial<Cta>) => setRows((r) => r.map((x) => (x.id === id ? { ...x, ...patch } : x)));

  return (
    <div className="space-y-4">
      <AiBar
        pending={pending}
        label="Suggest CTAs from my website"
        note={note}
        onClick={() =>
          start(async () => {
            const res = await suggest();
            if (!res.ok || !res.suggestion) return setNote({ message: res.message });
            const s = res.suggestion;
            const have = new Set(rows.map((r) => r.url.trim().replace(/\/+$/, "")));
            const add = s.ctas.filter((c) => c.url && !have.has(c.url.replace(/\/+$/, "")));
            setRows((r) => [...r.filter((x) => x.label || x.url), ...toRows(add)]);
            const urlSet = new Set(urls.split(/\s+/).filter(Boolean));
            s.conversionUrls.forEach((u) => urlSet.add(u));
            setUrls([...urlSet].join("\n"));
            setNote({ ok: true, message: `Added ${add.length} CTA(s) and the conversion pages found. Check them, then click Save.` });
          })
        }
      />
      <Field label="Calls to action" help="Every article must link to at least one. QA checks this.">
        <div className="space-y-2">
          {rows.map((r) => (
            <div key={r.id} className="flex gap-2">
              <Input name="ctaLabel" value={r.label} onChange={(e) => update(r.id, { label: e.target.value })} placeholder="Start free trial" className="w-1/3" />
              <Input name="ctaUrl" value={r.url} onChange={(e) => update(r.id, { url: e.target.value })} placeholder="https://example.com/signup" />
              <Button type="button" variant="ghost" size="sm" onClick={() => setRows(rows.filter((x) => x.id !== r.id))}>
                Remove
              </Button>
            </div>
          ))}
          <Button type="button" variant="secondary" size="sm" onClick={() => setRows([...rows, ...toRows([{ label: "", url: "" }])])}>
            Add CTA
          </Button>
        </div>
      </Field>
      <Field label="Other conversion pages" help="Pricing, demo, signup. One URL per line.">
        <Textarea name="conversionUrls" rows={3} value={urls} onChange={(e) => setUrls(e.target.value)} />
      </Field>
    </div>
  );
}

export type ProfileSuggestion = {
  business: Record<string, string>;
  ctas: { label: string; url: string }[];
  conversionUrls: string[];
  market: { locationName: string; languageCode: string };
  pagesRead: string[];
};
export type SuggestResult = { ok: boolean; message?: string; suggestion?: ProfileSuggestion };

function AiBar({ pending, label, note, onClick }: { pending: boolean; label: string; note: FormState; onClick: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-3 rounded-md border border-brand-100 bg-brand-50/60 px-3 py-2">
      <Button type="button" variant="secondary" size="sm" disabled={pending} onClick={onClick}>
        {pending ? (
          <>
            <Spinner />
            Reading your website...
          </>
        ) : (
          `✨ ${label}`
        )}
      </Button>
      {note?.message ? <Message state={note} /> : <span className="text-xs text-gray-600">AI reads your website and suggests. You check before you save.</span>}
    </div>
  );
}

type ModelOption = { id: string; name: string };
type LlmValues = { provider: LlmProvider; model: string; baseUrl: string; taskModels: Partial<Record<LlmTask, string>> };

/** One model picker: a list when models are loaded, a text field otherwise (any model name works). */
function ModelPicker({ name, value, onChange, models, allowEmpty }: { name: string; value: string; onChange: (v: string) => void; models: ModelOption[]; allowEmpty?: boolean }) {
  if (!models.length) {
    return <Input name={name} value={value} onChange={(e) => onChange(e.target.value)} placeholder={allowEmpty ? "Same as main model" : "Model name"} />;
  }
  const known = models.some((m) => m.id === value);
  return (
    <Select name={name} value={value} onChange={(e) => onChange(e.target.value)}>
      {allowEmpty && <option value="">Same as main model</option>}
      {value && !known && <option value={value}>{value} (not in the list)</option>}
      {models.map((m) => (
        <option key={m.id} value={m.id}>
          {m.name === m.id ? m.id : `${m.name} (${m.id})`}
        </option>
      ))}
    </Select>
  );
}

/**
 * AI model settings: provider, key, main model and an optional model per agent job.
 * "Load models" reads the live model list from the provider with the key, so any model can be chosen.
 */
export function LlmFields({
  initial,
  savedKey,
  defaults,
  tasks,
  loadModels,
}: {
  initial: LlmValues;
  savedKey?: string;
  defaults: Record<LlmProvider, string>;
  tasks: { id: LlmTask; label: string; help: string }[];
  loadModels: (input: { provider: LlmProvider; apiKey?: string; baseUrl?: string }) => Promise<{ ok: boolean; message?: string; models?: ModelOption[] }>;
}) {
  const [v, setV] = useState<LlmValues>(initial);
  const [models, setModels] = useState<ModelOption[]>([]);
  const [note, setNote] = useState<FormState>(null);
  const [pending, start] = useTransition();
  const keyRef = useRef<HTMLDivElement>(null);
  const providerChanged = v.provider !== initial.provider;

  const load = (provider = v.provider, baseUrl = v.baseUrl) =>
    start(async () => {
      const apiKey = keyRef.current?.querySelector<HTMLInputElement>('input[name="llmApiKey"]')?.value;
      const res = await loadModels({ provider, apiKey, baseUrl });
      const list = res.models ?? [];
      setModels(list);
      // A display name ("Haiku 5.5") is not a model ID: map it to the real ID ("claude-haiku-5-5").
      const fixed: string[] = [];
      const toId = (value: string) => {
        if (!value || list.some((m) => m.id === value)) return value;
        const norm = (s: string) => s.toLowerCase().replace(/^claude\s+/, "").trim();
        const hit = list.find((m) => norm(m.name) === norm(value));
        if (hit) fixed.push(`"${value}" → ${hit.id}`);
        return hit ? hit.id : value;
      };
      if (list.length) {
        setV({
          ...v,
          model: toId(v.model),
          taskModels: Object.fromEntries(Object.entries(v.taskModels).map(([k, m]) => [k, toId(m ?? "")])) as LlmValues["taskModels"],
        });
      }
      setNote(
        fixed.length
          ? { ok: false, message: `Fixed model names to real model IDs: ${fixed.join(", ")}. Click Save to keep this.` }
          : { ok: res.ok, message: res.message },
      );
    });

  // Load the list once when a key is already saved.
  const loaded = useRef(false);
  useEffect(() => {
    if (savedKey && !loaded.current) {
      loaded.current = true;
      load(initial.provider, initial.baseUrl);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Provider">
          <Select
            name="provider"
            value={v.provider}
            onChange={(e) => {
              const provider = e.target.value as LlmProvider;
              setV({ ...v, provider, model: provider === initial.provider ? initial.model : defaults[provider], taskModels: provider === initial.provider ? initial.taskModels : {} });
              setModels([]);
              setNote(null);
            }}
          >
            <option value="anthropic">Anthropic (Claude)</option>
            <option value="openai">OpenAI</option>
            <option value="gemini">Google Gemini</option>
            <option value="openai_compatible">OpenAI-compatible (OpenRouter, Groq, Azure, local)</option>
          </Select>
        </Field>
        <div ref={keyRef}>
          <Field label="API key">
            <SecretInput name="llmApiKey" saved={providerChanged ? undefined : savedKey} placeholder={providerChanged ? "Enter the key for the new provider" : "sk-..."} />
          </Field>
        </div>
        {v.provider === "openai_compatible" && (
          <Field label="Base URL">
            <Input name="baseUrl" value={v.baseUrl} onChange={(e) => setV({ ...v, baseUrl: e.target.value })} placeholder="https://openrouter.ai/api/v1" />
          </Field>
        )}
        {v.provider !== "openai_compatible" && <input type="hidden" name="baseUrl" value={v.baseUrl} />}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="secondary" size="sm" disabled={pending} onClick={() => load()}>
          {pending ? (
            <>
              <Spinner />
              Loading models...
            </>
          ) : models.length ? (
            "Reload models"
          ) : (
            "Load models from the provider"
          )}
        </Button>
        {note?.message ? <Message state={note} /> : <span className="text-xs text-gray-500">Shows every model your key can use. You can also type a model name.</span>}
      </div>

      <Field label="Main model" help="Used for every job that has no model of its own.">
        <ModelPicker name="model" value={v.model} onChange={(model) => setV({ ...v, model })} models={models} />
      </Field>

      <details className="rounded-md border border-gray-200 p-3" open={Object.values(v.taskModels).some(Boolean)}>
        <summary className="cursor-pointer text-sm font-medium">Use a different model per job (spend fewer tokens)</summary>
        <p className="mt-2 text-xs text-gray-500">Pick a smaller, cheaper model for jobs that do not need your best model. Empty = main model.</p>
        <div className="mt-3 grid gap-4 sm:grid-cols-2">
          {tasks.map((t) => (
            <Field key={t.id} label={t.label} help={t.help}>
              <ModelPicker
                name={`taskModel_${t.id}`}
                value={v.taskModels[t.id] ?? ""}
                onChange={(m) => setV({ ...v, taskModels: { ...v.taskModels, [t.id]: m } })}
                models={models}
                allowEmpty
              />
            </Field>
          ))}
        </div>
      </details>
    </div>
  );
}

/** Screenshot service choice, its keys, and a test that shows the screenshot. */
export function ScreenshotFields({
  providers,
  initial,
  savedScreenshotOne,
  savedMicrolink,
  test,
}: {
  providers: { id: ScreenshotProvider; label: string; description: string }[];
  initial: ScreenshotProvider;
  savedScreenshotOne?: string;
  savedMicrolink?: string;
  test: (fd?: FormData) => Promise<FormState & { image?: string }>;
}) {
  const [provider, setProvider] = useState(initial);
  const [pending, start] = useTransition();
  const [result, setResult] = useState<(FormState & { image?: string }) | null>(null);
  const current = providers.find((p) => p.id === provider);
  return (
    <div className="space-y-4">
      <div className="grid gap-2 sm:grid-cols-2">
        {providers.map((p) => (
          <label
            key={p.id}
            className={cx(
              "cursor-pointer rounded-md border px-3 py-2 text-sm",
              provider === p.id ? "border-brand-500 bg-brand-50" : "border-gray-300 bg-white hover:bg-gray-50",
            )}
          >
            <input type="radio" name="screenshotProvider" value={p.id} checked={provider === p.id} onChange={() => setProvider(p.id)} className="sr-only" />
            <span className="font-medium">{p.label}</span>
            <span className="mt-0.5 block text-xs text-gray-600">{p.description}</span>
          </label>
        ))}
      </div>
      {provider === "screenshotone" && (
        <Field label="ScreenshotOne access key">
          <SecretInput name="screenshotoneAccessKey" saved={savedScreenshotOne} />
        </Field>
      )}
      {provider === "microlink" && (
        <Field label="Microlink API key (optional)" help="Leave empty to use the free plan (about 50 screenshots a day).">
          <SecretInput name="microlinkApiKey" saved={savedMicrolink} />
        </Field>
      )}
      {provider !== "none" && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-3">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={pending}
              onClick={(e) => {
                const form = e.currentTarget.closest("form");
                const fd = form ? new FormData(form) : undefined;
                start(async () => setResult(await test(fd)));
              }}
            >
              {pending ? (
                <>
                  <Spinner />
                  Taking a test screenshot...
                </>
              ) : (
                `Test ${current?.label ?? ""}`
              )}
            </Button>
            <Message state={result} />
          </div>
          {result?.image && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={result.image} alt="Test screenshot of your home page" className="max-h-72 rounded-md border border-gray-200" />
          )}
        </div>
      )}
    </div>
  );
}

/** Choice of search results (SERP) service, with the key fields it needs. */
export function SerpFields({
  providers,
  initial,
  saved,
}: {
  providers: { id: SerpProvider; label: string; description: string; keyName?: string; keyLabel?: string }[];
  initial: SerpProvider;
  /** Masked saved keys by key name. */
  saved: Record<string, string | undefined>;
}) {
  const [provider, setProvider] = useState(initial);
  // "Automatic" shows every key field; a service shows only its own.
  const keyFields = providers.filter((p) => p.keyName && (provider === "auto" || provider === p.id));
  return (
    <div className="space-y-4">
      <div className="grid gap-2 sm:grid-cols-3">
        {providers.map((p) => (
          <label
            key={p.id}
            className={cx("cursor-pointer rounded-md border px-3 py-2 text-sm", provider === p.id ? "border-brand-500 bg-brand-50" : "border-gray-300 bg-white hover:bg-gray-50")}
          >
            <input type="radio" name="serpProvider" value={p.id} checked={provider === p.id} onChange={() => setProvider(p.id)} className="sr-only" />
            <span className="font-medium">{p.label}</span>
            <span className="mt-0.5 block text-xs text-gray-600">{p.description}</span>
          </label>
        ))}
      </div>
      {keyFields.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-3">
          {keyFields.map((p) => (
            <Field key={p.id} label={p.keyLabel!}>
              <SecretInput name={p.keyName!} saved={saved[p.keyName!]} />
            </Field>
          ))}
        </div>
      )}
      {(provider === "dataforseo" || provider === "auto") && <p className="text-xs text-gray-500">DataForSEO uses the login in the DataForSEO section.</p>}
    </div>
  );
}

/** Analytics for conversions: Google Analytics 4 and PostHog cards, and which one the app reads conversions from. */
export function AnalyticsFields({
  ga4,
  posthog,
  savedPosthogKey,
  serviceAccountEmail,
  connection,
  ga4Test,
  posthogTest,
  githubSlot,
}: {
  ga4: { propertyId: string; conversionEvent: string };
  posthog: { host: string; projectId: string; conversionEvent: string };
  savedPosthogKey?: string;
  serviceAccountEmail: string;
  connection: ReactNode;
  ga4Test: ReactNode;
  posthogTest: ReactNode;
  /** A card placed between the GA4 and PostHog cards. Must not contain a form. */
  githubSlot?: ReactNode;
}) {
  return (
    <div className="space-y-6">
      <Card title={<span className="inline-flex items-center"><GoogleLogo />Google Analytics 4</span>}>
        <div className="space-y-4">
          <p className="text-xs text-gray-600">
            Connect with Google in one click, or use the service account key from Search Console. Conversions are read from this property.
          </p>
          {connection}
          <details className="rounded-md border border-gray-200 p-3">
            <summary className="cursor-pointer text-sm font-medium text-gray-900">Use GA4 property ID</summary>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <Field label="GA4 property ID" help="A number, in Admin > Property details. Example: 412345678.">
                <Input name="ga4PropertyId" defaultValue={ga4.propertyId} inputMode="numeric" />
              </Field>
              <Field label="Key event name (optional)" help="For example sign_up or generate_lead. Empty = all key events.">
                <Input name="ga4ConversionEvent" defaultValue={ga4.conversionEvent} />
              </Field>
            </div>
          </details>
          {ga4Test}
          <SubmitButton submitKey="ga4">Save</SubmitButton>
        </div>
      </Card>
      {githubSlot}
      <Card title="PostHog">
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="PostHog host">
              <Input name="posthogHost" defaultValue={posthog.host} placeholder="https://us.posthog.com" />
            </Field>
            <Field label="PostHog project ID">
              <Input name="posthogProjectId" defaultValue={posthog.projectId} />
            </Field>
            <Field label="Conversion event name" help="For example signup_completed or demo_booked.">
              <Input name="posthogConversionEvent" defaultValue={posthog.conversionEvent} />
            </Field>
            <Field label="PostHog personal API key" help="Needs query:read access to the project.">
              <SecretInput name="posthogApiKey" saved={savedPosthogKey} placeholder="phx_..." />
            </Field>
          </div>
          {posthogTest}
          <SubmitButton submitKey="posthog">Save</SubmitButton>
        </div>
      </Card>
    </div>
  );
}

/** Target location and language, with "Detect from my website". */
export function MarketFields({ initial, suggest }: { initial: { locationName: string; languageCode: string }; suggest: () => Promise<SuggestResult> }) {
  const [m, setM] = useState(initial);
  const [pending, start] = useTransition();
  const [note, setNote] = useState<FormState>(null);
  return (
    <>
      <div className="sm:col-span-2">
        <AiBar
          pending={pending}
          label="Detect location and language from my website"
          note={note}
          onClick={() =>
            start(async () => {
              const res = await suggest();
              if (!res.ok || !res.suggestion) return setNote({ message: res.message });
              const s = res.suggestion.market;
              setM({ locationName: s.locationName || m.locationName, languageCode: s.languageCode || m.languageCode });
              setNote({ ok: true, message: `Found: ${s.locationName || "?"}, ${s.languageCode || "?"}. Check it, then click Save.` });
            })
          }
        />
      </div>
      <Field label="Target location" help="DataForSEO location name, for example United States, India, United Kingdom.">
        <Input name="locationName" value={m.locationName} onChange={(e) => setM({ ...m, locationName: e.target.value })} />
      </Field>
      <Field label="Language code" help="For example en, de, hi.">
        <Input name="languageCode" value={m.languageCode} onChange={(e) => setM({ ...m, languageCode: e.target.value })} />
      </Field>
    </>
  );
}

/** `fixedHeight`: the box keeps `rows` lines and scrolls, instead of growing with long pasted text (for example a skill.md). */
export type BusinessFieldDef = { key: string; label: string; rows: number; help?: string; placeholder?: string; fixedHeight?: boolean };

/**
 * Business profile fields. "Generate from my website" asks the AI for a suggestion per field.
 * Each suggestion shows under its field with Use / Add to mine / Dismiss. Nothing is saved until Save.
 */
export function BusinessFields({
  fields,
  initial,
  suggest,
}: {
  fields: BusinessFieldDef[];
  initial: Record<string, string>;
  suggest: () => Promise<SuggestResult>;
}) {
  const [values, setValues] = useState(initial);
  const [ideas, setIdeas] = useState<Record<string, string>>({});
  const [pending, start] = useTransition();
  const [note, setNote] = useState<FormState>(null);
  const pendingIdeas = Object.keys(ideas).filter((k) => ideas[k]);

  const use = (k: string, mode: "replace" | "append") => {
    setValues((v) => ({ ...v, [k]: mode === "append" && v[k]?.trim() ? `${v[k].trim()}\n${ideas[k]}` : ideas[k] }));
    setIdeas((i) => ({ ...i, [k]: "" }));
  };

  return (
    <div className="space-y-4">
      <AiBar
        pending={pending}
        label="Generate from my website with AI"
        note={note}
        onClick={() =>
          start(async () => {
            const res = await suggest();
            if (!res.ok || !res.suggestion) return setNote({ message: res.message });
            const next: Record<string, string> = {};
            for (const f of fields) {
              const idea = res.suggestion.business[f.key]?.trim();
              if (idea && idea !== values[f.key]?.trim()) next[f.key] = idea;
            }
            setIdeas(next);
            setNote({
              ok: true,
              message: `Suggestions for ${Object.keys(next).length} fields, from ${res.suggestion.pagesRead.length} page(s) of your site. Check each one.`,
            });
          })
        }
      />
      {pendingIdeas.length > 1 && (
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={() => pendingIdeas.filter((k) => !values[k]?.trim()).forEach((k) => use(k, "replace"))}
          >
            Use suggestions for empty fields
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={() => setIdeas({})}>
            Dismiss all suggestions
          </Button>
        </div>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        {fields.map((f) => (
          <div key={f.key}>
            <Field label={f.label} help={f.help}>
              <Textarea
                name={f.key}
                rows={f.rows}
                value={values[f.key] ?? ""}
                placeholder={f.placeholder}
                className={f.fixedHeight ? "field-sizing-fixed resize-y overflow-y-auto font-mono text-xs" : undefined}
                onChange={(e) => setValues((v) => ({ ...v, [f.key]: e.target.value }))}
              />
            </Field>
            {ideas[f.key] && (
              <div className="mt-2 rounded-md border border-brand-200 bg-brand-50 p-2 text-xs">
                <div className="mb-1 font-semibold text-brand-800">✨ AI suggestion</div>
                <p className="max-h-40 overflow-auto whitespace-pre-wrap text-gray-800">{ideas[f.key]}</p>
                <div className="mt-2 flex gap-2">
                  <Button type="button" size="sm" onClick={() => use(f.key, "replace")}>
                    Use this
                  </Button>
                  {values[f.key]?.trim() && (
                    <Button type="button" size="sm" variant="secondary" onClick={() => use(f.key, "append")}>
                      Add to mine
                    </Button>
                  )}
                  <Button type="button" size="sm" variant="ghost" onClick={() => setIdeas((i) => ({ ...i, [f.key]: "" }))}>
                    Dismiss
                  </Button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/** Refreshes the page every few seconds while something is running. */
export function AutoRefresh({ active, ms = 3000 }: { active: boolean; ms?: number }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => router.refresh(), ms);
    return () => clearInterval(t);
  }, [active, ms, router]);
  return null;
}

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
    >
      {done ? "Copied" : label}
    </Button>
  );
}
