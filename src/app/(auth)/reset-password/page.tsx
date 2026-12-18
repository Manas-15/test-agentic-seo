import Link from "next/link";
import { resetPasswordAction } from "@/app/actions";
import { ResetForm } from "../reset-forms";

export const metadata = { title: "Set new password" };

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  if (!token) {
    return (
      <p className="text-sm text-gray-700">
        This link is not complete.{" "}
        <Link className="text-brand-700 underline" href="/forgot-password">
          Ask for a new reset link
        </Link>
        .
      </p>
    );
  }
  return (
    <>
      <h1 className="mb-4 text-lg font-semibold">Set a new password</h1>
      <ResetForm action={resetPasswordAction.bind(null, token)} />
    </>
  );
}
