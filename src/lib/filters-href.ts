export type Filters = {
  month: string;
  q: string;
  category: string;
  /** Search in every month instead of only in `month`. */
  all?: boolean;
};

export function filtersHref({ month, q, category, all }: Filters) {
  const params = new URLSearchParams();
  params.set("month", month);
  if (q) params.set("q", q);
  if (category) params.set("category", category);
  if (all) params.set("all", "1");
  return `/transactions?${params}`;
}
