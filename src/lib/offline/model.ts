import type { CurrencyCode } from "../money";
import type { Entry } from "../personal";
import type { TransactionInput } from "../schemas";

export type Scope = { userId: string; listId: string; currency: CurrencyCode };

export type Operation = {
  // For a new loan this UUID also identifies the loan in future payments.
  id: string;
  scope: Scope;
  day: string;
  createdAt: number;
  dependsOn?: string;
} & (
  | { type: "tx"; input: TransactionInput; source: "text" | "voice" | "manual" }
  | { type: "loan"; input: Entry }
);
