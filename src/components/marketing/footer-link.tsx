"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** A footer link. Clicking the page you are already on scrolls to the top, because Link alone does not. */
export function FooterLink({ href, className, children }: { href: string; className?: string; children: React.ReactNode }) {
  const path = usePathname();
  return (
    <Link
      href={href}
      className={className}
      onClick={(e) => {
        if (path === href) {
          e.preventDefault();
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
      }}
    >
      {children}
    </Link>
  );
}
