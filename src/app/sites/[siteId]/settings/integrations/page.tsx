import {
  ActionForm,
  AnalyticsFields,
  GscKeyInput,
  SecretInput,
  SubmitButton,
  TestButton,
} from "@/components/forms";
import { Card, Field, Input } from "@/components/ui";
import { GoogleConnectLink, GoogleLogo } from "@/components/google-connect";
import { GitHubConnectLink, GitHubLogo } from "@/components/github-connect";
import { githubInstallationRepos } from "@/lib/integrations/github-app";
import { googleAccountEmail } from "@/lib/integrations/google-credential";
import { Check, keyEmail, loadSettings, mask } from "../shared";

export const metadata = { title: "Settings: Integrations" };

const SHOW_KEYWORD_SOURCES = false;

const GOOGLE_NOTICES: Record<string, string> = {
  connected: "Google is connected. Run the test below to check it.",
  cancelled: "Google connection was cancelled.",
  mismatch: "Google connection did not match. Try again.",
  expired: "Google connection expired. Try again.",
  failed: "Google did not connect. Try again.",
  unavailable: "Google connection is not set up on this server yet.",
};

const GITHUB_NOTICES: Record<string, string> = {
  cancelled: "GitHub was not installed. Pick an account and repositories to connect.",
  mismatch: "GitHub connection did not match. Try again.",
  expired: "GitHub connection expired. Try again.",
  failed: "GitHub did not connect. Try again.",
  unavailable: "GitHub connection is not set up on this server yet.",
};

