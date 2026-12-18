import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";
import { Badge as UiBadge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card as UiCard, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input as UiInput } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea as UiTextarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { Empty as EmptyRoot, EmptyDescription, EmptyHeader, EmptyMedia } from "@/components/ui/empty";
import { InboxIcon } from "lucide-react";

// The app's form and layout kit. Each part wraps a shadcn/ui component (src/components/ui/*) and keeps the old props.

export function cx(...c: (string | false | null | undefined)[]) {
  return cn(...c);
}

const buttonVariant = { primary: "default", secondary: "outline", danger: "destructive", ghost: "ghost" } as const;

export function buttonClass(variant: keyof typeof buttonVariant = "primary", size: "sm" | "md" = "md") {
  return buttonVariants({ variant: buttonVariant[variant], size: size === "sm" ? "sm" : "lg" });
}

export function Button({
  variant = "primary",
  size = "md",
  className,
  ...props
}: ComponentProps<"button"> & { variant?: keyof typeof buttonVariant; size?: "sm" | "md" }) {
  return <button data-slot="button" {...props} className={cn(buttonClass(variant, size), className)} />;
}

export function LinkButton({
  variant = "secondary",
  size = "md",
  className,
  ...props
}: ComponentProps<typeof Link> & { variant?: keyof typeof buttonVariant; size?: "sm" | "md" }) {
  return <Link {...props} className={cn(buttonClass(variant, size), className)} />;
}

export function Card({ title, actions, children, className }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <UiCard className={cn("gap-0 py-0", className)}>
      {(title || actions) && (
        <CardHeader className="flex items-center justify-between gap-3 border-b px-4 py-3 [.border-b]:pb-3">
          <CardTitle className="text-sm font-semibold">{title}</CardTitle>
          {actions && <CardAction className="self-center">{actions}</CardAction>}
        </CardHeader>
      )}
      <CardContent className="p-4">{children}</CardContent>
    </UiCard>
  );
}

const badgeColors: Record<string, string> = {
  gray: "bg-muted text-muted-foreground",
  blue: "bg-blue-50 text-blue-700 dark:bg-blue-950 dark:text-blue-300",
  indigo: "bg-brand-50 text-brand-700 dark:bg-brand-950 dark:text-brand-300",
  green: "bg-green-50 text-green-700 dark:bg-green-950 dark:text-green-300",
  amber: "bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  red: "bg-red-50 text-red-700 dark:bg-red-950 dark:text-red-300",
  purple: "bg-sky-50 text-sky-700 dark:bg-sky-950 dark:text-sky-300",
};

export function Badge({ color = "gray", children }: { color?: keyof typeof badgeColors; children: ReactNode }) {
  return (
    <UiBadge variant="secondary" className={cn("rounded-md", badgeColors[color])}>
      {children}
    </UiBadge>
  );
}

export const STATUS_META: Record<string, { label: string; color: keyof typeof badgeColors }> = {
  backlog: { label: "Backlog", color: "gray" },
  todo: { label: "To do", color: "blue" },
  writing: { label: "Writing", color: "purple" },
  qa: { label: "Checking quality", color: "purple" },
  rewrite: { label: "Rewriting", color: "amber" },
  ready: { label: "Ready", color: "indigo" },
  publishing: { label: "Publishing", color: "indigo" },
  published: { label: "Published", color: "green" },
  needs_human: { label: "Needs your decision", color: "red" },
  cancelled: { label: "Cancelled", color: "gray" },
};

export function StatusBadge({ status }: { status: string }) {
  const m = STATUS_META[status] ?? { label: status, color: "gray" as const };
  return <Badge color={m.color}>{m.label}</Badge>;
}

export const TYPE_LABEL: Record<string, string> = {
  new_content: "New article",
  refresh: "Refresh",
  landing_page: "Landing page",
  comparison: "Comparison",
  internal_links: "Internal links",
  snippet: "Title/meta",
  technical: "Technical",
};

export const inputClass =
  "block w-full min-w-0 rounded-lg border border-input bg-background px-3 py-2 text-sm shadow-xs outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

export function Field({ label, help, children }: { label: string; help?: ReactNode; children: ReactNode }) {
  return (
    <label className="block" data-slot="field">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      {children}
      {help && <span className="mt-1 block text-xs text-muted-foreground">{help}</span>}
    </label>
  );
}

export function Input(props: ComponentProps<"input">) {
  return <UiInput {...props} className={cn("h-9 bg-background", props.className)} />;
}

export function Textarea(props: ComponentProps<"textarea">) {
  return <UiTextarea {...props} className={cn("bg-background font-[inherit]", props.className)} />;
}

export function Select({ className, ...props }: Omit<ComponentProps<"select">, "size">) {
  return <NativeSelect {...props} className={cn("w-full [&_select]:h-9 [&_select]:bg-background", className)} />;
}

/** Empty state for a list or a section: shadcn Empty, with an icon and the message. */
export function Empty({ children }: { children: ReactNode }) {
  return (
    <EmptyRoot className="bg-muted/30 py-10">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <InboxIcon />
        </EmptyMedia>
        <EmptyDescription>{children}</EmptyDescription>
      </EmptyHeader>
    </EmptyRoot>
  );
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export { timeAgo } from "@/lib/time-ago";
