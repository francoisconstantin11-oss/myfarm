"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BookOpen,
  CalendarClock,
  CheckSquare,
  Droplets,
  Home,
  LayoutGrid,
  Leaf,
  MoreHorizontal,
  Move,
  NotebookPen,
  Settings,
  ShoppingBasket,
  ShoppingCart,
  Sprout,
} from "lucide-react";
import { Modal, ToastProvider } from "@/components/ui";

interface NavItem {
  href: string;
  label: string;
  shortLabel: string;
  icon: React.ComponentType<{ className?: string; "aria-hidden"?: boolean }>;
  matchPrefix?: boolean;
}

const DESKTOP_NAV_ITEMS: readonly NavItem[] = [
  {
    href: "/",
    label: "Mode Serre · Accueil",
    shortLabel: "Accueil",
    icon: Home,
    matchPrefix: false,
  },
  {
    href: "/serre",
    label: "Plan de la serre & Plateaux",
    shortLabel: "Serre",
    icon: LayoutGrid,
    matchPrefix: true,
  },
  {
    href: "/plants",
    label: "Plants & Semis",
    shortLabel: "Plants",
    icon: Sprout,
    matchPrefix: true,
  },
  {
    href: "/recoltes",
    label: "Récoltes & Gaspillage",
    shortLabel: "Récoltes",
    icon: ShoppingBasket,
    matchPrefix: true,
  },
  {
    href: "/taches",
    label: "Tâches & Eau",
    shortLabel: "Tâches",
    icon: CheckSquare,
    matchPrefix: true,
  },
  {
    href: "/planification",
    label: "Planification & IA",
    shortLabel: "Planification",
    icon: CalendarClock,
    matchPrefix: true,
  },
  {
    href: "/achats",
    label: "Achats",
    shortLabel: "Achats",
    icon: ShoppingCart,
    matchPrefix: true,
  },
  {
    href: "/referentiels",
    label: "Cultures, Variétés & Stocks",
    shortLabel: "Référentiels",
    icon: BookOpen,
    matchPrefix: true,
  },
  {
    href: "/journal",
    label: "Journal & Campagnes",
    shortLabel: "Journal",
    icon: NotebookPen,
    matchPrefix: true,
  },
  {
    href: "/reglages",
    label: "Réglages & Agencement",
    shortLabel: "Réglages",
    icon: Settings,
    matchPrefix: true,
  },
];

const MOBILE_PRIMARY_HREFS = ["/", "/serre", "/plants", "/taches"] as const;

