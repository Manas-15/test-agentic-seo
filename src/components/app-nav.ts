
// Navigation for the logged-in app. Used by the server layouts (to build the groups) and by the sidebar (to draw them).
// Items are grouped by what the person is doing. Every line in one sidebar has its own icon (see app-shell.tsx).

export type IconName =
  | "home"
  | "performance"
  | "board"
  | "calendar"
  | "insights"
  | "impact"
  | "indexing"
  | "activity"
  | "alerts"
  | "lessons"
  | "images"
  | "usage"
  | "budgets"
  | "payments"
  | "settings"
  | "ai"
  | "library"
  | "support"
  | "newsletter"
  | "waitlist"
  | "accounts"
  | "sites"
  | "sitesList"
  | "stack"
  | "bell"
  | "help"
  | "keywords"
  | "competitors";

export type NavItem = {
  href: string;
  label: string;
  icon: IconName;
  badge?: number;
  /** Show a small red dot instead of a number (something needs attention). */
  dot?: boolean;
  /** Other paths that keep this item highlighted (its tabs). */
  also?: string[];
  /** Tabs of this menu. Shown as a small list beside the item when the person hovers it. */
  tabs?: { label: string; href: string }[];
};
export type NavGroup = { label: string; items: NavItem[] };

/** What the sidebar shows next to items: open articles on Content, a red dot on Activity when a job failed. */
export type SiteNavCounts = { openArticles: number; failed: boolean };

/** Tabs for each menu that has them. The first tab is the menu's own page. Old URLs stay the same. */
export function siteTabs(siteId: string): Record<"articles" | "results" | "prompts" | "activity", { label: string; href: string }[]> {
  const base = `/sites/${siteId}`;
  return {
    articles: [
      { label: "To do and in progress", href: `${base}/board` },
      { label: "Calendar", href: `${base}/calendar` },
      { label: "Publishing", href: `${base}/publishing` },
      { label: "Images", href: `${base}/images` },
      { label: "Teach the app", href: `${base}/lessons` },
    ],
    results: [
      { label: "Google search results", href: `${base}/performance` },
      { label: "Site health", href: `${base}/audit` },
      { label: "Existing articles", href: `${base}/existing` },
      { label: "Google indexing", href: `${base}/indexing` },
      { label: "Article visibility", href: `${base}/impact` },
    ],
    prompts: [
      { label: "In AI answers", href: `${base}/insights` },
      { label: "Prompt library", href: `${base}/prompts` },
    ],
    activity: [
      { label: "What the app did", href: `${base}/activity` },
      { label: "Cost", href: `${base}/usage` },
    ],
  };
}

/** Sidebar for one site: 8 menus, in the order people use them. */
export function siteNav(siteId: string, counts: SiteNavCounts): NavGroup[] {
  const base = `/sites/${siteId}`;
  const t = siteTabs(siteId);
  const paths = (tabs: { href: string }[]) => tabs.map((x) => x.href);
  return [
    {
      label: "",
      items: [
        { href: base, label: "Home", icon: "home" },
        {
          href: t.articles[0].href,
          label: "Content",
          icon: "board",
          badge: counts.openArticles || undefined,
          also: [...paths(t.articles), `${base}/tickets`],
          tabs: t.articles,
        },
        { href: t.results[0].href, label: "Visibility", icon: "performance", also: paths(t.results), tabs: t.results },
        { href: t.activity[0].href, label: "Activity", icon: "activity", dot: counts.failed, also: paths(t.activity), tabs: t.activity },
        { href: `${base}/keywords`, label: "Keywords", icon: "keywords" },
        { href: `${base}/competitors`, label: "Competitors", icon: "competitors" },
        { href: t.prompts[0].href, label: "Prompts", icon: "insights", also: paths(t.prompts), tabs: t.prompts },
      ],
    },
  ];
}

/** Sidebar outside a site (sites list, account pages). */
export function accountNav(): NavGroup[] {
  return [
    {
      label: "Account",
      items: [
        { href: "/sites", label: "Your sites", icon: "sitesList" },
        { href: "/account/plan", label: "Plan and usage", icon: "stack" },
        { href: "/account/notifications", label: "Notifications", icon: "bell" },
      ],
    },
  ];
}

/** Sidebar for the platform admin. */
export function adminNav(): NavGroup[] {
  return [
    {
      label: "Monitor",
      items: [
        { href: "/admin", label: "Overview", icon: "home" },
        { href: "/admin/alerts", label: "Alerts", icon: "alerts" },
        { href: "/admin/usage", label: "AI usage", icon: "usage" },
        // AI budgets page is hidden from the menu: credits are the only limit on usage. The page still works at /admin/budgets.
        { href: "/admin/lifecycle", label: "Onboarding emails", icon: "newsletter" },
      ],
    },
    {
      label: "Customers",
      items: [
        { href: "/admin/waitlist", label: "Waitlist", icon: "waitlist" },
        { href: "/admin/users", label: "Accounts", icon: "accounts" },
        { href: "/admin/sites", label: "Sites", icon: "sites" },
        { href: "/admin/support", label: "Support", icon: "support" },
        { href: "/admin/blog", label: "Blog", icon: "library" },
        { href: "/admin/featured-on", label: "Featured on", icon: "sites" },
        { href: "/admin/newsletter", label: "Newsletter", icon: "newsletter" },
        { href: "/admin/visitors", label: "Visitors", icon: "activity" },
      ],
    },
    {
      label: "Platform",
      items: [
        { href: "/admin/prompts", label: "Prompt library", icon: "library" },
        { href: "/admin/payments", label: "Payments", icon: "payments" },
        { href: "/admin/ai", label: "AI settings", icon: "ai" },
      ],
    },
    {
      label: "Account",
      items: [{ href: "/sites", label: "Your sites", icon: "sitesList" }],
    },
  ];
}
