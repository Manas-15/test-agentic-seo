import Link from "next/link";
import { cn } from "@/lib/utils";

/** The AgenticSEO mark: a chat answer with a spark (your brand, cited in AI answers). Same drawing as src/app/icon.svg. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden="true" className={cn("size-7 shrink-0", className)}>
      <defs>
        <linearGradient id="aseo-mark" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#3f9360" />
          <stop offset="1" stopColor="#337046" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill="url(#aseo-mark)" />
      <path d="M18 15h28a6 6 0 0 1 6 6v17a6 6 0 0 1-6 6H32l-9 8v-8h-5a6 6 0 0 1-6-6V21a6 6 0 0 1 6-6z" fill="#fff" />
      <path
        d="M32 19.5c1.1 6.2 4.3 9.4 10.5 10.5-6.2 1.1-9.4 4.3-10.5 10.5-1.1-6.2-4.3-9.4-10.5-10.5 6.2-1.1 9.4-4.3 10.5-10.5z"
        fill="#337046"
      />
    </svg>
  );
}

/** Mark plus wordmark. Pass href={null} for a plain logo without a link. */
export function Logo({ href = "/", className, markClassName, onClick }: { href?: string | null; className?: string; markClassName?: string; onClick?: React.MouseEventHandler<HTMLAnchorElement> }) {
  const body = (
    <span className={cn("inline-flex shrink-0 items-center gap-2 whitespace-nowrap text-lg font-bold tracking-tight text-foreground", className)}>
      <LogoMark className={markClassName} />
      <span>
        Agentic<span className="text-primary">SEO</span>
      </span>
    </span>
  );
  return href ? (
    <Link href={href} aria-label="AgenticSEO home" onClick={onClick}>
      {body}
    </Link>
  ) : (
    body
  );
}
