"use client";

import Link from "next/link";
import { useRef } from "react";
import { ChevronUp } from "lucide-react";
import { logoutAction } from "@/app/actions";
import { adminLogoutAction } from "@/app/admin/login/actions";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { initials } from "@/lib/initials";

/**
 * Signed-in user at the bottom of the sidebar. Clicking the avatar, name or email opens a menu with Profile, Help and Log out.
 * Shows only the avatar when the sidebar is a narrow icon rail.
 */
export function UserFooter({ name, email, admin = false, helpHref = "/account/help" }: { name?: string | null; email: string; admin?: boolean; helpHref?: string }) {
  const logoutForm = useRef<HTMLFormElement>(null);
  return (
    <div className="px-2 py-1.5">
      <DropdownMenu>
        <DropdownMenuTrigger className="flex w-full min-w-0 items-center gap-2 rounded-md p-1.5 text-left outline-none hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring group-data-[collapsible=icon]:justify-center">
          <Avatar className="size-8">
            <AvatarFallback className="bg-brand-600 text-xs text-white">{initials(name, email)}</AvatarFallback>
          </Avatar>
          <span className="min-w-0 flex-1 group-data-[collapsible=icon]:hidden">
            <span className="block truncate text-sm font-medium">{name || email.split("@")[0]}</span>
            <span className="block truncate text-xs text-muted-foreground">{email}</span>
          </span>
          <ChevronUp className="size-4 shrink-0 text-muted-foreground group-data-[collapsible=icon]:hidden" />
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" align="start" className="w-(--radix-dropdown-menu-trigger-width) min-w-56 border border-input shadow-xl dark:bg-secondary">
          <DropdownMenuItem asChild>
            <Link href={admin ? "/admin" : "/account/profile"}>Profile</Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link href={helpHref}>Help</Link>
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => logoutForm.current?.requestSubmit()}
            className="text-destructive focus:text-destructive"
          >
            Log out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <form ref={logoutForm} action={admin ? adminLogoutAction : logoutAction} className="hidden" />
    </div>
  );
}
