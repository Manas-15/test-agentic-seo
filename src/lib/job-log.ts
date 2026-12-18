/**
 * The job log is written for admins and includes model names and token counts. Customers pay in credits,
 * so they get the log without those details: no "AI usage" lines, and no model name inside other lines.
 */
export function customerJobLog(log: string): string {
  return log
    .split("\n")
    .filter((line) => !/\bAI usage \(/.test(line))
    .map((line) =>
      line
        .replace(/, model \S+$/, "")
        .replace(/^(\[[^\]]*\] (?:Scoring opportunities|Diagnosing)) with \S+$/, "$1"),
    )
    .join("\n");
}
