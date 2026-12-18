import { eq } from "drizzle-orm";
import { getDb, schema } from "@/db";

// Public on purpose: CMSs and readers load article images from here. IDs are random UUIDs.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response("Not found", { status: 404 });
  const db = await getDb();
  const [asset] = await db.select().from(schema.assets).where(eq(schema.assets.id, id)).limit(1);
  if (!asset) return new Response("Not found", { status: 404 });
  // ?download=name saves the image as a file (for copying an article into a website by hand).
  const download = new URL(req.url).searchParams.get("download");
  const ext = asset.mime.includes("png") ? "png" : asset.mime.includes("webp") ? "webp" : asset.mime.includes("gif") ? "gif" : "jpg";
  const name = (download || id).replace(/[^a-z0-9-]/gi, "-").slice(0, 80);
  return new Response(new Uint8Array(Buffer.from(asset.dataBase64, "base64")), {
    headers: {
      "content-type": asset.mime,
      "cache-control": "public, max-age=31536000, immutable",
      ...(download !== null ? { "content-disposition": `attachment; filename="${name}.${ext}"` } : {}),
    },
  });
}
