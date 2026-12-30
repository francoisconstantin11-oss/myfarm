"use client";

import React from "react";
import { Droplets, Layers } from "lucide-react";
import { STYLES_ETATS_PLANT } from "@/shared/domain/constants";
import {
  getAffectationsEmplacement,
  getEtatSyntheseSeau,
  getEtatSyntheseZone,
  getSeauCode,
  type AffectationOverrideMap,
  type CalqueSerre,
  type OccupationSerreVue,
  type SelectionSerre,
} from "./types";

export interface CompactMobileGridProps {
  occupation: OccupationSerreVue;
  calque: CalqueSerre;
  onCalqueChange?: (calque: CalqueSerre) => void;
  selected?: SelectionSerre;
  onSelect?: (selection: NonNullable<SelectionSerre>) => void;
  affectationsOverride?: AffectationOverrideMap;
}

const POSITIONS_DESC = [9, 8, 7, 6, 5, 4, 3, 2, 1] as const;

export function CompactMobileGrid({
  occupation,
  calque,
  onCalqueChange,
  selected = null,
  onSelect,
  affectationsOverride,
}: CompactMobileGridProps) {
  const phMesure = occupation.bassin.mesures.find((m) => m.parametre === "pH");
  const tempMesure = occupation.bassin.mesures.find(
    (m) => m.parametre === "température",
  );
  const no3Mesure = occupation.bassin.mesures.find(
    (m) => m.parametre === "NO3",
  );

  return (
    <div className="space-y-4">
      {/* Sélecteur de calque compact */}
      {onCalqueChange && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--color-border)] bg-white px-3 py-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-ink-muted)]">
            <Layers className="h-3.5 w-3.5 text-[var(--color-foret)]" />
            Calque
          </span>
          <div className="inline-flex gap-1 rounded-xl bg-[var(--color-surface)] p-1">
            {(
              [
                { id: "etats", label: "États" },
                { id: "places_libres", label: "Libres" },
                { id: "plan_ia", label: "Plan IA" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => onCalqueChange(opt.id)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                  calque === opt.id
                    ? opt.id === "plan_ia"
                      ? "bg-[var(--color-graine)] text-white"
                      : "bg-[var(--color-foret)] text-white"
                    : "text-[var(--color-ink-muted)]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Matrice 12 tours × 9 godets + seaux */}
      <div className="rounded-2xl border border-[var(--color-border)] bg-white p-3 shadow-xs">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-[var(--color-ink)]">
            Tours (T1–T12) · Godets G9 → G1 &amp; Seaux
          </h3>
          <span className="text-xs text-[var(--color-ink-muted)]">
            Taper une colonne pour inspecter
          </span>
        </div>

        <div className="overflow-x-auto pb-1">
          <div className="min-w-[440px]">
            {/* En-tête T1..T12 */}
            <div className="grid grid-cols-[28px_repeat(12,minmax(0,1fr))] gap-1 text-center">
              <div className="text-[10px] font-semibold text-[var(--color-ink-muted)]">
                Pos
              </div>
              {occupation.tours.map((tour) => {
                const isSelected =
                  selected?.type === "tour" && selected.id === tour.id;
                return (
                  <button
                    key={tour.id}
                    type="button"
                    onClick={() => onSelect?.({ type: "tour", id: tour.id })}
                    className={`rounded-md py-1 text-[11px] font-bold transition-colors ${
                      isSelected
                        ? "bg-[var(--color-foret)] text-white"
                        : "bg-[var(--color-foret-light)] text-[var(--color-foret)] hover:bg-[var(--color-foret)]/20"
                    }`}
                  >
                    {tour.numero}
                  </button>
                );
              })}
            </div>

            {/* 9 lignes de godets G9 → G1 */}
            <div className="mt-1 space-y-1">
              {POSITIONS_DESC.map((pos) => (
                <div
                  key={pos}
                  className="grid grid-cols-[28px_repeat(12,minmax(0,1fr))] items-center gap-1"
                >
                  <span className="text-center text-[10px] font-semibold text-[var(--color-ink-muted)]">
                    G{pos}
                  </span>
                  {occupation.tours.map((tour) => {
                    const godet = tour.godets.find((g) => g.position === pos);
                    const etat = godet?.plantActif?.etat ?? "libre";
                    const style = STYLES_ETATS_PLANT[etat];
                    const affs = godet
                      ? getAffectationsEmplacement(
                          godet.id,
                          godet.affectationsPlanValide,
                          affectationsOverride,
                        )
                      : [];

                    let bg = style.fond;
                    let border = style.couleur;
                    if (calque === "places_libres") {
                      bg = etat === "libre" ? "#DCFCE7" : "#E5EBE7";
                      border = etat === "libre" ? "#1F5E3B" : "#CBD5CE";
                    } else if (calque === "plan_ia") {
                      bg = affs.length > 0 ? "#F2EDFE" : "#F4F7F5";
                      border = affs.length > 0 ? "#8B5CF6" : "#CBD5CE";
                    }

                    return (
                      <button
                        key={`${tour.id}-${pos}`}
                        type="button"
                        title={
                          godet?.plantActif
                            ? `${tour.numero} G${pos} : ${godet.plantActif.varieteNom} (${style.label})`
                            : `${tour.numero} G${pos} : Libre`
                        }
                        aria-label={`${tour.numero} godet ${pos}`}
                        onClick={() =>
                          onSelect?.({ type: "tour", id: tour.id })
                        }
                        className="h-6 w-full rounded-md border transition-transform active:scale-95"
                        style={{ backgroundColor: bg, borderColor: border }}
                      />
                    );
                  })}
                </div>
              ))}
            </div>

            {/* Ligne Seaux S1..S12 */}
            <div className="mt-2 grid grid-cols-[28px_repeat(12,minmax(0,1fr))] items-center gap-1 border-t border-[var(--color-border)] pt-2">
              <span className="text-center text-[10px] font-bold text-[var(--color-bois)]">
                Seau
              </span>
              {occupation.tours.map((tour) => {
                const etatSeau = getEtatSyntheseSeau(tour.seau);
                const style = STYLES_ETATS_PLANT[etatSeau];
                const seauCode = getSeauCode(tour);
                return (
                  <button
                    key={`seau-${tour.id}`}
                    type="button"
                    onClick={() => onSelect?.({ type: "tour", id: tour.id })}
                    className="h-7 w-full rounded-md border text-[10px] font-bold"
                    style={{
                      backgroundColor: style.fond,
                      borderColor: style.couleur,
                      color: style.texte,
                    }}
                  >
                    {seauCode}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* 3 Bacs (B1–B3) */}
      <div className="space-y-2">
        <h3 className="text-sm font-semibold text-[var(--color-ink)]">
          Bacs de culture (100 × 40 cm)
        </h3>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {occupation.bacs.map((bac) => {
            const isSelected =
              selected?.type === "bac" && selected.id === bac.id;
            return (
              <button
                key={bac.id}
                type="button"
                onClick={() => onSelect?.({ type: "bac", id: bac.id })}
                className={`rounded-2xl border p-3 text-left transition-colors ${
                  isSelected
                    ? "border-[var(--color-foret)] bg-[var(--color-foret-light)]/50"
                    : "border-[var(--color-border)] bg-white hover:border-[var(--color-foret)]/50"
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-[var(--color-foret)]">
                    {bac.numero}
                  </span>
                  <span className="text-xs text-[var(--color-ink-muted)]">
                    {bac.zones.length} zone{bac.zones.length > 1 ? "s" : ""}
                  </span>
                </div>
                {bac.zones.length === 0 ? (
                  <p className="mt-2 rounded-lg border border-dashed border-[var(--color-border)] px-2 py-2 text-center text-xs text-[var(--color-ink-muted)]">
                    Aucune zone découpée
                  </p>
                ) : (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {bac.zones.map((zone) => {
                      const etat = getEtatSyntheseZone(zone);
                      const style = STYLES_ETATS_PLANT[etat];
                      return (
                        <span
                          key={zone.id}
                          className="rounded-lg border px-2 py-1 text-xs font-medium"
                          style={{
                            backgroundColor: style.fond,
                            borderColor: style.couleur,
                            color: style.texte,
                          }}
                        >
                          {zone.nom} ({zone.nbOccupants})
                        </span>
                      );
                    })}
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Bandeau Bassin 800 L */}
      <button
        type="button"
        onClick={() => onSelect?.({ type: "bassin" })}
        className={`flex w-full flex-wrap items-center justify-between gap-3 rounded-2xl border-2 px-4 py-3 text-left transition-colors ${
          selected?.type === "bassin"
            ? "border-[var(--color-foret)] bg-[var(--color-eau-light)]"
            : "border-[var(--color-bois)] bg-[var(--color-bois-light)]/60 hover:bg-[var(--color-eau-light)]/50"
        }`}
      >
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-eau)] text-white">
            <Droplets className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-bold text-[var(--color-ink)]">
              Bassin bois 800 L
            </p>
            <p className="text-xs text-[var(--color-ink-muted)]">
              pH {phMesure?.derniereMesure?.valeur ?? "—"} · NO₃{" "}
              {no3Mesure?.derniereMesure?.valeur ?? "—"} · T°{" "}
              {tempMesure?.derniereMesure
                ? `${tempMesure.derniereMesure.valeur} °C`
                : "—"}
            </p>
          </div>
        </div>
        <span className="text-xs font-semibold text-[var(--color-eau)]">
          Inspecter →
        </span>
      </button>
    </div>
  );
}
