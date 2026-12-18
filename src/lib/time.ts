export function daysAgo(days: number): Date {
  return new Date(Date.now() - days * 86400_000);
}
