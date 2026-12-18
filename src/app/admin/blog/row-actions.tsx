"use client";

import Link from "next/link";
import { MARKETING_URL } from "@/lib/company";
import { Download, Eye, EyeOff, Pencil, Send, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DisabledIcon, ICON_BUTTON, IconAction, IconRow, Tip } from "../icon-actions";

const FILE_POST = "this post is a file in content/blog. To change it, edit or delete the file in git.";

/** The actions of one blog row, as icons in the same five places on every row. A locked one is greyed out with the reason in its tooltip. */
export function BlogRowActions({
  title,
  slug,
  status,
  hasId,
  editHref,
  exportHref,
  editRepo,
  setStatus,
  remove,
}: {
  title: string;
  slug: string;
  status: "published" | "draft" | "in_repo";
  hasId: boolean;
  editHref: string | null;
  exportHref: string;
  editRepo: (() => Promise<void>) | null;
  setStatus: ((to: "draft" | "published") => Promise<void>) | null;
  remove: (() => Promise<void>) | null;
}) {
  const live = status === "published" || status === "in_repo";
  return (
    <IconRow>
      {editHref ? (
        <Tip label="Edit">
          <Button asChild {...ICON_BUTTON}>
            <Link href={editHref} aria-label="Edit">
              <Pencil className="size-4" />
            </Link>
          </Button>
        </Tip>
      ) : editRepo ? (
        <IconAction label="Edit" run={editRepo}>
          <Pencil className="size-4" />
        </IconAction>
      ) : null}
      {live ? (
        <Tip label="View on the site">
          <Button asChild {...ICON_BUTTON}>
            <a href={`${MARKETING_URL}/blog/${slug}`} target="_blank" rel="noreferrer" aria-label="View on the site">
              <Eye className="size-4" />
            </a>
          </Button>
        </Tip>
      ) : (
        <DisabledIcon label="View on the site" reason="it is a draft, so it is not on the site yet.">
          <Eye className="size-4" />
        </DisabledIcon>
      )}
      <Tip label="Export .md">
        <Button asChild {...ICON_BUTTON}>
          <a href={exportHref} aria-label="Export .md">
            <Download className="size-4" />
          </a>
        </Button>
      </Tip>
      {hasId && setStatus && status === "draft" ? (
        <IconAction label="Publish" run={() => setStatus("published")}>
          <Send className="size-4 text-brand-700" />
        </IconAction>
      ) : hasId && setStatus ? (
        <IconAction label="Unpublish" run={() => setStatus("draft")}>
          <EyeOff className="size-4" />
        </IconAction>
      ) : (
        <DisabledIcon label="Unpublish" reason={FILE_POST}>
          <EyeOff className="size-4" />
        </DisabledIcon>
      )}
      {hasId && remove ? (
        <IconAction label="Delete" danger run={remove} confirm={`Delete "${title}"? This cannot be undone.`}>
          <Trash2 className="size-4" />
        </IconAction>
      ) : (
        <DisabledIcon label="Delete" reason={FILE_POST}>
          <Trash2 className="size-4" />
        </DisabledIcon>
      )}
    </IconRow>
  );
}
