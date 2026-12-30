"use client";

import React from "react";
import { Plus, RotateCw, Trash2 } from "lucide-react";
import type { PlageDeMois } from "@/db/schema/00-enums";
import { Button } from "@/components/ui";

export const MOIS_COURTS = [
  "Jan",
  "Fév",
  "Mar",
  "Avr",
  "Mai",
  "Juin",
  "Juil",
  "Août",
  "Sep",
  "Oct",
  "Nov",
  "Déc",
] as const;

export const MOIS_LONGS = [
  "Janvier",
  "Février",
  "Mars",
  "Avril",
  "Mai",
  "Juin",
  "Juillet",
  "Août",
  "Septembre",
  "Octobre",
  "Novembre",
  "Décembre",
] as const;

export function estMoisDansPlage(mois: number, plage: PlageDeMois): boolean {
  if (plage.debut_mois <= plage.fin_mois) {
    return mois >= plage.debut_mois && mois <= plage.fin_mois;
  }
  // Retour sur l'année (ex. oct. (10) → mars (3))
  return mois >= plage.debut_mois || mois <= plage.fin_mois;
}

export function estMoisActif(mois: number, plages: readonly PlageDeMois[]): boolean {
  return plages.some((p) => estMoisDansPlage(mois, p));
}

export function estRetourSurAnnee(plage: PlageDeMois): boolean {
  return plage.fin_mois < plage.debut_mois;
}

export function formaterPlageMois(plage: PlageDeMois): string {
  const debut = MOIS_COURTS[plage.debut_mois - 1] ?? String(plage.debut_mois);
  const fin = MOIS_COURTS[plage.fin_mois - 1] ?? String(plage.fin_mois);
  if (plage.debut_mois === plage.fin_mois) {
    return debut;
  }
  return `${debut} → ${fin}`;
}

export type PlageAccent = "foret" | "pousse" | "ambre" | "violet";

const ACCENT_ACTIVE_CLASSES: Record<PlageAccent, string> = {
  foret: "bg-[var(--color-foret)] text-white border-[var(--color-foret)]",
  pousse: "bg-[var(--color-pousse)] text-white border-[var(--color-pousse)]",
  ambre: "bg-[var(--color-ambre)] text-white border-[var(--color-ambre)]",
  violet: "bg-[var(--color-graine)] text-white border-[var(--color-graine)]",
};

const ACCENT_CHIP_CLASSES: Record<PlageAccent, string> = {
  foret: "bg-[var(--color-foret-light)] text-[var(--color-foret-dark)]",
  pousse: "bg-[var(--color-pousse-light)] text-[#245B1D]",
  ambre: "bg-[var(--color-ambre-light)] text-[#8A4F10]",
  violet: "bg-[var(--color-graine-light)] text-[#5B21B6]",
};

export interface PlageMoisPreviewProps {
  plages: readonly PlageDeMois[] | null | undefined;
  accent?: PlageAccent;
  label?: string;
  compact?: boolean;
}

/**
 * Aperçu visuel en lecture seule sur les 12 mois de l'année (gère le retour sur l'année).
 */
