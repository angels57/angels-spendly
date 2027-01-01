"use client";

import { useWide } from "./quick-dock";
import Image from "next/image";
import { responsive } from "@/i18n/responsive";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogTrigger,
  DialogClose,
} from "./ui/dialog";
import { useLayoutEffect, useState } from "react";
import {
  Ellipsis,
  House,
  ArrowLeftRight,
  ChartPie,
  Shapes,
  Settings,
  PanelLeft,
  Repeat2,
  ChartNoAxesCombined,
} from "lucide-react";
import { splitLocale } from "@/i18n/config";
import { useLocalHref, useT } from "@/i18n/provider";

const LINKS = [
  { href: "/", label: "home", icon: House },
  { href: "/transactions", label: "transactions", icon: ArrowLeftRight },
  { href: "/plan", label: "plan", icon: ChartPie },
  { href: "/categories", label: "categories", icon: Shapes },
] as const;

export function AppNav() {
  const [compact, setCompact] = useState(false);
  const wide = useWide();
  const t = useT();
  const localHref = useLocalHref();
  const { path, locale } = splitLocale(usePathname());
  const r = responsive[locale ?? "es"];
  useLayoutEffect(() => {
    if (!window.location.hash)
      document.getElementById("app-scroll")?.scrollTo(0, 0);
  }, [path]);
  if (path === "/plan/edit") return <span hidden data-plan-route />;
  return (
    <nav
      aria-label={t.nav.label}
      className="spendly-nav"
      data-surface="nav"
      data-compact={compact}
      data-page={path}
    >
      <div className="nav-brand">
        <Image src="/icons/icon-192.png" alt="" width={38} height={38} />
        <span>Spendly</span>
      </div>
      <button
        className="rail-toggle"
        data-action="nav_toggle"
        aria-expanded={!compact}
        aria-label={r.toggle}
        onClick={() => setCompact(!compact)}
      >
        <PanelLeft size={20} />
      </button>
      {LINKS.map(({ href, label, icon: Icon }) => {
        if (wide && label === "categories") return null;
        if (!wide && label === "categories")
          return (
            <Dialog key={href}>
              <DialogTrigger
                className="more-trigger"
                data-action="nav_more"
                data-current={["/recurring", "/settings"].includes(path)}
              >
                <Ellipsis size={22} />
                {r.more}
              </DialogTrigger>
              <DialogContent>
                <DialogTitle>{r.more}</DialogTitle>
                {(
                  [
                    ["/categories", t.nav.categories, Shapes, "nav_categories"],
                    ["/recurring", r.recurring, Repeat2, "nav_recurring"],
                    [
                      "/plan/report",
                      r.reports,
                      ChartNoAxesCombined,
                      "nav_report",
                    ],
                    ["/settings", t.common.settings, Settings, "nav_settings"],
                  ] as const
                ).map(([url, name, Symbol, action]) => (
                  <DialogClose
                    key={url}
                    data-action={action}
                    render={<Link href={localHref(url)} />}
                    nativeButton={false}
                    className="flex min-h-11 items-center gap-3 font-bold"
                  >
                    <Symbol size={20} className="text-primary" />
                    {name}
                  </DialogClose>
                ))}
              </DialogContent>
            </Dialog>
          );
        const active =
          path === href ||
          (label === "transactions" && path === "/categories") ||
          (path.startsWith(href + "/") && (!wide || path !== "/plan/report"));
        return (
          <Link
            key={href}
            title={t.nav[label]}
            aria-label={wide && label === "plan" ? r.plan : t.nav[label]}
            data-link={label}
            data-action={`nav_${label}`}
            href={localHref(href)}
            aria-current={active ? "page" : undefined}
          >
            <Icon size={22} strokeWidth={active ? 2.25 : 1.8} aria-hidden />
            <span>{t.nav[label]}</span>
            {label === "plan" && <span className="wide-plan">{r.plan}</span>}
          </Link>
        );
      })}
      {(
        [
          ["/recurring", r.recurring, Repeat2, "nav_recurring"],
          ["/plan/report", r.reports, ChartNoAxesCombined, "nav_report"],
          ["/settings", t.common.settings, Settings, "nav_settings"],
        ] as const
      ).map(([url, title, Icon, action]) => (
        <Link
          className="wide-link"
          data-action={action}
          key={url}
          title={title}
          aria-label={title}
          href={localHref(url)}
          aria-current={wide && path === url ? "page" : undefined}
        >
          <Icon size={21} aria-hidden />
          <span>{title}</span>
        </Link>
      ))}
    </nav>
  );
}
