"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Edit3,
  Plus,
  Sparkles,
  Sprout,
  Trash2,
  X,
} from "lucide-react";
import {
  BadgeEtat,
  Button,
  EmptyState,
  apiFetch,
  formatDateFr,
  useToast,
} from "@/components/ui";
import {
  getAffectationsEmplacement,
  type AffectationOverrideMap,
  type BacOccupationVue,
  type ZoneBacOccupationVue,
} from "./types";

export interface BacZonesPanelProps {
  bac: BacOccupationVue;
  affectationsOverride?: AffectationOverrideMap;
  onMutated?: () => Promise<void> | void;
  onClose?: () => void;
}

export function BacZonesPanel({
  bac,
  affectationsOverride,
  onMutated,
  onClose,
}: BacZonesPanelProps) {
  const toast = useToast();

  const [newZoneName, setNewZoneName] = useState("");
  const [creating, setCreating] = useState(false);

  const [editingZoneId, setEditingZoneId] = useState<number | null>(null);
  const [editingName, setEditingName] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

  const handleCreateZone = async (event: React.FormEvent) => {
    event.preventDefault();
    const nom = newZoneName.trim();
    if (!nom) {
      toast.warning("Indique un nom pour la nouvelle zone de bac.");
      return;
    }
    setCreating(true);
    try {
      await apiFetch("/api/emplacements/zones", {
        method: "POST",
        body: JSON.stringify({ bacId: bac.id, nom }),
      });
      setNewZoneName("");
      toast.success(`Zone « ${nom} » ajoutée au bac ${bac.numero}.`);
      await onMutated?.();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Impossible de créer la zone.",
      );
    } finally {
      setCreating(false);
    }
  };

  const handleSaveRename = async (zone: ZoneBacOccupationVue) => {
    const nom = editingName.trim();
    if (!nom) {
      toast.warning("Le nom de la zone ne peut pas être vide.");
      return;
    }
    setBusyId(`rename-${zone.id}`);
    try {
      await apiFetch("/api/emplacements/zones", {
        method: "PATCH",
        body: JSON.stringify({ zoneId: zone.id, nom }),
      });
      setEditingZoneId(null);
      toast.success(`Zone renommée en « ${nom} ».`);
      await onMutated?.();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Impossible de renommer la zone.",
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleMoveZone = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= bac.zones.length) return;
    const ids = bac.zones.map((z) => z.id);
    const current = ids[index];
    const swap = ids[targetIdx];
    if (current === undefined || swap === undefined) return;
    ids[index] = swap;
    ids[targetIdx] = current;

    setBusyId(`move-${current}`);
    try {
      await apiFetch("/api/emplacements/zones", {
        method: "PATCH",
        body: JSON.stringify({ bacId: bac.id, zoneIds: ids }),
      });
      await onMutated?.();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Impossible de réordonner les zones.",
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteZone = async (zone: ZoneBacOccupationVue) => {
    setBusyId(`delete-${zone.id}`);
    try {
      await apiFetch(`/api/emplacements/zones?zoneId=${zone.id}`, {
        method: "DELETE",
      });
      toast.success(`Zone « ${zone.nom} » supprimée.`);
      await onMutated?.();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Impossible de supprimer cette zone (vérifie qu'elle est libre).",
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-2 border-b border-[var(--color-border)] pb-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-bold text-[var(--color-foret)]">
              Bac {bac.numero}
            </h2>
            <span className="rounded-full bg-[var(--color-foret-light)] px-2.5 py-0.5 text-xs font-semibold text-[var(--color-foret)]">
              100 × 40 cm · {bac.zones.length} zone
              {bac.zones.length > 1 ? "s" : ""}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-[var(--color-ink-muted)]">
            Zones dynamiques ordonnées (nom + ordre, sans géométrie fixe).
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le panneau bac"
            className="rounded-lg p-1.5 text-[var(--color-ink-muted)] hover:bg-[var(--color-foret-light)] hover:text-[var(--color-foret)]"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Liste des zones ordonnées */}
      {bac.zones.length === 0 ? (
        <EmptyState
          title="Aucune zone découpée dans ce bac"
          description="Crée librement des zones ci-dessous (ex. Zone Ouest, Zone Est, Radis, Mâche…) pour semer ou repiquer."
        />
      ) : (
        <ol className="space-y-2.5">
          {bac.zones.map((zone, idx) => {
            const isEditing = editingZoneId === zone.id;
            const affs = getAffectationsEmplacement(
              zone.id,
              zone.affectationsPlanValide,
              affectationsOverride,
            );
            const firstAff = affs[0] ?? null;

            return (
              <li
                key={zone.id}
                className="rounded-xl border border-[var(--color-border)] bg-white p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex min-w-0 flex-1 items-center gap-2">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[var(--color-foret-light)] text-xs font-bold text-[var(--color-foret)]">
                      {idx + 1}
                    </span>

                    {isEditing ? (
                      <div className="flex flex-1 items-center gap-1.5">
                        <input
                          type="text"
                          value={editingName}
                          onChange={(e) => setEditingName(e.target.value)}
                          aria-label="Nouveau nom de la zone"
                          className="min-w-0 flex-1 rounded-lg border border-[var(--color-foret)] px-2 py-1 text-sm"
                        />
                        <Button
                          variant="primary"
                          size="xs"
                          loading={busyId === `rename-${zone.id}`}
                          onClick={() => void handleSaveRename(zone)}
                          icon={<Check className="h-3.5 w-3.5" />}
                        >
                          OK
                        </Button>
                        <Button
                          variant="ghost"
                          size="xs"
                          onClick={() => setEditingZoneId(null)}
                        >
                          Annuler
                        </Button>
                      </div>
                    ) : (
                      <h3 className="truncate text-sm font-semibold text-[var(--color-ink)]">
                        {zone.nom}
                      </h3>
                    )}
                  </div>

                  {!isEditing && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0 || busyId !== null}
                        onClick={() => void handleMoveZone(idx, -1)}
                        aria-label={`Monter ${zone.nom}`}
                        className="rounded-lg p-1 text-[var(--color-ink-muted)] hover:bg-[var(--color-foret-light)] disabled:opacity-35"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={
                          idx === bac.zones.length - 1 || busyId !== null
                        }
                        onClick={() => void handleMoveZone(idx, 1)}
                        aria-label={`Descendre ${zone.nom}`}
                        className="rounded-lg p-1 text-[var(--color-ink-muted)] hover:bg-[var(--color-foret-light)] disabled:opacity-35"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingZoneId(zone.id);
                          setEditingName(zone.nom);
                        }}
                        aria-label={`Renommer ${zone.nom}`}
                        className="rounded-lg p-1 text-[var(--color-ink-muted)] hover:bg-[var(--color-foret-light)] hover:text-[var(--color-foret)]"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={zone.nbOccupants > 0 || busyId !== null}
                        title={
                          zone.nbOccupants > 0
                            ? "Impossible de supprimer une zone occupée"
                            : "Supprimer cette zone"
                        }
                        onClick={() => void handleDeleteZone(zone)}
                        aria-label={`Supprimer ${zone.nom}`}
                        className="rounded-lg p-1 text-red-600 hover:bg-red-50 disabled:opacity-35"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Affectation Plan IA */}
                {firstAff && (
                  <p className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-[var(--color-graine-light)] px-2 py-0.5 text-[11px] font-medium text-[#5B21B6]">
                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                    Plan IA : {firstAff.varieteNom} (
                    {formatDateFr(firstAff.dateDebut)} →{" "}
                    {formatDateFr(firstAff.dateFin)})
                  </p>
                )}

                {/* Occupants actuels (plants + groupes) */}
                {zone.nbOccupants === 0 ? (
                  <div className="mt-2 flex items-center justify-between">
                    <BadgeEtat etat="libre" size="xs" />
                    <Link
                      href={`/plants/semis?mode=direct&emplacementId=${zone.id}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-foret)] hover:underline"
                    >
                      <Sprout className="h-3.5 w-3.5" aria-hidden="true" />
                      Semis direct
                    </Link>
                  </div>
                ) : (
                  <div className="mt-2 space-y-1.5">
                    {zone.plantsActifs.map((p) => (
                      <div
                        key={`p-${p.id}`}
                        className="flex items-center justify-between gap-2 rounded-lg bg-[var(--color-surface)] px-2.5 py-1.5 text-xs"
                      >
                        <Link
                          href={`/plants/detail?id=${p.id}`}
                          className="truncate font-medium text-[var(--color-ink)] hover:text-[var(--color-foret)] hover:underline"
                        >
                          {p.varieteNom} ({p.cultureNom})
                        </Link>
                        <BadgeEtat etat={p.etat} size="xs" compact />
                      </div>
                    ))}
                    {zone.groupesActifs.map((g) => (
                      <div
                        key={`g-${g.id}`}
                        className="flex items-center justify-between gap-2 rounded-lg bg-[var(--color-surface)] px-2.5 py-1.5 text-xs"
                      >
                        <span className="truncate font-medium text-[var(--color-ink)]">
                          {g.varieteNom}{" "}
                          <span className="text-[var(--color-ink-muted)]">
                            (semis direct · ~{g.nombreGraines} gr.)
                          </span>
                        </span>
                        <BadgeEtat etat={g.etat} size="xs" compact />
                      </div>
                    ))}
                    <div className="pt-1 text-right">
                      <Link
                        href={`/plants/semis?mode=direct&emplacementId=${zone.id}`}
                        className="text-xs font-semibold text-[var(--color-foret)] hover:underline"
                      >
                        + Semis direct dans cette zone
                      </Link>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}

      {/* Formulaire d'ajout / découpage de zone */}
      <form
        onSubmit={handleCreateZone}
        className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3"
      >
        <label
          htmlFor={`new-zone-${bac.id}`}
          className="mb-1.5 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
        >
          Ajouter / découper une zone
        </label>
        <div className="flex gap-2">
          <input
            id={`new-zone-${bac.id}`}
            type="text"
            placeholder="Ex. : Zone Centre, Radis…"
            value={newZoneName}
            onChange={(e) => setNewZoneName(e.target.value)}
            className="min-w-0 flex-1 rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm focus:border-[var(--color-foret)] focus:outline-none"
          />
          <Button
            type="submit"
            variant="primary"
            size="sm"
            loading={creating}
            icon={<Plus className="h-4 w-4" />}
          >
            Ajouter
          </Button>
        </div>
      </form>
    </div>
  );
}
