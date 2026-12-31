"use client";
import { createContext, useContext } from "react";
import type { View } from "@/lib/offline/project";
import type { Session } from "@/lib/offline/submit";
import type { OutboxRow } from "@/lib/offline/store";

export const LocalHome = createContext<{
  session: Session;
  view: View;
  rows: OutboxRow[];
  today: string;
  limited: boolean;
  online: boolean;
} | null>(null);
export const useLocalHome = () => useContext(LocalHome);
