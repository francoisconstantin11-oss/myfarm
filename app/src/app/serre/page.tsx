"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Grid3X3,
  LayoutGrid,
  Map as MapIcon,
  Move,
  RefreshCw,
  Sprout,
} from "lucide-react";
import {
  Button,
  Card,
  EmptyState,
  Modal,
  ToastBanner,
  apiFetch,
} from "@/components/ui";
import {
  BacZonesPanel,
  BassinPanel,
  CompactMobileGrid,
  GreenhouseSvgPlan,
  TourElevationPanel,
  TraysGridView,
  type CalqueSerre,
  type OccupationSerreVue,
  type SelectionSerre,
} from "@/components/serre";

type SerreTab = "plan" | "plateaux";
type PlanViewMode = "svg" | "compact";

export default function SerrePage() {
  const [occupation, setOccupation] = useState<OccupationSerreVue | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<SerreTab>("plan");
  const [viewMode, setViewMode] = useState<PlanViewMode>("svg");
  const [calque, setCalque] = useState<CalqueSerre>("etats");
  const [selected, setSelected] = useState<SelectionSerre>(null);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);

  const chargerOccupation = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiFetch<OccupationSerreVue>("/api/occupation");
      setOccupation(data);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Impossible de charger l'occupation de la serre.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void chargerOccupation();
  }, [chargerOccupation]);

  const handleSelect = (next: NonNullable<SelectionSerre>) => {
    setSelected(next);
    // Ouvre le bottom-sheet uniquement sur petits écrans (< 1024px)
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      setMobileSheetOpen(true);
    }
  };

  const selectedTour = useMemo(() => {
    if (!occupation || selected?.type !== "tour") return null;
    return occupation.tours.find((t) => t.id === selected.id) ?? null;
  }, [occupation, selected]);

  const selectedBac = useMemo(() => {
    if (!occupation || selected?.type !== "bac") return null;
    return occupation.bacs.find((b) => b.id === selected.id) ?? null;
  }, [occupation, selected]);

  const inspectorTitle = useMemo(() => {
    if (selectedTour) return `Tour ${selectedTour.numero}`;
    if (selectedBac) return `Bac ${selectedBac.numero}`;
    if (selected?.type === "bassin") return "Bassin bois 800 L";
    return "Inspecteur";
  }, [selected, selectedBac, selectedTour]);

  const renderInspectorContent = (isModal = false) => {
    if (!occupation) return null;

    if (selectedTour) {
      return (
        <TourElevationPanel
          tour={selectedTour}
          onMutated={chargerOccupation}
          onClose={
            isModal
              ? undefined
              : () => {
                  setSelected(null);
                }
          }
        />
      );
    }

    if (selectedBac) {
      return (
        <BacZonesPanel
          bac={selectedBac}
          onMutated={chargerOccupation}
          onClose={
            isModal
              ? undefined
              : () => {
                  setSelected(null);
                }
          }
        />
      );
    }

    if (selected?.type === "bassin") {
      return (
        <BassinPanel
          bassin={occupation.bassin}
          onMutated={chargerOccupation}
          onClose={
            isModal
              ? undefined
              : () => {
                  setSelected(null);
                }
          }
        />
      );
    }

    return (
      <EmptyState
        title="Sélectionne un élément de la serre"
        description="Clique sur une tour (T1–T12) pour ouvrir ses 9 godets + seau, sur un bac (B1–B3) pour gérer ses zones dynamiques, ou sur le bassin bois 800 L."
        icon={<Sprout className="h-5 w-5" />}
      />
    );
  };

  return (
    <div className="space-y-5">
      {/* En-tête de la page Serre */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--color-ink)] sm:text-3xl">
            Serre &amp; Plateaux de semis
          </h1>
          <p className="mt-0.5 text-sm text-[var(--color-ink-muted)]">
            {occupation
              ? `${occupation.stats.godetsOccupes}/${occupation.stats.totalGodets} godets occupés · ${occupation.stats.plantsRecoltables} récoltable(s) · ${occupation.stats.plateauxDisponibles}/${occupation.stats.totalPlateaux} plateaux disponibles`
              : "Chargement de l'occupation en cours…"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void chargerOccupation()}
            loading={loading}
            icon={<RefreshCw className="h-4 w-4" />}
          >
            Actualiser
          </Button>
          <Link href="/reglages/agencement">
            <Button
              variant="secondary"
              size="sm"
              icon={<Move className="h-4 w-4" />}
            >
              Agencement 2D
            </Button>
          </Link>
        </div>
      </div>

      {error && (
        <ToastBanner
          type="error"
          message={error}
          onClose={() => setError(null)}
        />
      )}

      {/* Onglets principaux : Plan de la serre / Plateaux (P1–P8) */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] pb-3">
        <div
          role="tablist"
          aria-label="Vues de la serre"
          className="inline-flex rounded-xl border border-[var(--color-border)] bg-white p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "plan"}
            onClick={() => setActiveTab("plan")}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors ${
              activeTab === "plan"
                ? "bg-[var(--color-foret)] text-white shadow-xs"
                : "text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
            }`}
          >
            <MapIcon className="h-4 w-4" aria-hidden="true" />
            <span>Plan de la serre</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "plateaux"}
            onClick={() => setActiveTab("plateaux")}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors ${
              activeTab === "plateaux"
                ? "bg-[var(--color-foret)] text-white shadow-xs"
                : "text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
            }`}
          >
            <Grid3X3 className="h-4 w-4" aria-hidden="true" />
            <span>
              Plateaux ({occupation ? occupation.plateaux.length : 8})
            </span>
          </button>
        </div>

        {/* Bascule Plan 2D SVG / Grille compacte mobile */}
        {activeTab === "plan" && (
          <div className="inline-flex rounded-xl border border-[var(--color-border)] bg-white p-1">
            <button
              type="button"
              onClick={() => setViewMode("svg")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                viewMode === "svg"
                  ? "bg-[var(--color-foret-light)] text-[var(--color-foret)]"
                  : "text-[var(--color-ink-muted)]"
              }`}
            >
              <MapIcon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Plan 2D SVG</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("compact")}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                viewMode === "compact"
                  ? "bg-[var(--color-foret-light)] text-[var(--color-foret)]"
                  : "text-[var(--color-ink-muted)]"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Grille compacte</span>
            </button>
          </div>
        )}
      </div>

      {/* Contenu principal */}
      {loading && !occupation ? (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="h-[460px] animate-pulse rounded-2xl border border-[var(--color-border)] bg-white lg:col-span-8" />
          <div className="h-[460px] animate-pulse rounded-2xl border border-[var(--color-border)] bg-white lg:col-span-4" />
        </div>
      ) : occupation ? (
        activeTab === "plan" ? (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Plan 2D SVG ou Grille compacte */}
            <div className="lg:col-span-8">
              {viewMode === "svg" ? (
                <GreenhouseSvgPlan
                  occupation={occupation}
                  selected={selected}
                  onSelect={handleSelect}
                  calque={calque}
                  onCalqueChange={setCalque}
                />
              ) : (
                <CompactMobileGrid
                  occupation={occupation}
                  calque={calque}
                  onCalqueChange={setCalque}
                  selected={selected}
                  onSelect={handleSelect}
                />
              )}
            </div>

            {/* Panneau inspecteur latéral (desktop) */}
            <aside className="hidden lg:col-span-4 lg:block">
              <Card className="sticky top-6 max-h-[calc(100vh-3rem)] overflow-y-auto">
                {renderInspectorContent(false)}
              </Card>
            </aside>
          </div>
        ) : (
          <TraysGridView
            plateaux={occupation.plateaux}
            onMutated={chargerOccupation}
          />
        )
      ) : null}

      {/* Bottom-sheet mobile pour l'inspecteur */}
      <Modal
        open={mobileSheetOpen && selected !== null}
        onClose={() => setMobileSheetOpen(false)}
        title={inspectorTitle}
        size="lg"
      >
        {renderInspectorContent(true)}
      </Modal>
    </div>
  );
}
