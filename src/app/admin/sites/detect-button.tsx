"use client";

import { RefreshCw } from "lucide-react";
import { adminDetectPlatformAction } from "@/app/actions";
import { IconAction } from "../icon-actions";

/** Re-runs platform detection for one site. Shows as a refresh icon, with a tooltip. */
export function DetectButton({ siteId, hasPlatform }: { siteId: string; hasPlatform: boolean }) {
  return (
    <IconAction label={hasPlatform ? "Detect platform again" : "Detect platform now"} run={() => adminDetectPlatformAction(siteId)}>
      <RefreshCw />
    </IconAction>
  );
}
