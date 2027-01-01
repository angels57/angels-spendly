import type { Metadata } from "next";
import { planNav } from "@/i18n/plan-nav";
import { getLocale } from "@/i18n/server";
import { PlanPage } from "@/components/plan-page";
export async function generateMetadata(): Promise<Metadata> {
  return { title: planNav[await getLocale()].credits };
}

export default function Page() {
  return <PlanPage screen="credits" />;
}
