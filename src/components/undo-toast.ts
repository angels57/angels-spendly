import { toast } from "sonner";
import { deleteTransaction } from "@/app/[lang]/(app)/actions";
import type { Dictionary } from "@/i18n/dictionaries";

/** Confirms a saved transaction and lets the user take it back. */
export function savedToast(message: string, id: string, t: Dictionary) {
  toast.success(message, {
    // Longer than the default 4 s so there is time to press Undo.
    duration: 8000,
    action: {
      label: t.common.undo,
      onClick: async () => {
        const result = await deleteTransaction(id).catch(() => null);
        if (!result?.ok) toast.error(t.errors.undo_failed);
      },
    },
  });
}