export function PlageMoisPreview({
  plages,
  accent = "pousse",
  label,
  compact = false,
}: PlageMoisPreviewProps) {
  const liste = plages ?? [];
  const hasAny = liste.length > 0;

  return (
    <div className="space-y-1">
      {label && (
        <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
          <span className="font-semibold text-[var(--color-ink-muted)]">
            {label}
          </span>
          {hasAny ? (
            <span className="flex flex-wrap items-center gap-1">
              {liste.map((p, idx) => (
                <span
                  key={`${p.debut_mois}-${p.fin_mois}-${idx}`}
                  className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${ACCENT_CHIP_CLASSES[accent]}`}
                >
                  {formaterPlageMois(p)}
                  {estRetourSurAnnee(p) && (
                    <RotateCw
                      className="h-2.5 w-2.5"
                      aria-label="Retour sur l'année"
                    />
                  )}
                </span>
              ))}
            </span>
          ) : (
            <span className="text-[11px] text-[var(--color-ink-muted)] italic">
              Non renseignée
            </span>
          )}
        </div>
      )}

      <div
        className="grid grid-cols-12 gap-0.5"
        role="img"
        aria-label={
          hasAny
            ? `${label ? `${label} : ` : ""}${liste.map(formaterPlageMois).join(", ")}`
            : `${label ? `${label} : ` : ""}Aucune plage définie`
        }
      >
        {MOIS_COURTS.map((moisNom, index) => {
          const moisNum = index + 1;
          const actif = estMoisActif(moisNum, liste);
          return (
            <div
              key={moisNom}
              title={`${MOIS_LONGS[index]}${actif ? " (actif)" : ""}`}
              className={`flex items-center justify-center rounded border text-center font-semibold transition-colors ${
                compact ? "h-5 text-[9px]" : "h-6 text-[10px]"
              } ${
                actif
                  ? ACCENT_ACTIVE_CLASSES[accent]
                  : "border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-ink-muted)]/70"
              }`}
            >
              {compact ? moisNom.charAt(0) : moisNom.slice(0, 3)}
            </div>
          );
        })}
      </div>
    </div>
  );
}

export interface PlageMoisEditorProps {
  label: string;
  value: PlageDeMois[];
  onChange: (next: PlageDeMois[]) => void;
  accent?: PlageAccent;
  helperText?: string;
}

export function PlageMoisEditor({
  label,
  value,
  onChange,
  accent = "pousse",
  helperText,
}: PlageMoisEditorProps) {
  const ajouterPlage = () => {
    onChange([...value, { debut_mois: 3, fin_mois: 6 }]);
  };

  const modifierPlage = (
    index: number,
    champ: "debut_mois" | "fin_mois",
    mois: number,
  ) => {
    const next = value.map((plage, idx) =>
      idx === index ? { ...plage, [champ]: mois } : plage,
    );
    onChange(next);
  };

  const supprimerPlage = (index: number) => {
    onChange(value.filter((_, idx) => idx !== index));
  };

  return (
    <div className="space-y-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]/70 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-[var(--color-ink)]">
            {label}
          </p>
          {helperText && (
            <p className="text-xs text-[var(--color-ink-muted)]">{helperText}</p>
          )}
        </div>
        <Button
          variant="secondary"
          size="xs"
          icon={<Plus className="h-3.5 w-3.5" />}
          onClick={ajouterPlage}
        >
          Ajouter une plage
        </Button>
      </div>

      {/* Aperçu visuel 12 mois */}
      <PlageMoisPreview plages={value} accent={accent} />

      {/* Liste des plages éditables */}
      {value.length === 0 ? (
        <p className="rounded-lg border border-dashed border-[var(--color-border)] bg-white px-3 py-2 text-xs text-[var(--color-ink-muted)]">
          Aucune plage définie. Cliquez sur « Ajouter une plage » (ex. mars →
          juin, ou oct. → mars pour un retour sur l&apos;année).
        </p>
      ) : (
        <div className="space-y-2">
          {value.map((plage, index) => {
            const retour = estRetourSurAnnee(plage);
            return (
              <div
                key={index}
                className="flex flex-wrap items-center gap-2 rounded-lg border border-[var(--color-border)] bg-white px-2.5 py-2"
              >
                <div className="flex flex-1 flex-wrap items-center gap-2">
                  <label className="flex items-center gap-1.5 text-xs font-medium text-[var(--color-ink-muted)]">
                    <span>De</span>
                    <select
                      aria-label={`${label} — mois de début plage ${index + 1}`}
                      value={plage.debut_mois}
                      onChange={(e) =>
                        modifierPlage(index, "debut_mois", Number(e.target.value))
                      }
                      className="rounded-lg border border-[var(--color-border)] bg-white px-2 py-1 text-xs font-semibold text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
                    >
                      {MOIS_LONGS.map((moisNom, i) => (
                        <option key={moisNom} value={i + 1}>
                          {moisNom}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex items-center gap-1.5 text-xs font-medium text-[var(--color-ink-muted)]">
                    <span>à</span>
                    <select
                      aria-label={`${label} — mois de fin plage ${index + 1}`}
                      value={plage.fin_mois}
                      onChange={(e) =>
                        modifierPlage(index, "fin_mois", Number(e.target.value))
                      }
                      className="rounded-lg border border-[var(--color-border)] bg-white px-2 py-1 text-xs font-semibold text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
                    >
                      {MOIS_LONGS.map((moisNom, i) => (
                        <option key={moisNom} value={i + 1}>
                          {moisNom}
                        </option>
                      ))}
                    </select>
                  </label>

                  {retour && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-eau-light)] px-2 py-0.5 text-[11px] font-semibold text-[var(--color-eau)]">
                      <RotateCw className="h-3 w-3" aria-hidden="true" />
                      Retour sur l&apos;année
                    </span>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => supprimerPlage(index)}
                  aria-label={`Supprimer la plage ${index + 1}`}
                  className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--color-ink-muted)] transition-colors hover:bg-red-50 hover:text-red-600"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
