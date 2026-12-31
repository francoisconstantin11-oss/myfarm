"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Flower2,
  Package,
  Scissors,
  ShoppingBasket,
  Sparkles,
  Sprout,
  Trash2,
  X,
} from "lucide-react";
import { TYPES_RECOLTE, type TypeRecolte } from "@/db/schema/00-enums";
import { TRANSITIONS_ETAT_PLANT } from "@/shared/domain/constants";
import {
  BadgeEtat,
  Button,
  apiFetch,
  formatDateFr,
  todayIsoClient,
  useToast,
} from "@/components/ui";
import {
  getAffectationsEmplacement,
  getSeauCode,
  type AffectationOverrideMap,
  type GroupeActifVue,
  type PlantActifVue,
  type TourOccupationVue,
} from "./types";

export interface TourElevationPanelProps {
  tour: TourOccupationVue;
  affectationsOverride?: AffectationOverrideMap;
  onMutated?: () => Promise<void> | void;
  onClose?: () => void;
}

interface QuickHarvestTarget {
  kind: "plant" | "groupe";
  id: number;
  nom: string;
  unite: string;
}

export function TourElevationPanel({
  tour,
  affectationsOverride,
  onMutated,
  onClose,
}: TourElevationPanelProps) {
  const toast = useToast();

  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [confirmArrachageId, setConfirmArrachageId] = useState<number | null>(
    null,
  );
  const [harvestTarget, setHarvestTarget] = useState<QuickHarvestTarget | null>(
    null,
  );
  const [harvestQty, setHarvestQty] = useState("");
  const [harvestType, setHarvestType] = useState<TypeRecolte>("successive");
  const [harvestArracher, setHarvestArracher] = useState(false);

  // Garantit l'ordre G9 → G1 (du haut vers le bas)
  const godetsOrdonnes = useMemo(
    () => [...tour.godets].sort((a, b) => b.position - a.position),
    [tour.godets],
  );

  const seauCode = getSeauCode(tour);

  const runAction = async (
    key: string,
    fn: () => Promise<void>,
    successMsg: string,
  ) => {
    setBusyKey(key);
    try {
      await fn();
      toast.success(successMsg);
      await onMutated?.();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Action impossible pour le moment.",
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handlePasserRecoltable = (plant: PlantActifVue) =>
    runAction(
      `recoltable-${plant.id}`,
      async () => {
        await apiFetch(`/api/plants/${plant.id}/etat`, {
          method: "POST",
          body: JSON.stringify({
            nouvelEtat: "récoltable",
            date: todayIsoClient(),
          }),
        });
      },
      `${plant.varieteNom} passé à l'état « récoltable ».`,
    );

  const handleProductionGraines = (plant: PlantActifVue) =>
    runAction(
      `graines-${plant.id}`,
      async () => {
        await apiFetch(`/api/plants/${plant.id}/production-graines`, {
          method: "POST",
          body: JSON.stringify({ date: todayIsoClient() }),
        });
      },
      `${plant.varieteNom} sélectionné pour la production de graines.`,
    );

  const handleArracher = (plant: PlantActifVue) =>
    runAction(
      `arracher-${plant.id}`,
      async () => {
        await apiFetch(`/api/plants/${plant.id}/arracher`, {
          method: "POST",
          body: JSON.stringify({ date: todayIsoClient() }),
        });
        setConfirmArrachageId(null);
      },
      `${plant.varieteNom} arraché — emplacement libéré.`,
    );

  const openHarvestForm = (target: QuickHarvestTarget) => {
    setHarvestTarget(target);
    setHarvestQty("");
    setHarvestType("successive");
    setHarvestArracher(false);
  };

  const handleSubmitHarvest = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!harvestTarget) return;
    const qte = Number(harvestQty.replace(",", "."));
    if (!Number.isFinite(qte) || qte <= 0) {
      toast.warning("Indique une quantité strictement positive.");
      return;
    }

    await runAction(
      `recolter-${harvestTarget.kind}-${harvestTarget.id}`,
      async () => {
        await apiFetch("/api/recoltes", {
          method: "POST",
          body: JSON.stringify({
            ...(harvestTarget.kind === "plant"
              ? { plantId: harvestTarget.id }
              : { groupeId: harvestTarget.id }),
            date: todayIsoClient(),
            quantite: qte,
            type: harvestType,
            arracherApres: harvestArracher,
          }),
        });
        setHarvestTarget(null);
      },
      `Récolte enregistrée (${qte} ${harvestTarget.unite}) sur ${harvestTarget.nom}.`,
    );
  };

  const renderPlantActions = (plant: PlantActifVue) => {
    const transitions = TRANSITIONS_ETAT_PLANT[plant.etat];
    const canRecoltable = transitions.includes("récoltable");
    const canProdGraines = transitions.includes("en production de graines");
    const canArracher = transitions.includes("arraché");
    const canRecolter =
      plant.etat === "en croissance" || plant.etat === "récoltable";
    const isConfirming = confirmArrachageId === plant.id;

    return (
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {canRecoltable && (
          <Button
            variant="primary"
            size="xs"
            loading={busyKey === `recoltable-${plant.id}`}
            onClick={() => void handlePasserRecoltable(plant)}
            icon={<Sprout className="h-3.5 w-3.5" />}
          >
            Passer récoltable
          </Button>
        )}

        {canRecolter && (
          <Button
            variant="amber"
            size="xs"
            onClick={() =>
              openHarvestForm({
                kind: "plant",
                id: plant.id,
                nom: plant.varieteNom,
                unite: plant.uniteRecolte,
              })
            }
            icon={<ShoppingBasket className="h-3.5 w-3.5" />}
          >
            Récolter
          </Button>
        )}

        {canProdGraines && (
          <Button
            variant="violet"
            size="xs"
            loading={busyKey === `graines-${plant.id}`}
            onClick={() => void handleProductionGraines(plant)}
            icon={<Flower2 className="h-3.5 w-3.5" />}
          >
            Prod. graines
          </Button>
        )}

        {plant.etat === "germé" && (
          <Link href={`/plants?plantId=${plant.id}`}>
            <Button
              variant="secondary"
              size="xs"
              icon={<ArrowRight className="h-3.5 w-3.5" />}
            >
              Repiquer
            </Button>
          </Link>
        )}

        {canArracher && !isConfirming && (
          <Button
            variant="ghost"
            size="xs"
            onClick={() => setConfirmArrachageId(plant.id)}
            icon={<Trash2 className="h-3.5 w-3.5 text-red-600" />}
            className="text-red-700 hover:bg-red-50 hover:text-red-800"
          >
            Arracher
          </Button>
        )}

        {isConfirming && (
          <div className="flex items-center gap-1.5 rounded-lg bg-red-50 px-2 py-1 text-xs">
            <span className="font-medium text-red-800">Confirmer ?</span>
            <Button
              variant="danger"
              size="xs"
              loading={busyKey === `arracher-${plant.id}`}
              onClick={() => void handleArracher(plant)}
            >
              Oui, arracher
            </Button>
            <Button
              variant="secondary"
              size="xs"
              onClick={() => setConfirmArrachageId(null)}
            >
              Annuler
            </Button>
          </div>
        )}
      </div>
    );
  };

  const renderGroupeCard = (groupe: GroupeActifVue) => (
    <div
      key={`groupe-${groupe.id}`}
      className="rounded-xl border border-[var(--color-border)] bg-white p-2.5"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-[var(--color-ink)]">
            {groupe.varieteNom}
            <span className="ml-1.5 text-xs font-normal text-[var(--color-ink-muted)]">
              (groupe · ~{groupe.nombreGraines} gr.)
            </span>
          </p>
          <p className="text-xs text-[var(--color-ink-muted)]">
            {groupe.cultureNom} · Semé le {formatDateFr(groupe.dateSemis)}
          </p>
        </div>
        <BadgeEtat etat={groupe.etat} size="xs" compact />
      </div>
      {(groupe.etat === "en croissance" || groupe.etat === "récoltable") && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          <Button
            variant="amber"
            size="xs"
            onClick={() =>
              openHarvestForm({
                kind: "groupe",
                id: groupe.id,
                nom: `${groupe.varieteNom} (groupe)`,
                unite: groupe.uniteRecolte,
              })
            }
            icon={<ShoppingBasket className="h-3.5 w-3.5" />}
          >
            Récolter
          </Button>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex flex-col gap-3">
      {/* En-tête de la tour */}
      <div className="flex items-start justify-between gap-2 border-b border-[var(--color-border)] pb-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-bold text-[var(--color-foret)]">
              Tour {tour.numero}
            </h2>
            <span className="rounded-full bg-[var(--color-foret-light)] px-2.5 py-0.5 text-xs font-semibold text-[var(--color-foret)]">
              {tour.nbGodetsOccupes} / {tour.nbGodetsTotal} godets
            </span>
          </div>
          <p className="mt-0.5 text-xs text-[var(--color-ink-muted)]">
            Élévation verticale du haut (G9) vers le bas (G1) + seau de base{" "}
            {seauCode}.
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le panneau tour"
            className="rounded-lg p-1.5 text-[var(--color-ink-muted)] hover:bg-[var(--color-foret-light)] hover:text-[var(--color-foret)]"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Formulaire inline de récolte rapide */}
      {harvestTarget && (
        <form
          onSubmit={handleSubmitHarvest}
          className="space-y-3 rounded-xl border border-[var(--color-ambre)]/50 bg-[var(--color-ambre-light)]/70 p-3"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-[#7C450B]">
              Récolte rapide — {harvestTarget.nom}
            </p>
            <button
              type="button"
              onClick={() => setHarvestTarget(null)}
              aria-label="Fermer le formulaire de récolte"
              className="text-xs font-semibold text-[#7C450B] hover:underline"
            >
              Annuler
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#7C450B]">
                Quantité ({harvestTarget.unite})
              </label>
              <input
                type="number"
                step="any"
                min="0.01"
                required
                value={harvestQty}
                onChange={(e) => setHarvestQty(e.target.value)}
                placeholder="Ex. 150"
                className="w-full rounded-lg border border-[var(--color-ambre)]/40 bg-white px-2.5 py-1.5 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-[#7C450B]">
                Type
              </label>
              <select
                value={harvestType}
                onChange={(e) => setHarvestType(e.target.value as TypeRecolte)}
                className="w-full rounded-lg border border-[var(--color-ambre)]/40 bg-white px-2.5 py-1.5 text-sm capitalize"
              >
                {TYPES_RECOLTE.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs text-[#7C450B]">
            <input
              type="checkbox"
              checked={harvestArracher}
              onChange={(e) => setHarvestArracher(e.target.checked)}
              className="h-3.5 w-3.5 accent-[var(--color-foret)]"
            />
            Arracher immédiatement après cette récolte
          </label>
          <div className="flex justify-end gap-2">
            <Button
              type="submit"
              variant="amber"
              size="xs"
              loading={
                busyKey === `recolter-${harvestTarget.kind}-${harvestTarget.id}`
              }
            >
              Valider la récolte
            </Button>
          </div>
        </form>
      )}

      {/* 9 Godets empilés G9 → G1 */}
      <ol aria-label={`Godets de la tour ${tour.numero}`} className="space-y-2">
        {godetsOrdonnes.map((godet) => {
          const plant = godet.plantActif;
          const affs = getAffectationsEmplacement(
            godet.id,
            godet.affectationsPlanValide,
            affectationsOverride,
          );
          const premiereAff = affs[0] ?? null;

          return (
            <li
              key={godet.id}
              data-testid={`godet-G${godet.position}`}
              className={`rounded-xl border p-2.5 transition-colors ${
                plant
                  ? "border-[var(--color-border)] bg-white"
                  : "border-dashed border-[var(--color-border)] bg-[var(--color-surface)]/70"
              }`}
            >
              <div className="flex items-start gap-2.5">
                <span className="flex h-7 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--color-foret-light)] text-xs font-bold text-[var(--color-foret)]">
                  G{godet.position}
                </span>

                <div className="min-w-0 flex-1">
                  {plant ? (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <Link
                          href={`/plants/detail?id=${plant.id}`}
                          className="truncate text-sm font-semibold text-[var(--color-ink)] hover:text-[var(--color-foret)] hover:underline"
                        >
                          {plant.varieteNom}
                        </Link>
                        <BadgeEtat etat={plant.etat} size="xs" compact />
                      </div>
                      <p className="mt-0.5 text-xs text-[var(--color-ink-muted)]">
                        {plant.cultureNom}
                        {plant.dateCibleRecolte
                          ? ` · Récolte cible : ${formatDateFr(plant.dateCibleRecolte)}`
                          : ""}
                      </p>
                      {renderPlantActions(plant)}
                    </>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <BadgeEtat etat="libre" size="xs" />
                        {premiereAff && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-graine-light)] px-2 py-0.5 text-[11px] font-medium text-[#5B21B6]">
                            <Sparkles className="h-3 w-3" aria-hidden="true" />
                            Plan IA : {premiereAff.varieteNom}
                          </span>
                        )}
                      </div>
                      <Link
                        href={`/plants?repiquerVers=${godet.id}`}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-foret)] hover:underline"
                      >
                        <Scissors className="h-3 w-3" aria-hidden="true" />
                        Repiquer ici
                      </Link>
                    </div>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ol>

      {/* Seau de base (S1–S12) */}
      {tour.seau && (
        <div
          data-testid={`seau-${seauCode}`}
          className="rounded-xl border-2 border-[var(--color-bois)]/60 bg-[var(--color-bois-light)]/50 p-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Package
                className="h-4 w-4 text-[var(--color-bois)]"
                aria-hidden="true"
              />
              <h3 className="text-sm font-bold text-[var(--color-ink)]">
                Seau {seauCode} (25 × 25 cm)
              </h3>
            </div>
            <Link
              href={`/plants/semis?mode=direct&emplacementId=${tour.seau.id}`}
              className="text-xs font-semibold text-[var(--color-foret)] hover:underline"
            >
              + Semis direct
            </Link>
          </div>

          {(() => {
            const seauAffs = getAffectationsEmplacement(
              tour.seau.id,
              tour.seau.affectationsPlanValide,
              affectationsOverride,
            );
            const firstAff = seauAffs[0] ?? null;
            return firstAff ? (
              <p className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-[var(--color-graine-light)] px-2 py-0.5 text-[11px] font-medium text-[#5B21B6]">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                Plan IA : {firstAff.varieteNom} ({formatDateFr(firstAff.dateDebut)} →{" "}
                {formatDateFr(firstAff.dateFin)})
              </p>
            ) : null;
          })()}

          {tour.seau.plantsActifs.length === 0 &&
          tour.seau.groupesActifs.length === 0 ? (
            <div className="mt-2 flex items-center justify-between gap-2">
              <BadgeEtat etat="libre" size="xs" />
              <Link
                href={`/plants?repiquerVers=${tour.seau.id}`}
                className="text-xs font-semibold text-[var(--color-foret)] hover:underline"
              >
                Repiquer dans le seau
              </Link>
            </div>
          ) : (
            <div className="mt-2 space-y-2">
              {tour.seau.plantsActifs.map((p) => (
                <div
                  key={p.id}
                  className="rounded-xl border border-[var(--color-border)] bg-white p-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Link
                      href={`/plants/detail?id=${p.id}`}
                      className="truncate text-sm font-semibold text-[var(--color-ink)] hover:text-[var(--color-foret)] hover:underline"
                    >
                      {p.varieteNom}
                    </Link>
                    <BadgeEtat etat={p.etat} size="xs" compact />
                  </div>
                  <p className="text-xs text-[var(--color-ink-muted)]">
                    {p.cultureNom}
                  </p>
                  {renderPlantActions(p)}
                </div>
              ))}
              {tour.seau.groupesActifs.map(renderGroupeCard)}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
