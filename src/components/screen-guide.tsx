"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { CircleHelp, ListChecks, ChevronRight, X } from "lucide-react";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "./ui/dialog";
import { guide } from "@/i18n/guide";
import { useLocale, useLocalHref } from "@/i18n/provider";
import { splitLocale } from "@/i18n/config";

export function TaskLink({ onClick }: { onClick?: () => void }) {
  const t = guide[useLocale()],
    to = useLocalHref();
  return (
    <Link
      onClick={onClick}
      href={to("/plan/tasks")}
      className="flex min-h-12 items-center gap-3 rounded-xl bg-primary/10 px-3 py-2 text-sm font-bold text-primary"
    >
      <ListChecks className="size-5 shrink-0" />
      <span className="flex-1">{t.tasks}</span>
      <ChevronRight className="size-4" />
    </Link>
  );
}
export function ScreenGuide() {
  const { path } = splitLocale(usePathname());
  const [open, setOpen] = useState(false);
  const t = guide[useLocale()],
    topic = t.topics[path];
  if (!topic) return null;
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1 rounded-xl px-1 text-xs font-bold text-primary hover:bg-muted">
        <CircleHelp size={17} />
        <span className="guide-name">{t.help}</span>
      </DialogTrigger>
      <DialogContent
        showCloseButton={false}
        className="max-h-[85dvh] overflow-y-auto overscroll-contain rounded-2xl p-5"
      >
        <div className="flex items-start justify-between gap-2">
          <DialogTitle className="text-xl font-extrabold">
            {topic.title}
          </DialogTitle>
          <DialogClose
            aria-label={t.close}
            className="-mt-2 -mr-2 grid size-11 shrink-0 place-items-center rounded-full hover:bg-muted"
          >
            <X size={20} />
          </DialogClose>
        </div>
        {topic.steps.map(([heading, body], i) => (
          <div key={heading} className="flex items-start gap-3">
            <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary/10 text-xs font-bold text-primary">
              {i + 1}
            </span>
            <div>
              <h3 className="font-bold">{heading}</h3>
              <p className="mt-1 leading-relaxed text-muted-foreground">
                {body}
              </p>
            </div>
          </div>
        ))}
        {path !== "/plan/tasks" && path !== "/plan/edit" && (
          <TaskLink onClick={() => setOpen(false)} />
        )}
      </DialogContent>
    </Dialog>
  );
}
