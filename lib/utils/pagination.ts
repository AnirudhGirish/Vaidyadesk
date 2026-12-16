/** Safe page / per_page parsing for list endpoints. */
export function pageParams(sp: URLSearchParams, defaults = { perPage: 20, maxPerPage: 100 }) {
  const page = Math.max(1, parseInt(sp.get("page") ?? "1", 10) || 1);
  const perPage = Math.min(
    defaults.maxPerPage,
    Math.max(1, parseInt(sp.get("per_page") ?? String(defaults.perPage), 10) || defaults.perPage),
  );
  const from = (page - 1) * perPage;
  return { page, perPage, from, to: from + perPage - 1 };
}

/**
 * Makes free text safe to embed in a PostgREST `or=(...)` filter by removing
 * characters that have meaning in that syntax.
 */
export function sanitizeSearch(q: string | null | undefined, max = 60): string {
  return (q ?? "").replace(/[,()*%\\:"']/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}
