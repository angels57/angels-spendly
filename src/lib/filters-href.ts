export type Filters = {
  month: string;
  q: string;
  category: string;
  /** Search in every month instead of only in `month`. */
  all?: boolean;
  /** Spending per category instead of the list. */
  view?: "categories";
};

export function filtersHref({ month, q, category, all, view }: Filters) {
  const params = new URLSearchParams();
  params.set("month", month);
  if (q) params.set("q", q);
  if (category) params.set("category", category);
  if (all) params.set("all", "1");
  if (view && !q && !category) params.set("view", view);
  return `/transactions?${params}`;
}
