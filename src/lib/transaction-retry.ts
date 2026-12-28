import type { Tables } from "./supabase/database.types";

type Entry = Omit<Tables<"transactions">, "created_at" | "agenda_due">;

/** Una colisión de UUID solo confirma el reintento si coincide toda la operación. */
export function sameTransaction(expected: Entry, saved: Entry) {
  return (
    expected.id === saved.id &&
    expected.created_by === saved.created_by &&
    expected.list_id === saved.list_id &&
    expected.kind === saved.kind &&
    expected.category_id === saved.category_id &&
    expected.amount === saved.amount &&
    expected.currency === saved.currency &&
    expected.occurred_on === saved.occurred_on &&
    expected.note === saved.note &&
    expected.source === saved.source &&
    expected.recurring_id === saved.recurring_id
  );
}
