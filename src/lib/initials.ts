/** Two-letter initials for an avatar, from the name, or from the email when there is no name. */
export function initials(name: string | null | undefined, email: string) {
  const source = (name ?? "").trim() || email.split("@")[0];
  const parts = source.split(/[\s._-]+/).filter(Boolean);
  const letters = parts.length >= 2 ? parts[0][0] + parts[1][0] : source.slice(0, 2);
  return letters.toUpperCase();
}
