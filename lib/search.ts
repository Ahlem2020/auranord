// Shared by the admin list filters. Substring rather than token matching on
// purpose: a filter box that silently reorders words surprises people more than
// one that just looks for what they typed.
export function matchesQuery(query: string, ...fields: (string | null | undefined)[]) {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;
  return fields.some((field) => (field ?? "").toLowerCase().includes(needle));
}
