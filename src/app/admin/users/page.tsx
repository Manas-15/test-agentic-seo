import Link from "next/link";
import type { Metadata } from "next";
import { addCreditsAction, setAccountActiveAction, setPlanAction, setSiteLimitAction, setWebSearchAction } from "@/app/admin/accounts/actions";
import { requireAdmin } from "@/lib/auth";
import { getDb } from "@/db";
import { USERS_PAGE_SIZE, adminUsersPage, type UserSort } from "@/lib/admin-data";
import { PLAN_LABEL, UNLIMITED, entitlements, type Plan } from "@/lib/plans";
import { PLAN_CREDITS, PLAN_PRICE } from "@/lib/credits";
import { AppShell } from "@/components/app-shell";
import { adminNav } from "@/components/app-nav";
import { ActionButton } from "@/components/forms";
import { UserFooter } from "@/components/user-footer";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { CardTable, EmptyRow, PageHeader, creditsLine, day } from "../admin-ui";
import { Pager, SearchBox, SortLink } from "../list-controls";
import { AdminSwitch, GrantCredits, PlanPicker } from "./controls";
import { AddAccountDialog } from "./add-account-dialog";
import { DeleteAccountButton } from "./delete-account-button";
import { IconRow } from "../icon-actions";
import { DEVICE_LABEL, countryName } from "@/lib/signup-origin";

export const metadata: Metadata = { title: "Admin: accounts" };

const PLANS: Plan[] = ["free", "starter", "pro", "internal"];

const METHOD_LABEL = { password: "Email and password", email_code: "Email code", google: "Google" } as const;

type Origin = { signupMethod: "password" | "email_code" | "google" | null; signupDevice: string; signupBrowser: string; signupOs: string; signupCountry: string; signupRegion: string; signupCity: string };

/** Where the person signed up from, on what device, and how. Older accounts have none of it. */
function SignedUpFrom({ r }: { r: Origin }) {
  const place = [r.signupCity, countryName(r.signupCountry) || r.signupCountry].filter(Boolean).join(", ");
  const device = r.signupDevice in DEVICE_LABEL ? DEVICE_LABEL[r.signupDevice as keyof typeof DEVICE_LABEL] : "";
  const tech = [r.signupBrowser, r.signupOs].filter(Boolean).join(" on ");
  if (!place && !device && !tech && !r.signupMethod) return <div className="text-xs text-muted-foreground">Not recorded (signed up before tracking)</div>;
  return (
    <div className="space-y-0.5">
      <div className="text-sm">{place || <span className="text-muted-foreground">Place unknown</span>}</div>
      {device ? <Badge variant="secondary">{device}</Badge> : null}
      {tech ? <div className="text-xs text-muted-foreground">{tech}</div> : null}
      {r.signupMethod ? <div className="text-xs text-muted-foreground">via {METHOD_LABEL[r.signupMethod]}</div> : null}
    </div>
  );
}

function planLine(plan: Plan) {
  if (plan === "starter" || plan === "pro") return `$${PLAN_PRICE[plan]}/month, ${PLAN_CREDITS[plan]} credits a month`;
  if (plan === "free") return `${PLAN_CREDITS.free} credits once, for 7 days`;
  return "No charge, no limits";
}

type Search = Promise<{ q?: string; page?: string; sort?: string; dir?: string }>;

