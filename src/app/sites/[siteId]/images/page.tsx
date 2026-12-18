import { and, desc, eq } from "drizzle-orm";
import { getDb, schema } from "@/db";
import { requireSite } from "@/lib/auth";
import { createBlogCoversAction, createCtaImagesAction, removeLibraryImageAction, updateLibraryImageAction, uploadLibraryImagesAction } from "@/app/actions";
import { ActionButton, ActionForm } from "@/components/forms";
import { Field, Input, Textarea } from "@/components/ui";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { DEMO_IMAGES } from "@/lib/demo-images";

export default async function Images({ params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const { site } = await requireSite(siteId);
  const db = await getDb();
  const images = await db
    .select({ id: schema.assets.id, description: schema.assets.description, sourceUrl: schema.assets.sourceUrl, createdAt: schema.assets.createdAt })
    .from(schema.assets)
    .where(and(eq(schema.assets.siteId, site.id), eq(schema.assets.library, true)))
    .orderBy(desc(schema.assets.createdAt));

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Image library</h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Covers, call-to-action banners and your own screenshots. Articles use these images. Pick a cover on any draft.
          </p>
        </div>
        <Badge variant="outline" className="tabular-nums">
          {images.length} image{images.length === 1 ? "" : "s"}
        </Badge>
      </div>

      {/* Library first, so the saved images are the first thing on the page */}
      <section className="space-y-3">
        <h2 className="text-base font-semibold">In your library</h2>
        {images.length === 0 ? (
          <Card>
            <CardContent className="py-10 text-center text-sm text-muted-foreground">
              No images yet. Make blog covers or call-to-action banners below, or upload screenshots.
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {images.map((img) => (
              <Card key={img.id} size="sm" className="overflow-hidden">
                <div className="flex aspect-video items-center justify-center bg-muted/50">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/api/assets/${img.id}`} alt={img.description} className="h-full w-full object-contain" />
                </div>
                <CardContent className="space-y-2">
                  <ActionForm action={updateLibraryImageAction.bind(null, site.id, img.id)}>
                    <Textarea name="description" rows={3} defaultValue={img.description} />
                  </ActionForm>
                </CardContent>
                <CardFooter className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                  <span className="truncate">{img.sourceUrl.replace(/^upload:/, "")}</span>
                  <ActionButton variant="ghost" run={removeLibraryImageAction.bind(null, site.id, img.id)} confirm="Remove this image from the library? Published articles that use it keep working.">
                    Remove
                  </ActionButton>
                </CardFooter>
              </Card>
            ))}
          </div>
        )}
      </section>

      <section className="grid gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Make blog covers</CardTitle>
            <CardDescription>
              Each cover shows your logo, site name, a category label and the article title. Type one title per line.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ActionForm action={createBlogCoversAction.bind(null, site.id)} submitLabel="Create covers">
              <Field label="Category" help="Shown as the label on each cover, for example Guides or Comparisons.">
                <Input name="category" placeholder="Blog" />
              </Field>
              <Field label="Article titles" help="Up to 40 at a time.">
                <Textarea name="titles" rows={6} placeholder={"Best ticket deflection software in 2026\nHow AI answers cut support tickets"} />
              </Field>
            </ActionForm>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Make call-to-action images</CardTitle>
            <CardDescription>Creates three banners in different colours (indigo, dark and light) with your logo, the headline and a button.</CardDescription>
          </CardHeader>
          <CardContent>
            <ActionForm action={createCtaImagesAction.bind(null, site.id)} submitLabel="Create 3 banners">
              <Field label="Headline">
                <Input name="headline" placeholder="Get cited in ChatGPT and Gemini" />
              </Field>
              <Field label="Button text">
                <Input name="button" placeholder="Start free" />
              </Field>
            </ActionForm>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Add screenshots</CardTitle>
            <CardDescription>PNG, JPG, WebP or GIF. Up to 5 images, 5 MB each.</CardDescription>
          </CardHeader>
          <CardContent>
            <ActionForm action={uploadLibraryImagesAction.bind(null, site.id)} submitLabel="Upload">
              <Field label="Images">
                <Input name="files" type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple />
              </Field>
              <Field label="What the image shows" help="Be specific. The writer reads this to choose the right image, and it becomes the alt text.">
                <Textarea name="description" rows={2} placeholder="DashboardGPT playground: a revenue-by-region bar chart with the follow-up question 'Compare with last year' beside it." />
              </Field>
            </ActionForm>
          </CardContent>
        </Card>
      </section>

      <section className="space-y-3">
        <div>
          <h2 className="text-base font-semibold">Starter images</h2>
          <p className="text-sm text-muted-foreground">Built in. Articles without an image of their own use one of these as the hero image.</p>
        </div>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {DEMO_IMAGES.map((img) => (
            <Card key={img.id} size="sm" className="overflow-hidden">
              <div className="flex aspect-video items-center justify-center bg-muted/50">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img.src} alt={img.alt} className="h-full w-full object-cover" />
              </div>
              <CardContent>
                <p className="text-sm">{img.caption}</p>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
