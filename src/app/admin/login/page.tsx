import { redirect } from "next/navigation";
import { getCurrentAdmin } from "@/lib/auth";
import { RecaptchaScript } from "@/components/recaptcha";
import { Logo } from "@/components/logo";
import { AdminLoginForm } from "./login-form";

export const metadata = { title: "Admin log in" };

export default async function AdminLoginPage() {
  if (await getCurrentAdmin()) redirect("/admin");
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <RecaptchaScript />
      <div className="mx-auto w-full max-w-sm">
        <div className="mb-6 flex justify-center">
          <Logo className="text-xl" markClassName="size-8" />
        </div>
        <div className="rounded-lg border border-gray-200 bg-white p-6">
          <h1 className="mb-4 text-lg font-semibold">Admin log in</h1>
          <AdminLoginForm />
        </div>
      </div>
    </main>
  );
}
