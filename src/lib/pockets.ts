import { savingsGap } from "./home-assistant";
import type { Database } from "./supabase/database.types";
export type Pocket = {
  debt?: boolean;
} & Database["public"]["Functions"]["pocket_summary"]["Returns"][number];
export function savingsStatus(
  pockets: Pick<Pocket, "balance" | "net" | "debt">[],
  planned: number,
  buffer: number,
) {
  const balance = pockets.reduce((sum, p) => sum + p.balance, 0);
  const net = pockets.filter((p) => !p.debt).reduce((sum, p) => sum + p.net, 0);
  // La reserva del plan ya excluye el ahorro previsto. Solo el exceso consume margen.
  return {
    balance,
    net,
    pending: savingsGap(planned, net),
    free: buffer + planned - net,
  };
}
