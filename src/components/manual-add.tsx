"use client";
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

  return (
    <>
      <Button size="lg" className="h-11 w-full" onClick={() => setOpen(true)}>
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
                onSubmit={(input) =>
                  local
                    ? saveDraft(local.session, {
                        type: "tx",
                        id: crypto.randomUUID(),
                        source: "manual",
                        input,
                      }).then((ok) =>
                        ok
                          ? { ok: true as const }
                          : {
                              ok: false as const,
                              error: "save_failed" as const,
                            },
                      )
                    : createTransaction({ ...input, source: "manual" })
                }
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
