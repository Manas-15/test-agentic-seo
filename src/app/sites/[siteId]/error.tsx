"use client";

import { ErrorPanel } from "@/components/error-panel";

/** A crash inside one site page keeps the sidebar, so the person can go somewhere else. */
export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorPanel error={error} retry={retry} home={{ href: "/sites", label: "All sites" }} />;
}
