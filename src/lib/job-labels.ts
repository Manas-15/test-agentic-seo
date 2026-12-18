import type { JobType } from "@/db/schema";

/** What each background job is called in the app. Shared by the activity page and the running-job banner. */
export const JOB_LABEL: Record<JobType, string> = {
  research: "Keyword research",
  audit: "Performance audit",
  conversions: "Conversion sync",
  inventory: "Sitemap + Search Console sync",
  pipeline: "Write + QA",
  prompts: "AI prompts check",
  gsc_daily: "Search Console daily pull",
  indexing: "Indexing check",
  site_audit: "Site audit",
  content_review: "Article review",
  competitors: "Competitor keywords",
};
