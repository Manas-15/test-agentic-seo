import { requestPasswordResetAction } from "@/app/actions";
import { ForgotForm } from "../reset-forms";

export const metadata = { title: "Reset password" };

export default function ForgotPasswordPage() {
  return (
    <>
      <h1 className="mb-1 text-lg font-semibold">Reset your password</h1>
      <p className="mb-4 text-sm text-gray-600">Enter your account email. We send you a link to set a new password.</p>
      <ForgotForm action={requestPasswordResetAction} />
    </>
  );
}
