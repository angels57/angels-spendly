"use client";
import { usePathname } from "next/navigation";
import { splitLocale } from "@/i18n/config";
import { TaskLink, ScreenGuide } from "@/components/screen-guide";
export default function PlanLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { path } = splitLocale(usePathname());
  return (
    <>
      {path === "/plan" && <TaskLink />}
      {path === "/plan/edit" && (
        <div className="-mb-4 flex justify-end">
          <ScreenGuide />
        </div>
      )}
      {children}
    </>
  );
}
