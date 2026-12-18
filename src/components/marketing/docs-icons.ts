import { LayoutDashboardIcon, LifeBuoyIcon, PenLineIcon, PlugIcon, RocketIcon, SparklesIcon, type LucideIcon } from "lucide-react";

/** Icon for each docs topic (the `icon` key of DOC_SECTIONS). */
export const DOC_ICONS: Record<string, LucideIcon> = {
  rocket: RocketIcon,
  layout: LayoutDashboardIcon,
  sparkles: SparklesIcon,
  pen: PenLineIcon,
  plug: PlugIcon,
  "life-buoy": LifeBuoyIcon,
};
