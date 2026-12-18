import { ImageResponse } from "next/og";
import { getPosts, pillarBySlug } from "@/lib/content";
import { loadPost } from "@/lib/blog/store";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export function generateStaticParams() {
  return getPosts().map((p) => ({ slug: p.slug }));
}

// Social card for each article: pillar, title and the AgenticSEO mark.
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const post = await loadPost((await params).slug);
  const title = post?.meta.title ?? "The AI Visibility Journal";
  const pillar = post ? pillarBySlug(post.meta.pillar)?.name : "";
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: "linear-gradient(135deg, #312e81, #4f46e5 60%, #6366f1)", color: "white" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 18, fontSize: 30, fontWeight: 700 }}>
          <svg width="56" height="56" viewBox="0 0 64 64">
            <rect width="64" height="64" rx="15" fill="#ffffff" />
            <path d="M32 19.5c1.1 6.2 4.3 9.4 10.5 10.5-6.2 1.1-9.4 4.3-10.5 10.5-1.1-6.2-4.3-9.4-10.5-10.5 6.2-1.1 9.4-4.3 10.5-10.5z" fill="#4f46e5" />
          </svg>
          AgenticSEO · The AI Visibility Journal
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
          {pillar && <div style={{ fontSize: 26, textTransform: "uppercase", letterSpacing: 4, color: "#c7d2fe" }}>{pillar}</div>}
          <div style={{ fontSize: title.length > 70 ? 56 : 66, fontWeight: 800, lineHeight: 1.1 }}>{title}</div>
        </div>
      </div>
    ),
    size,
  );
}
