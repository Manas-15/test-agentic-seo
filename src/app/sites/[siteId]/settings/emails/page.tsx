import { redirect } from "next/navigation";

/** Email choices are for the whole account, so they live in one place: Account > Notifications. This keeps old links working. */
export default function EmailSettings() {
  redirect("/account/notifications");
}
