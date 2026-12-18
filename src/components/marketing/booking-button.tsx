"use client";

import { ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

/**
 * "Book a call" button that opens the booking page in a dialog on the same page.
 * The booking page is embedded inline and fills the dialog below a short header.
 */
export function BookingButton({ url, className, withIcon = true }: { url: string; className?: string; withIcon?: boolean }) {
  const embedUrl = new URL(url);
  embedUrl.searchParams.set("embed_type", "Inline");
  embedUrl.searchParams.set("hide_gdpr_banner", "1");

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button size="lg" className={className}>
          Book a call
          {withIcon && <ArrowUpRight className="size-4" aria-hidden />}
        </Button>
      </DialogTrigger>
      <DialogContent className="flex h-[min(760px,90vh)] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl">
        <DialogHeader className="border-b px-6 py-4 text-left">
          <DialogTitle>Book a call</DialogTitle>
          <DialogDescription>
            Pick a 30-minute slot with our team. Prefer a new tab?{" "}
            <a href={url} target="_blank" rel="noopener noreferrer" className="font-medium text-brand-600 underline-offset-4 hover:underline">
              Open Calendly
            </a>
            .
          </DialogDescription>
        </DialogHeader>
        <iframe
          src={embedUrl.toString()}
          title="Book a call with AgenticSEO"
          className="min-h-0 w-full flex-1 border-0"
          loading="lazy"
        />
      </DialogContent>
    </Dialog>
  );
}
