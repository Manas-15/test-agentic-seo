"use client";

import { useState } from "react";
import { Input } from "@/components/ui";
import { SecretInput, TestButton } from "@/components/forms";
import type { FormState } from "@/app/actions";

type Props = {
  initialTarget: "manual" | "wordpress";
  url: string;
  user: string;
  savedPassword?: string;
  authMode: "app" | "login";
  detected: string;
  test: (fd?: FormData) => Promise<FormState>;
};

const label = "mb-1.5 block text-sm font-medium";

/** Where finished articles go: by hand, or to WordPress. The WordPress fields show only when WordPress is chosen. */
export function PublishingFields({ initialTarget, url, user, authMode, savedPassword, detected, test }: Props) {
  const [target, setTarget] = useState(initialTarget);
  const [mode, setMode] = useState(authMode);
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        {(
          [
            ["manual", "I publish by hand", "Download or copy each approved article and put it on your website yourself."],
            ["wordpress", "WordPress", "Send each approved article to your WordPress site. Save it as a draft to check it there, or publish it after you review."],
          ] as const
        ).map(([id, title, help]) => (
          <label key={id} className="flex cursor-pointer items-start gap-3 rounded-lg border border-gray-200 p-3 has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50">
            <input type="radio" name="cmsType" value={id} checked={target === id} onChange={() => setTarget(id)} className="mt-1" />
            <span>
              <span className="block text-sm font-medium">
                {title}
                {id === "wordpress" && detected === "wordpress" && <span className="ml-2 rounded bg-brand-100 px-1.5 py-0.5 text-[10px] font-semibold text-brand-800">Your site runs WordPress</span>}
              </span>
              <span className="block text-xs text-gray-600">{help}</span>
            </span>
          </label>
        ))}
      </div>

      {target === "wordpress" && (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className={label}>WordPress address</span>
              <Input name="wpUrl" defaultValue={url} placeholder="https://example.com" autoComplete="off" />
              <span className="mt-1 block text-xs text-gray-500">The address of the WordPress site. If WordPress lives in a folder, include it (example.com/blog).</span>
            </label>
            <label className="block">
              <span className={label}>WordPress username</span>
              <Input name="wpUser" defaultValue={user} autoComplete="off" />
              <span className="mt-1 block text-xs text-gray-500">A user with the Editor or Administrator role. An Author can save drafts only.</span>
            </label>
            <div className="sm:col-span-2">
              <span className={label}>How should we sign in?</span>
              <div className="space-y-2">
                {(
                  [
                    ["app", "Application password (recommended)", "Safest: it can be revoked in WordPress and is not your login password."],
                    ["login", "Login password (fallback)", "Use only if the test says the server removes the Authorization header and it cannot be fixed. Does not work with two-factor login or a captcha."],
                  ] as const
                ).map(([id, title, help]) => (
                  <label key={id} className="flex cursor-pointer items-start gap-3 rounded-lg border border-gray-200 p-3 has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50">
                    <input type="radio" name="wpAuthMode" value={id} checked={mode === id} onChange={() => setMode(id)} className="mt-1" />
                    <span>
                      <span className="block text-sm font-medium">{title}</span>
                      <span className="block text-xs text-gray-600">{help}</span>
                    </span>
                  </label>
                ))}
              </div>
            </div>
            <div className="sm:col-span-2">
              <span className={label}>{mode === "login" ? "Login password" : "Application password"}</span>
              <SecretInput name="wpAppPassword" saved={savedPassword} placeholder={mode === "login" ? "The WordPress login password" : "abcd efgh ijkl mnop qrst uvwx"} />
              <span className="mt-1 block text-xs text-gray-500">
                {mode === "login" ? "Stored encrypted. Anyone with this password has full access to that WordPress user, so use a user with only the Editor role." : "Not your login password. It is stored encrypted and can be revoked in WordPress at any time."}
              </span>
            </div>
          </div>
          <ol hidden={mode !== "app"} className="list-decimal space-y-1 rounded-lg bg-gray-50 p-4 pl-8 text-xs text-gray-700">
            <li>In WordPress, open Users, then Profile (or Users, then your user).</li>
            <li>Scroll to Application Passwords, type &quot;AgenticSEO&quot; as the name, and click Add New Application Password.</li>
            <li>Copy the password WordPress shows (it is shown once) and paste it above.</li>
            <li>Click Test connection, then Save.</li>
          </ol>
          <TestButton run={test} />
        </div>
      )}
    </div>
  );
}
