import type { Metadata } from "next";
import { getDictionary } from "@/i18n/server";
import { PlanPage } from "@/components/plan-page";
export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getDictionary()).planView.title };
}

export default function Page() {
  return <PlanPage screen="hub" />;
}
