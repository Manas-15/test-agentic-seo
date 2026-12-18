import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { scoreTone, type PostScores, type ScoreGroup } from "@/lib/blog/score";

export const GROUPS: { key: ScoreGroup; label: string; hint: string }[] = [
  { key: "seo", label: "SEO", hint: "Search ranking: length, title, description, links, reading level" },
  { key: "aeo", label: "AEO", hint: "Answer engines: a direct answer up front, FAQ, clear openings" },
  { key: "geo", label: "GEO", hint: "Generative engines: sources, lists and tables AI can quote" },
];

const TONE: Record<ReturnType<typeof scoreTone>, string> = {
  good: "text-emerald-700 bg-emerald-50 ring-emerald-200",
  fair: "text-amber-700 bg-amber-50 ring-amber-200",
  poor: "text-rose-700 bg-rose-50 ring-rose-200",
};

export function ScoreChip({ label, value }: { label: string; value: number }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-semibold ring-1 ${TONE[scoreTone(value)]}`}>
      {label} <span className="tabular-nums">{value}</span>
    </span>
  );
}

export function ScoreChips({ scores }: { scores: PostScores }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {GROUPS.map((g) => (
        <ScoreChip key={g.key} label={g.label} value={scores[g.key]} />
      ))}
    </div>
  );
}

/** Large SEO / AEO / GEO scores with the checks that failed under each. */
export function ScorePanel({ scores }: { scores: PostScores }) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        {GROUPS.map((g) => (
          <Card key={g.key} size="sm">
            <CardHeader>
              <CardDescription title={g.hint}>{g.label} score</CardDescription>
              <CardTitle className={`text-3xl tabular-nums ${TONE[scoreTone(scores[g.key])].split(" ")[0]}`}>{scores[g.key]}</CardTitle>
            </CardHeader>
          </Card>
        ))}
      </div>
      <Card size="sm">
        <CardHeader>
          <CardTitle className="text-sm">Checks</CardTitle>
          <CardDescription>Failing checks say what to change.</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="space-y-3 text-sm">
            {scores.checks.map((c, i) => (
              <li key={i} className="flex gap-2">
                <span aria-hidden className={c.passed ? "text-emerald-600" : "text-rose-600"}>
                  {c.passed ? "✓" : "✗"}
                </span>
                <div>
                  <p className="font-medium">
                    {c.label} <span className="text-xs font-normal text-muted-foreground">({GROUPS.find((g) => g.key === c.group)?.label})</span>
                  </p>
                  {!c.passed ? <p className="text-xs text-muted-foreground">{c.detail}</p> : null}
                </div>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}

export function StatusBadge({ status }: { status: "published" | "draft" | "in_repo" }) {
  if (status === "published") return <Badge>published</Badge>;
  if (status === "draft") return <Badge variant="secondary">draft</Badge>;
  return <Badge variant="outline">in repo</Badge>;
}

export function Flash({ params }: { params: Record<string, string | undefined> }) {
  const msg = params.error ? { tone: "text-rose-700 bg-rose-50 ring-rose-200", text: params.error } : params.saved ? { tone: "text-emerald-700 bg-emerald-50 ring-emerald-200", text: "Saved." } : params.imported ? { tone: "text-emerald-700 bg-emerald-50 ring-emerald-200", text: "Imported as a draft. Check the scores, then publish." } : params.updated ? { tone: "text-emerald-700 bg-emerald-50 ring-emerald-200", text: "Updated from the uploaded file." } : params.deleted ? { tone: "text-emerald-700 bg-emerald-50 ring-emerald-200", text: "Post deleted." } : params.copied ? { tone: "text-emerald-700 bg-emerald-50 ring-emerald-200", text: "This post is now editable here. It stays live as before." } : params.replaced ? { tone: "text-emerald-700 bg-emerald-50 ring-emerald-200", text: "Replaced the live post with the uploaded file." } : null;
  if (!msg) return null;
  return <p className={`mb-4 rounded-md px-3 py-2 text-sm ring-1 ${msg.tone}`}>{msg.text}</p>;
}
