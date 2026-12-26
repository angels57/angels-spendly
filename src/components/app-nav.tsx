"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useLayoutEffect } from "react";
import { House, ArrowLeftRight, ChartPie, Shapes } from "lucide-react";
import { splitLocale } from "@/i18n/config";
import { useLocalHref, useT } from "@/i18n/provider";

const LINKS = [
  { href: "/", label: "home", icon: House },
  { href: "/transactions", label: "transactions", icon: ArrowLeftRight },
  { href: "/plan", label: "plan", icon: ChartPie },
  { href: "/categories", label: "categories", icon: Shapes },
] as const;

export function AppNav() {
  const t = useT();
  const localHref = useLocalHref();
  const { path } = splitLocale(usePathname());
  useLayoutEffect(() => {
    if (!window.location.hash)
      document.getElementById("app-scroll")?.scrollTo(0, 0);
  }, [path]);
  if (path === "/plan/edit") return <span hidden data-plan-route />;
  return (
    <nav aria-label={t.nav.label} className="spendly-nav">
      {LINKS.map(({ href, label, icon: Icon }) => {
        const active =
          path === href ||
          (path === "/recurring" && href === "/transactions") ||
          path.startsWith(href + "/");
        return (
          <Link
            key={href}
            href={localHref(href)}
            aria-current={active ? "page" : undefined}
          >
            <Icon size={22} strokeWidth={active ? 2.25 : 1.8} aria-hidden />
            <span>{t.nav[label]}</span>
          </Link>
        );
      })}
    </nav>
  );
}