export default async function AdminUsersPage({ searchParams }: { searchParams: Search }) {
  const user = await requireAdmin();
  const { q: rawQ, page: rawPage, sort: rawSort, dir: rawDir } = await searchParams;
  const q = (rawQ ?? "").trim();
  const sort: UserSort = { by: rawSort === "account" ? "account" : "created", dir: rawDir ? (rawDir === "asc" ? "asc" : "desc") : rawSort === "account" ? "asc" : "desc" };
  const db = await getDb();
  const { rows, total, page, pageCount } = await adminUsersPage(db, { q, page: Number(rawPage) || 1, sort });
  const state = { q, sort: sort.by, dir: sort.dir };

  return (
    <AppShell groups={adminNav()} title="Admin: accounts" footer={<UserFooter name={user.name} email={user.email} admin />}>
      <div className="mx-auto w-full max-w-9xl">
        <PageHeader
          title="Accounts"
        />
        <CardTable
          title="All accounts"
          action={
            <div className="flex flex-wrap items-center gap-2">
              <SearchBox base="/admin/users" q={q} placeholder="Search by email" sort={sort.by} dir={sort.dir} />
              <AddAccountDialog />
            </div>
          }
        >
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>
                  <SortLink label="Account" by="account" current={sort.by} dir={sort.dir} firstDir="asc" state={{ q }} base="/admin/users" />
                </TableHead>
                <TableHead>
                  <SortLink label="Created" by="created" current={sort.by} dir={sort.dir} state={{ q }} base="/admin/users" />
                </TableHead>
                <TableHead>Signed up from</TableHead>
                <TableHead>Plan</TableHead>
                <TableHead>Credits</TableHead>
                <TableHead>Sites</TableHead>
                <TableHead>Web search</TableHead>
                <TableHead>Account active</TableHead>
                <TableHead>Last login</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? <EmptyRow colSpan={10} text={q ? `No accounts match "${q}".` : "No accounts yet."} /> : null}
              {rows.map((r) => {
                const ent = entitlements(r);
                const isYou = r.id === user.id;
                const limitText = ent.siteLimit == null ? `${r.sites}` : `${r.sites} of ${ent.siteLimit}`;
                return (
                  <TableRow key={r.id}>
                    <TableCell>
                      <div className="font-medium">
                        <Link href={`/admin/users/${r.id}`} className="hover:underline">
                          {r.email}
                        </Link>{" "}
                        {isYou ? <Badge variant="secondary">You</Badge> : null}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {r.name || "-"}
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap align-top">{day(r.createdAt)}</TableCell>
                    <TableCell className="align-top">
                      <SignedUpFrom r={r} />
                    </TableCell>
                    <TableCell className="align-top">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge>{PLAN_LABEL[r.plan as Plan] ?? r.plan}</Badge>
                        {r.subscriptionStatus ? (
                          <Badge variant={r.subscriptionStatus === "active" || r.subscriptionStatus === "trialing" ? "secondary" : "destructive"}>{r.subscriptionStatus}</Badge>
                        ) : null}
                      </div>
                      <div className="mt-1 text-xs text-muted-foreground">{planLine(r.plan as Plan)}</div>
                      <div className="mt-2">
                        <PlanPicker
                          current={r.plan}
                          plans={PLANS.map((p) => ({ id: p, label: PLAN_LABEL[p] }))}
                          run={setPlanAction.bind(null, r.id)}
                          questions={Object.fromEntries(
                            PLANS.map((p) => [
                              p,
                              p === "starter" || p === "pro"
                                ? `Set ${r.email} to ${PLAN_LABEL[p]}? Their credits are topped up to ${PLAN_CREDITS[p]}. No payment is taken: Stripe is not involved.`
                                : `Set ${r.email} to ${PLAN_LABEL[p]}?`,
                            ]),
                          )}
                        />
                      </div>
                    </TableCell>
                    <TableCell className="align-top">
                      <div className="text-sm font-medium tabular-nums">{creditsLine(r)}</div>
                      {r.plan === "internal" ? null : (
                        <>
                          <div className="text-xs tabular-nums text-muted-foreground">{r.creditsUsedThisMonth} used this month</div>
                          <div className="mt-2">
                            <GrantCredits run={addCreditsAction.bind(null, r.id)} />
                          </div>
                        </>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="tabular-nums">{limitText}</div>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {ent.siteLimitOverridden ? (
                          <ActionButton size="sm" variant="secondary" run={setSiteLimitAction.bind(null, r.id, null)}>
                            Use plan limit
                          </ActionButton>
                        ) : null}
                        {ent.siteLimit != null ? (
                          <ActionButton size="sm" variant="secondary" run={setSiteLimitAction.bind(null, r.id, UNLIMITED)}>
                            Unlimited sites
                          </ActionButton>
                        ) : null}
                      </div>
                    </TableCell>
                    <TableCell>
                      <AdminSwitch label={`Web search for ${r.email}`} checked={ent.webSearch} run={setWebSearchAction.bind(null, r.id)} />
                    </TableCell>
                    <TableCell>
                      {isYou ? (
                        <div className="text-xs text-muted-foreground">Your own account</div>
                      ) : (
                        <>
                          <AdminSwitch
                            label={`Account active for ${r.email}`}
                            checked={!r.disabled}
                            run={setAccountActiveAction.bind(null, r.id)}
                            confirm={{ off: `Disable ${r.email}? They are logged out and their jobs stop.` }}
                          />
                        </>
                      )}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">{day(r.lastLogin)}</TableCell>
                    <TableCell>
                      <IconRow>{isYou ? null : <DeleteAccountButton id={r.id} email={r.email} />}</IconRow>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          <Pager base="/admin/users" state={state} page={page} pageCount={pageCount} pageSize={USERS_PAGE_SIZE} />
        </CardTable>
      </div>
    </AppShell>
  );
}
