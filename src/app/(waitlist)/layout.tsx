import { ModeToggle } from "@/components/mode-toggle";
import { RecaptchaScript } from "@/components/recaptcha";
import { Logo } from "@/components/logo";
import { WaitlistIntro } from "@/components/waitlist-intro";

/** The early-access layout for sign-up: the pitch on the left, the "Save your spot" card on the right. */
export default function WaitlistLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex flex-1 items-center justify-center px-4 py-16">
      <RecaptchaScript />
      <div className="grid w-full max-w-5xl items-center gap-12 lg:grid-cols-2">
        <WaitlistIntro />
        <div className="mx-auto w-full max-w-sm">
          <div className="mb-2 flex justify-end">
            <ModeToggle />
          </div>
          <div className="mb-6 flex justify-center">
            <Logo className="text-xl" markClassName="size-8" />
          </div>
          <div className="rounded-lg border border-gray-200 bg-white p-6">{children}</div>
        </div>
      </div>
    </main>
  );
}
