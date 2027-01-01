"use client";
import { queued, report } from "@/lib/analytics/journey";
import { saveDraft } from "@/lib/offline/submit";
import { useLocalHome } from "./offline-context";

import { useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Drawer,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import { TransactionForm } from "@/components/transaction-form";
import { createTransaction } from "@/app/[lang]/(app)/actions";
import type { Category } from "@/lib/data";
import type { CurrencyCode } from "@/lib/money";
import type { TransactionInput } from "@/lib/schemas";
import { useT } from "@/i18n/provider";

export function ManualAdd({
  categories,
  currency,
}: {
  categories: Category[];
  currency: CurrencyCode;
}) {
  const local = useLocalHome();
  const t = useT();
  const [open, setOpen] = useState(false);

  async function save(input: TransactionInput) {
    const id = crypto.randomUUID();
    if (local) {
      const ok = await saveDraft(local.session, {
        type: "tx",
        id,
        source: "manual",
        input,
      });
      if (ok) queued(id);
      else report({ attempt: id, type: "rejected" });
      return ok
        ? { ok: true as const }
        : { ok: false as const, error: "save_failed" as const };
    }
    const result = await createTransaction({ ...input, source: "manual" });
    report({ attempt: id, type: result.ok ? "saved" : "rejected" });
    return result;
  }

  return (
    <>
      <Button
        size="lg"
        className="h-11 w-full"
        data-action="add_open"
        onClick={() => {
          const attempt = crypto.randomUUID();
          report({ attempt, type: "open" });
          report({ attempt, type: "typed" });
          setOpen(true);
        }}
      >
        <Plus />
        {t.transactionForm.addButton}
      </Button>
      <Drawer open={open} onOpenChange={setOpen}>
        <DrawerContent className="entry-panel mx-auto max-w-md">
          <DrawerHeader>
            <DrawerTitle className="text-lg font-bold">
              {t.transactionForm.newTitle}
            </DrawerTitle>
          </DrawerHeader>
          <div className="overflow-y-auto px-4 pt-4">
            {open && (
              <TransactionForm
                categories={local?.view.categories ?? categories}
                fixedCurrency={!!local}
                currency={currency}
                onSubmit={save}
                onSaved={() => {
                  setOpen(false);
                  toast.success(
                    local ? t.offline.saved : t.transactionForm.added,
                  );
                }}
              />
            )}
          </div>
        </DrawerContent>
      </Drawer>
    </>
  );
}
