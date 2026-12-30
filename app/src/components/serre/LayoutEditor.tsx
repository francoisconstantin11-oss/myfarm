"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  RotateCcw,
  Save,
} from "lucide-react";
import {
  Button,
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
  ToastBanner,
  apiFetch,
  useToast,
} from "@/components/ui";
import { GreenhouseSvgPlan } from "./GreenhouseSvgPlan";
import type {
  AgencementVisuelVue,
  OccupationSerreVue,
  SelectionSerre,
} from "./types";

const DEFAULT_COORDS_BY_CODE: Readonly<
  Record<
    string,
    { x: number; y: number; largeur: number; hauteur: number; orientation: number }
  >
> = {
  T1: { x: 60, y: 60, largeur: 84, hauteur: 78, orientation: 0 },
  T2: { x: 60, y: 156, largeur: 84, hauteur: 78, orientation: 0 },
  T3: { x: 60, y: 252, largeur: 84, hauteur: 78, orientation: 0 },
  T4: { x: 60, y: 348, largeur: 84, hauteur: 78, orientation: 0 },
  T5: { x: 60, y: 444, largeur: 84, hauteur: 78, orientation: 0 },
  T6: { x: 60, y: 540, largeur: 84, hauteur: 78, orientation: 0 },
  T7: { x: 856, y: 60, largeur: 84, hauteur: 78, orientation: 0 },
  T8: { x: 856, y: 156, largeur: 84, hauteur: 78, orientation: 0 },
  T9: { x: 856, y: 252, largeur: 84, hauteur: 78, orientation: 0 },
  T10: { x: 856, y: 348, largeur: 84, hauteur: 78, orientation: 0 },
  T11: { x: 856, y: 444, largeur: 84, hauteur: 78, orientation: 0 },
  T12: { x: 856, y: 540, largeur: 84, hauteur: 78, orientation: 0 },
  B1: { x: 240, y: 80, largeur: 520, hauteur: 100, orientation: 0 },
  B2: { x: 240, y: 215, largeur: 520, hauteur: 100, orientation: 0 },
  B3: { x: 240, y: 350, largeur: 520, hauteur: 100, orientation: 0 },
  BASSIN: { x: 240, y: 500, largeur: 520, hauteur: 130, orientation: 0 },
};