function isRouteActive(pathname: string, item: NavItem): boolean {
  if (!item.matchPrefix) {
    return pathname === item.href;
  }
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? "/";
  const [moreOpen, setMoreOpen] = useState(false);

  const mobilePrimaryItems = MOBILE_PRIMARY_HREFS.map(
    (href) => DESKTOP_NAV_ITEMS.find((i) => i.href === href)!,
  );
  const mobileSecondaryItems = DESKTOP_NAV_ITEMS.filter(
    (item) =>
      !(MOBILE_PRIMARY_HREFS as readonly string[]).includes(item.href),
  );

  const isMoreActive = mobileSecondaryItems.some((item) =>
    isRouteActive(pathname, item),
  );

  const currentNav =
    DESKTOP_NAV_ITEMS.find((item) => isRouteActive(pathname, item)) ??
    DESKTOP_NAV_ITEMS[0]!;

  return (
    <ToastProvider>
      <div className="min-h-screen bg-[#F8FAF7] text-[var(--color-ink)] lg:flex">
        {/* Sidebar desktop fixe */}
        <aside
          aria-label="Navigation principale"
          className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-64 lg:flex-col lg:border-r lg:border-[var(--color-border)] lg:bg-white"
        >
          <div className="flex items-center gap-3 border-b border-[var(--color-border)] bg-[var(--color-foret)] px-5 py-4 text-white">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15">
              <Leaf className="h-5 w-5 text-white" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="truncate text-base font-bold leading-tight">
                Serre Aquaponique
              </p>
              <p className="truncate text-xs text-white/80">
                MyFarm Passion · 800 L
              </p>
            </div>
          </div>

          <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
            {DESKTOP_NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = isRouteActive(pathname, item);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors ${
                    active
                      ? "bg-[var(--color-foret)] text-white shadow-xs"
                      : "text-[var(--color-ink)] hover:bg-[var(--color-foret-light)] hover:text-[var(--color-foret)]"
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active ? "text-white" : "text-[var(--color-foret)]"
                    }`}
                    aria-hidden={true}
                  />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </nav>

          <div className="border-t border-[var(--color-border)] bg-[#F8FAF7] px-4 py-3 text-xs text-[var(--color-ink-muted)]">
            <div className="flex items-center gap-2 font-medium text-[var(--color-foret)]">
              <Droplets className="h-3.5 w-3.5 text-[var(--color-eau)]" />
              <span>12 tours · 3 bacs · 8 plateaux</span>
            </div>
            <p className="mt-0.5 text-[11px]">
              Serre familiale non chauffée · Hors ligne local
            </p>
          </div>
        </aside>

        {/* Zone principale */}
        <div className="flex min-h-screen flex-1 flex-col lg:pl-64">
          {/* En-tête compact mobile */}
          <header className="sticky top-0 z-20 flex items-center justify-between border-b border-[var(--color-border)] bg-white/95 px-4 py-2.5 backdrop-blur-xs lg:hidden">
            <Link href="/" className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--color-foret)] text-white">
                <Leaf className="h-4 w-4" aria-hidden="true" />
              </span>
              <div className="leading-tight">
                <span className="block text-sm font-bold text-[var(--color-foret)]">
                  Serre MyFarm
                </span>
                <span className="block text-[11px] text-[var(--color-ink-muted)]">
                  {currentNav.label}
                </span>
              </div>
            </Link>
            <Link
              href="/serre"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--color-foret-light)] px-2.5 py-1.5 text-xs font-semibold text-[var(--color-foret)]"
            >
              <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Plan</span>
            </Link>
          </header>

          <main className="mx-auto w-full max-w-7xl flex-1 px-4 pt-4 pb-24 sm:px-6 lg:px-8 lg:py-6">
            {children}
          </main>
        </div>

        {/* Barre de navigation basse mobile fixe (5 accès rapides) */}
        <nav
          aria-label="Navigation rapide mobile"
          className="fixed inset-x-0 bottom-0 z-30 border-t border-[var(--color-border)] bg-white/95 backdrop-blur-xs lg:hidden"
        >
          <div className="grid grid-cols-5">
            {mobilePrimaryItems.map((item) => {
              const Icon = item.icon;
              const active = isRouteActive(pathname, item);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium transition-colors ${
                    active
                      ? "text-[var(--color-foret)]"
                      : "text-[var(--color-ink-muted)]"
                  }`}
                >
                  <span
                    className={`flex h-7 w-11 items-center justify-center rounded-full ${
                      active ? "bg-[var(--color-foret-light)]" : ""
                    }`}
                  >
                    <Icon className="h-4 w-4" aria-hidden={true} />
                  </span>
                  <span>{item.shortLabel}</span>
                </Link>
              );
            })}

            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              aria-expanded={moreOpen}
              aria-label="Ouvrir plus de sections"
              className={`flex flex-col items-center justify-center gap-0.5 py-2 text-[11px] font-medium transition-colors ${
                isMoreActive || moreOpen
                  ? "text-[var(--color-foret)]"
                  : "text-[var(--color-ink-muted)]"
              }`}
            >
              <span
                className={`flex h-7 w-11 items-center justify-center rounded-full ${
                  isMoreActive || moreOpen
                    ? "bg-[var(--color-foret-light)]"
                    : ""
                }`}
              >
                <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
              </span>
              <span>Plus</span>
            </button>
          </div>
        </nav>

        {/* Tiroir « Plus » sur mobile */}
        <Modal
          open={moreOpen}
          onClose={() => setMoreOpen(false)}
          title="Toutes les sections"
          description="Accès aux modules de la serre aquaponique"
        >
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {mobileSecondaryItems.map((item) => {
              const Icon = item.icon;
              const active = isRouteActive(pathname, item);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMoreOpen(false)}
                  className={`flex items-center gap-3 rounded-xl border px-3.5 py-3 text-sm font-medium transition-colors ${
                    active
                      ? "border-[var(--color-foret)] bg-[var(--color-foret-light)] text-[var(--color-foret)]"
                      : "border-[var(--color-border)] bg-white text-[var(--color-ink)] hover:bg-[var(--color-foret-light)]/60"
                  }`}
                >
                  <Icon
                    className="h-4 w-4 shrink-0 text-[var(--color-foret)]"
                    aria-hidden={true}
                  />
                  <span>{item.label}</span>
                </Link>
              );
            })}
            <Link
              href="/reglages/agencement"
              onClick={() => setMoreOpen(false)}
              className="flex items-center gap-3 rounded-xl border border-[var(--color-border)] bg-white px-3.5 py-3 text-sm font-medium text-[var(--color-ink)] hover:bg-[var(--color-foret-light)]/60"
            >
              <Move
                className="h-4 w-4 shrink-0 text-[var(--color-foret)]"
                aria-hidden={true}
              />
              <span>Éditeur d&apos;agencement 2D</span>
            </Link>
          </div>
        </Modal>
      </div>
    </ToastProvider>
  );
}
