"use client";

// Replaces the whole page when the root layout itself crashes. It has its own document and none of the app's styles.
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest = error instanceof Error ? (error as Error & { digest?: string }).digest : undefined;
  return (
    <html lang="en">
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif", display: "grid", minHeight: "100vh", placeItems: "center", background: "#fafafa", color: "#111" }}>
        <div role="alert" style={{ maxWidth: 420, padding: 24, textAlign: "center" }}>
          <h1 style={{ fontSize: 20, margin: "0 0 8px" }}>Something went wrong</h1>
          <p style={{ fontSize: 14, color: "#555", margin: "0 0 16px" }}>
            The app could not load. Try again, and if it keeps happening, contact support{digest ? ` and mention code ${digest}` : ""}.
          </p>
          <button type="button" onClick={() => retry()} style={{ padding: "8px 16px", fontSize: 14, borderRadius: 8, border: 0, background: "#111", color: "#fff", cursor: "pointer" }}>
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