export function LayoutEditor() {
  const toast = useToast();

  const [occupation, setOccupation] = useState<OccupationSerreVue | null>(null);
  const [items, setItems] = useState<AgencementVisuelVue[]>([]);
  const [selectedCode, setSelectedCode] = useState<string>("T1");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const occ = await apiFetch<OccupationSerreVue>("/api/occupation");
      setOccupation(occ);
      setItems(occ.agencement);
      if (occ.agencement.length > 0 && !occ.agencement.some((i) => i.codeElement === selectedCode)) {
        setSelectedCode(occ.agencement[0]!.codeElement);
      }
      setDirty(false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Impossible de charger l'agencement.",
      );
    } finally {
      setLoading(false);
    }
  }, [selectedCode]);

  useEffect(() => {
    void loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectedItem = useMemo(
    () => items.find((i) => i.codeElement === selectedCode) ?? items[0] ?? null,
    [items, selectedCode],
  );

  const selectedSvgRef = useMemo<SelectionSerre>(() => {
    if (!selectedItem) return null;
    if (selectedItem.typeElement === "bassin") return { type: "bassin" };
    if (selectedItem.typeElement === "tour" && selectedItem.tourId !== null) {
      return { type: "tour", id: selectedItem.tourId };
    }
    if (selectedItem.typeElement === "bac" && selectedItem.bacId !== null) {
      return { type: "bac", id: selectedItem.bacId };
    }
    return null;
  }, [selectedItem]);

  const updateSelected = (patch: Partial<AgencementVisuelVue>) => {
    if (!selectedItem) return;
    setItems((prev) =>
      prev.map((item) =>
        item.codeElement === selectedItem.codeElement
          ? { ...item, ...patch }
          : item,
      ),
    );
    setDirty(true);
  };

  const nudgeSelected = (dx: number, dy: number) => {
    if (!selectedItem) return;
    updateSelected({
      x: Math.max(20, Math.min(960, Math.round(selectedItem.x + dx))),
      y: Math.max(20, Math.min(660, Math.round(selectedItem.y + dy))),
    });
  };

  const handleResetDefaults = () => {
    setItems((prev) =>
      prev.map((item) => {
        const def = DEFAULT_COORDS_BY_CODE[item.codeElement.toUpperCase()];
        return def ? { ...item, ...def } : item;
      }),
    );
    setDirty(true);
    toast.info("Disposition MyFarm par défaut restaurée (pense à enregistrer).");
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      const payload = items.map((item) => ({
        typeElement: item.typeElement,
        codeElement: item.codeElement,
        tourId: item.tourId,
        bacId: item.bacId,
        x: Number(item.x),
        y: Number(item.y),
        largeur: Math.max(20, Number(item.largeur)),
        hauteur: Math.max(20, Number(item.hauteur)),
        orientation: Number(item.orientation) || 0,
        label: item.label,
      }));
      const res = await apiFetch<{ items: AgencementVisuelVue[] }>(
        "/api/agencement",
        {
          method: "PUT",
          body: JSON.stringify({ items: payload }),
        },
      );
      setItems(res.items);
      setDirty(false);
      toast.success("Agencement visuel de la serre enregistré.");
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Impossible d'enregistrer l'agencement.";
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleSvgSelect = (selection: NonNullable<SelectionSerre>) => {
    if (selection.type === "bassin") {
      const b = items.find((i) => i.typeElement === "bassin");
      if (b) setSelectedCode(b.codeElement);
      return;
    }
    if (selection.type === "tour") {
      const found = items.find(
        (i) => i.typeElement === "tour" && i.tourId === selection.id,
      );
      if (found) setSelectedCode(found.codeElement);
      return;
    }
    if (selection.type === "bac") {
      const found = items.find(
        (i) => i.typeElement === "bac" && i.bacId === selection.id,
      );
      if (found) setSelectedCode(found.codeElement);
    }
  };

  if (loading && !occupation) {
    return (
      <div className="h-96 animate-pulse rounded-2xl border border-[var(--color-border)] bg-white" />
    );
  }

  return (
    <div className="space-y-4">
      {error && (
        <ToastBanner
          type="error"
          message={error}
          onClose={() => setError(null)}
        />
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-[var(--color-ink-muted)]">
          Clique sur une tour, un bac ou le bassin dans le plan SVG pour ajuster
          sa position (repère 1000 × 700), ses dimensions et son orientation.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={handleResetDefaults}
            icon={<RotateCcw className="h-4 w-4" />}
          >
            Disposition par défaut
          </Button>
          <Button
            variant="primary"
            size="sm"
            loading={saving}
            disabled={!dirty}
            onClick={() => void handleSave()}
            icon={<Save className="h-4 w-4" />}
          >
            Enregistrer l&apos;agencement
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Prévisualisation SVG temps réel */}
        <div className="lg:col-span-8">
          {occupation && (
            <GreenhouseSvgPlan
              occupation={occupation}
              agencementOverride={items}
              selected={selectedSvgRef}
              onSelect={handleSvgSelect}
              hideLayerBar
            />
          )}
        </div>

        {/* Panneau de réglage des coordonnées */}
        <Card className="lg:col-span-4">
          <CardHeader>
            <div>
              <CardTitle>Élément sélectionné</CardTitle>
              <CardDescription>
                {selectedItem
                  ? `${selectedItem.codeElement} (${selectedItem.typeElement})`
                  : "Sélectionne un élément"}
              </CardDescription>
            </div>
          </CardHeader>

          <div className="space-y-4">
            {/* Sélecteur rapide d'élément */}
            <div>
              <label
                htmlFor="agencement-element-select"
                className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
              >
                Élément de la serre
              </label>
              <select
                id="agencement-element-select"
                value={selectedItem?.codeElement ?? ""}
                onChange={(e) => setSelectedCode(e.target.value)}
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm font-medium"
              >
                {items.map((item) => (
                  <option key={item.codeElement} value={item.codeElement}>
                    {item.codeElement} — {item.label ?? item.typeElement}
                  </option>
                ))}
              </select>
            </div>

            {selectedItem && (
              <>
                {/* Pavé directionnel rapide ±10 px */}
                <div>
                  <span className="mb-1.5 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase">
                    Déplacement rapide (±10 px)
                  </span>
                  <div className="flex items-center justify-center gap-2">
                    <Button
                      variant="secondary"
                      size="xs"
                      aria-label="Déplacer à gauche"
                      onClick={() => nudgeSelected(-10, 0)}
                      icon={<ArrowLeft className="h-4 w-4" />}
                    />
                    <div className="flex flex-col gap-1.5">
                      <Button
                        variant="secondary"
                        size="xs"
                        aria-label="Déplacer vers le haut"
                        onClick={() => nudgeSelected(0, -10)}
                        icon={<ArrowUp className="h-4 w-4" />}
                      />
                      <Button
                        variant="secondary"
                        size="xs"
                        aria-label="Déplacer vers le bas"
                        onClick={() => nudgeSelected(0, 10)}
                        icon={<ArrowDown className="h-4 w-4" />}
                      />
                    </div>
                    <Button
                      variant="secondary"
                      size="xs"
                      aria-label="Déplacer à droite"
                      onClick={() => nudgeSelected(10, 0)}
                      icon={<ArrowRight className="h-4 w-4" />}
                    />
                  </div>
                </div>

                {/* Coordonnées X / Y */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="coord-x"
                      className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
                    >
                      Position X ({selectedItem.x})
                    </label>
                    <input
                      id="coord-x"
                      type="number"
                      min={0}
                      max={980}
                      value={selectedItem.x}
                      onChange={(e) =>
                        updateSelected({ x: Number(e.target.value) || 0 })
                      }
                      className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-1.5 text-sm"
                    />
                    <input
                      type="range"
                      min={20}
                      max={920}
                      value={selectedItem.x}
                      onChange={(e) =>
                        updateSelected({ x: Number(e.target.value) })
                      }
                      className="mt-1 w-full accent-[var(--color-foret)]"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="coord-y"
                      className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
                    >
                      Position Y ({selectedItem.y})
                    </label>
                    <input
                      id="coord-y"
                      type="number"
                      min={0}
                      max={680}
                      value={selectedItem.y}
                      onChange={(e) =>
                        updateSelected({ y: Number(e.target.value) || 0 })
                      }
                      className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-1.5 text-sm"
                    />
                    <input
                      type="range"
                      min={20}
                      max={620}
                      value={selectedItem.y}
                      onChange={(e) =>
                        updateSelected({ y: Number(e.target.value) })
                      }
                      className="mt-1 w-full accent-[var(--color-foret)]"
                    />
                  </div>
                </div>

                {/* Largeur / Hauteur */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="coord-w"
                      className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
                    >
                      Largeur
                    </label>
                    <input
                      id="coord-w"
                      type="number"
                      min={40}
                      max={800}
                      value={selectedItem.largeur}
                      onChange={(e) =>
                        updateSelected({
                          largeur: Math.max(40, Number(e.target.value) || 40),
                        })
                      }
                      className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-1.5 text-sm"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="coord-h"
                      className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
                    >
                      Hauteur
                    </label>
                    <input
                      id="coord-h"
                      type="number"
                      min={40}
                      max={500}
                      value={selectedItem.hauteur}
                      onChange={(e) =>
                        updateSelected({
                          hauteur: Math.max(40, Number(e.target.value) || 40),
                        })
                      }
                      className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-1.5 text-sm"
                    />
                  </div>
                </div>

                {/* Orientation (degrés) */}
                <div>
                  <label
                    htmlFor="coord-rot"
                    className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
                  >
                    Orientation ({selectedItem.orientation}°)
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="coord-rot"
                      type="range"
                      min={-180}
                      max={180}
                      step={5}
                      value={selectedItem.orientation}
                      onChange={(e) =>
                        updateSelected({ orientation: Number(e.target.value) })
                      }
                      className="flex-1 accent-[var(--color-foret)]"
                    />
                    <input
                      type="number"
                      min={-180}
                      max={180}
                      value={selectedItem.orientation}
                      onChange={(e) =>
                        updateSelected({
                          orientation: Number(e.target.value) || 0,
                        })
                      }
                      className="w-20 rounded-xl border border-[var(--color-border)] bg-white px-2 py-1 text-sm"
                    />
                  </div>
                </div>

                {/* Libellé optionnel */}
                <div>
                  <label
                    htmlFor="coord-label"
                    className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
                  >
                    Libellé affiché
                  </label>
                  <input
                    id="coord-label"
                    type="text"
                    value={selectedItem.label ?? ""}
                    onChange={(e) =>
                      updateSelected({ label: e.target.value || null })
                    }
                    className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-1.5 text-sm"
                  />
                </div>
              </>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
