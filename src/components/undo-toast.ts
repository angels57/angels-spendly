import { toast } from "sonner";
import { deleteTransaction } from "@/app/[lang]/(app)/actions";
import type { Dictionary } from "@/i18n/dictionaries";

/** Confirms something saved and lets the user take it back. */
export function undoToast(
  message: string,
  undo: () => Promise<boolean>,
  t: Dictionary,
) {
  toast.success(message, {
    // Longer than the default 4 s so there is time to press Undo.
    duration: 8000,
    action: {
      label: t.common.undo,
      onClick: async () => {
        if (!(await undo().catch(() => false)))
          toast.error(t.errors.undo_failed);
      },
    },
  });
}

export function savedToast(message: string, id: string, t: Dictionary) {
  undoToast(message, async () => (await deleteTransaction(id)).ok, t);
}
