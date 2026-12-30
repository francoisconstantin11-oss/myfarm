"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  Building2,
  GitCompareArrows,
  Package,
  Sparkles,
  Sprout,
  Tag,
} from "lucide-react";

interface TabItem {
  href: string;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  accent?: "violet" | "ambre" | "default";
}

const TABS: readonly TabItem[] = [
  {
    href: "/referentiels",
    label: "Vue d'ensemble",
    shortLabel: "Accueil",
    icon: BookOpen,
  },
  {
    href: "/referentiels/cultures",
    label: "Cultures & Supports",
    shortLabel: "Cultures",
    icon: Sprout,
  },
  {
    href: "/referentiels/varietes",
    label: "Variétés",
    shortLabel: "Variétés",
    icon: Tag,
  },
  {
    href: "/referentiels/symbioses",
    label: "Symbioses",
    shortLabel: "Symbioses",
    icon: GitCompareArrows,
  },
  {
    href: "/referentiels/fournisseurs",
    label: "Fournisseurs",
    shortLabel: "Fournisseurs",
    icon: Building2,
  },
  {
    href: "/referentiels/import-ia",
    label: "Import IA",
    shortLabel: "Import IA",
    icon: Sparkles,
    accent: "violet",
  },
  {
    href: "/referentiels/stocks",
    label: "Stocks & Lots",
    shortLabel: "Stocks",
    icon: Package,
    accent: "ambre",
  },
];

export interface ReferentielsHeaderProps {
  title: string;
  description: string;
  actions?: React.ReactNode;
}

export function ReferentielsHeader({
  title,
  description,
  actions,
}: ReferentielsHeaderProps) {
  const pathname = usePathname() ?? "/referentiels";

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-wider text-[var(--color-foret)] uppercase">
            Cultures, Semences &amp; Stocks
          </p>
          <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-[var(--color-ink)] sm:text-3xl">
            {title}
          </h1>
          <p className="mt-1 text-sm text-[var(--color-ink-muted)]">
            {description}
          </p>
        </div>
        {actions && (
          <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
            {actions}
          </div>
        )}
      </div>

      <nav
        aria-label="Navigation des référentiels"
        className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active =
            tab.href === "/referentiels"
              ? pathname === "/referentiels"
              : pathname === tab.href || pathname.startsWith(`${tab.href}/`);

          let activeClasses =
            "bg-[var(--color-foret)] text-white border-[var(--color-foret)] shadow-xs";
          let inactiveClasses =
            "bg-white text-[var(--color-ink)] border-[var(--color-border)] hover:bg-[var(--color-foret-light)] hover:text-[var(--color-foret)] hover:border-[var(--color-foret)]/30";
          let iconClass = active ? "text-white" : "text-[var(--color-foret)]";

          if (tab.accent === "violet") {
            activeClasses =
              "bg-[var(--color-graine)] text-white border-[var(--color-graine)] shadow-xs";
            inactiveClasses =
              "bg-white text-[var(--color-ink)] border-[var(--color-border)] hover:bg-[var(--color-graine-light)] hover:text-[var(--color-graine)] hover:border-[var(--color-graine)]/40";
            iconClass = active ? "text-white" : "text-[var(--color-graine)]";
          } else if (tab.accent === "ambre") {
            activeClasses =
              "bg-[var(--color-ambre)] text-white border-[var(--color-ambre)] shadow-xs";
            inactiveClasses =
              "bg-white text-[var(--color-ink)] border-[var(--color-border)] hover:bg-[var(--color-ambre-light)] hover:text-[#9A5B13] hover:border-[var(--color-ambre)]/40";
            iconClass = active ? "text-white" : "text-[var(--color-ambre)]";
          }

          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? "page" : undefined}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                active ? activeClasses : inactiveClasses
              }`}
            >
              <Icon className={`h-4 w-4 shrink-0 ${iconClass}`} aria-hidden={true} />
              <span className="hidden sm:inline">{tab.label}</span>
              <span className="sm:hidden">{tab.shortLabel}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
