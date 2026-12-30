import "server-only";
import { cache } from "react";
import { createClient } from "./supabase/server";
import { snapshot } from "./personal";
export const getPersonal = cache(async (list: string, currency: string) => {
  const db = await createClient();
  const { data, error } = await db.rpc("personal_snapshot", {
    p_list: list,
    p_currency: currency,
  });
  if (error) return null;
  return snapshot.parse(data);
});