export default async function IntegrationsSettings({
  params,
  searchParams,
}: {
  params: Promise<{ siteId: string }>;
  searchParams: Promise<{ google?: string; github?: string }>;
}) {
  const { siteId } = await params;
  const { google, github } = await searchParams;
  const { c, s, host, save, test } = await loadSettings(siteId);
  const analyticsConnected = Boolean(s.googleOAuth?.refreshToken);
  const githubRepos = s.githubApp
    ? await githubInstallationRepos(s.githubApp.installationId).catch((e: Error) => {
        console.error("[github-app] repos", e.message);
        return null;
      })
    : null;

  return (
    <div className="space-y-6">
      <Card title={<span className="inline-flex items-center"><GoogleLogo />Google Search Console</span>}>
        <ActionForm action={save("gsc")}>
          <p className="text-xs text-gray-600">
            Connect with Google in one click, or use a Google Cloud service
            account key instead. You can keep both. When both are set, Connect
            with Google is used.
          </p>
          {google && GOOGLE_NOTICES[google] && (
            <p className="rounded-md bg-gray-50 px-3 py-2 text-xs text-gray-700">
              {GOOGLE_NOTICES[google]}
            </p>
          )}
          <div className="space-y-2 rounded-md border border-gray-200 p-3">
            {s.googleOAuth?.refreshToken ? (
              <>
                <p className="text-xs text-green-800">
                  Connected with Google as{" "}
                  <strong>{s.googleOAuth.email}</strong>.
                </p>
                <label className="flex items-center gap-1.5 text-xs text-gray-500">
                  <input type="checkbox" name="googleOAuth__disconnect" />{" "}
                  Disconnect Google
                </label>
              </>
            ) : (
              <p className="text-xs text-gray-600">
                Not connected with Google.
              </p>
            )}
            <GoogleConnectLink
              siteId={siteId}
              connected={Boolean(s.googleOAuth?.refreshToken)}
            />
          </div>
          {/* The property is kept, but not shown: the save still sends it. */}
          <input type="hidden" name="gscProperty" value={c.gsc.property || `sc-domain:${host}`} />
          {/* Advanced: most people connect with Google, so this stays closed. */}
          {/* Not a Field: Field is a <label>, and clicks inside it would open the file picker. */}
          <details className="rounded-md border border-gray-200 p-3">
            <summary className="cursor-pointer text-sm font-medium text-gray-900">
              Use a service account key instead (advanced)
            </summary>
            <div className="mt-3 block">
            <details className="rounded-md border border-gray-200 bg-gray-50 p-3 text-xs text-gray-700">
              <summary className="cursor-pointer font-medium text-gray-900">
                How to get the service account JSON key
              </summary>
              <ol className="mt-3 list-decimal space-y-2 pl-5">
                <li>
                  Open the{" "}
                  <a
                    className="underline"
                    href="https://console.cloud.google.com/projectcreate"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Google Cloud Console
                  </a>{" "}
                  and create a project (or pick an existing one).
                </li>
                <li>
                  Go to <b>APIs &amp; Services &rarr; Library</b>, search for{" "}
                  <b>Google Search Console API</b> and click <b>Enable</b>. For
                  Google Analytics conversions, also enable{" "}
                  <b>Google Analytics Data API</b>.
                </li>
                <li>
                  Go to{" "}
                  <b>
                    IAM &amp; Admin &rarr; Service Accounts &rarr; Create
                    service account
                  </b>
                  . Give it any name (for example <i>agenticseo</i>) and click{" "}
                  <b>Done</b>. You do not need to grant it any roles.
                </li>
                <li>
                  Open the new service account, go to the <b>Keys</b> tab, click{" "}
                  <b>Add key &rarr; Create new key</b>, choose <b>JSON</b> and
                  click <b>Create</b>. A <code>.json</code> file downloads. Keep
                  it private.
                </li>
                <li>
                  Open that file and copy the <code>client_email</code> value.
                  It looks like{" "}
                  <code>name@your-project.iam.gserviceaccount.com</code>.
                </li>
                <li>
                  In{" "}
                  <a
                    className="underline"
                    href="https://search.google.com/search-console"
                    target="_blank"
                    rel="noreferrer"
                  >
                    Search Console
                  </a>
                  , choose your property, then{" "}
                  <b>Settings &rarr; Users and permissions &rarr; Add user</b>.
                  Paste the email and set permission to <b>Restricted</b> (read
                  only is enough).
                </li>
                <li>
                  Back here, enter the <b>Property</b> below and upload or paste
                  the JSON file under <b>Service account JSON key</b>. Save,
                  then press the test button to confirm it works.
                </li>
              </ol>
              <p className="mt-3 text-gray-500">
                Using Google Analytics too? Add the same email as a{" "}
                <b>Viewer</b> under Analytics Admin &rarr; Property access
                management.
              </p>
            </details>
            <GscKeyInput
              saved={Boolean(s.gscServiceAccountJson)}
              savedEmail={
                c.gsc.clientEmail || keyEmail(s.gscServiceAccountJson)
              }
            />
            </div>
          </details>
          <TestButton run={test("gsc")} />
        </ActionForm>
      </Card>
      <ActionForm action={save("analytics")} id="form-analytics" hideSubmit>
        <AnalyticsFields
          key={JSON.stringify([c.analytics, c.posthog])}
          ga4={{ propertyId: c.analytics.ga4PropertyId, conversionEvent: c.analytics.ga4ConversionEvent }}
          posthog={c.posthog}
          savedPosthogKey={mask(s.posthogApiKey)}
          serviceAccountEmail={googleAccountEmail(s) || c.gsc.clientEmail}
          connection={
            <div className="space-y-2 rounded-md border border-gray-200 p-3">
              <p className="text-xs text-gray-600">
                {analyticsConnected ? (
                  <>
                    Connected with Google as <strong>{s.googleOAuth?.email}</strong>.
                  </>
                ) : (
                  <>Not connected with Google.</>
                )}
              </p>
              <GoogleConnectLink siteId={siteId} connected={analyticsConnected} />
            </div>
          }
          ga4Test={<TestButton run={test("ga4")} label="Test Google Analytics 4" />}
          posthogTest={<TestButton run={test("posthog")} label="Test PostHog" />}
          githubSlot={
            <Card title={<span className="inline-flex items-center"><GitHubLogo />GitHub</span>}>
              <div className="space-y-4">
                <p className="text-xs text-gray-600">
                  Install the GitHub App on your account or organisation and pick the repositories the agents can read and write.
                </p>
                {github && GITHUB_NOTICES[github] && (
                  <p className="rounded-md bg-gray-50 px-3 py-2 text-xs text-gray-700">
                    {GITHUB_NOTICES[github]}
                  </p>
                )}
                <div className="space-y-2 rounded-md border border-gray-200 p-3">
                  {githubRepos ? (
                    <>
                      <p className="text-xs text-green-800">
                        Connected to <strong>{s.githubApp?.login}</strong> ({githubRepos.total} {githubRepos.total === 1 ? "repository" : "repositories"}).
                      </p>
                      {githubRepos.names.length > 0 && (
                        <p className="break-words text-xs text-gray-500">{githubRepos.names.join(", ")}</p>
                      )}
                      <label className="flex items-center gap-1.5 text-xs text-gray-500">
                        <input type="checkbox" name="githubApp__disconnect" />{" "}
                        Disconnect GitHub (to remove the app entirely, uninstall it on GitHub)
                      </label>
                    </>
                  ) : s.githubApp ? (
                    <p className="text-xs text-amber-800">
                      Installed on <strong>{s.githubApp.login}</strong>, but the repositories could not be read. Try again later.
                    </p>
                  ) : (
                    <p className="text-xs text-gray-600">Not connected with GitHub.</p>
                  )}
                  <GitHubConnectLink siteId={siteId} connected={Boolean(s.githubApp)} />
                </div>
                <SubmitButton submitKey="github">Save</SubmitButton>
              </div>
            </Card>
          }
        />
      </ActionForm>

      {/* Hidden for now. Kept so it can come back by setting this to true. */}
      {SHOW_KEYWORD_SOURCES && (
        <Card title="Keyword sources">
          <ActionForm action={save("keywords")}>
            <p className="text-xs text-gray-600">
              Keyword research always uses Google Search Console when it is
              connected. Add more idea sources here.
            </p>
            <div className="space-y-3">
              <Check
                name="kwAutocomplete"
                checked={c.keywords.autocomplete}
                label="Google Autocomplete (free, no key)"
                help="Long-tail searches people really type. No search volumes."
              />
              <Check
                name="kwBing"
                checked={c.keywords.bing}
                label="Bing Webmaster Tools (free, beta)"
                help="Related keywords with Bing impression counts. Verify your site in Bing Webmaster Tools, then get the API key in Settings > API access."
              />
              <div className="ml-6 max-w-md">
                <Field label="Bing Webmaster API key">
                  <SecretInput name="bingApiKey" saved={mask(s.bingApiKey)} />
                </Field>
              </div>
              <Check
                name="kwDataforseo"
                checked={c.keywords.dataforseo}
                label="DataForSEO (paid)"
                help="Google search volumes and difficulty. Uses the DataForSEO login under Data services."
              />
            </div>
            <div className="flex flex-wrap gap-4">
              <TestButton
                run={test("autocomplete")}
                label="Test Google Autocomplete"
              />
              <TestButton run={test("bing")} label="Test Bing" />
            </div>
          </ActionForm>
        </Card>
      )}
    </div>
  );
}
