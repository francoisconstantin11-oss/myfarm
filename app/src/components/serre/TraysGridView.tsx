"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowLeftRight,
  Check,
  CheckCircle2,
  Home,
  Moon,
  Sparkles,
  Sprout,
  Sun,
  Trash2,
  Warehouse,
} from "lucide-react";
import {
  EXPOSITIONS,
  LIEUX,
  type Exposition,
  type Lieu,
} from "@/db/schema/00-enums";
import { STYLES_ETATS_PLANT } from "@/shared/domain/constants";
import {
  BadgeEtat,
  Button,
  Card,
  EmptyState,
  Modal,
  apiFetch,
  formatDateFr,
  todayIsoClient,
  useToast,
} from "@/components/ui";
import type { AlveoleOccupationVue, PlateauOccupationVue } from "./types";

export interface TraysGridViewProps {
  plateaux: readonly PlateauOccupationVue[];
  onMutated?: () => Promise<void> | void;
}

function getLabelLieu(lieu: Lieu): string {
  return lieu === "maison" ? "Maison" : "Serre";
}

function getLabelExposition(expo: Exposition): string {
  return expo === "lumière" ? "Lumière" : "Noir";
}

function abbreviateVariete(name: string): string {
  const words = name.trim().split(/\s+/);
  if (words.length >= 2 && words[0] && words[1]) {
    return `${words[0].slice(0, 3)}. ${words[1].slice(0, 3)}.`;
  }
  return name.slice(0, 8);
}

export function TraysGridView({ plateaux, onMutated }: TraysGridViewProps) {
  const toast = useToast();

  const [selectedPlateauId, setSelectedPlateauId] = useState<number>(
    () => plateaux[0]?.id ?? 0,
  );
  const [selectedAlveoleId, setSelectedAlveoleId] = useState<number | null>(
    null,
  );

  // État local pour ajuster lieu / exposition avant validation placement
  const activePlateau = useMemo(
    () =>
      plateaux.find((p) => p.id === selectedPlateauId) ?? plateaux[0] ?? null,
    [plateaux, selectedPlateauId],
  );

  const [lieuEdit, setLieuEdit] = useState<Lieu>("serre");
  const [expoEdit, setExpoEdit] = useState<Exposition>("noir");
  const [busyKey, setBusyKey] = useState<string | null>(null);

  // Modale Déplacement entre plateaux (F-PL-11)
  const [deplacerAlveoleSource, setDeplacerAlveoleSource] =
    useState<AlveoleOccupationVue | null>(null);
  const [deplacerPlateauId, setDeplacerPlateauId] = useState<number>(0);
  const [deplacerAlveoleDestId, setDeplacerAlveoleDestId] = useState<
    number | null
  >(null);
  const [deplacerDate, setDeplacerDate] = useState<string>(todayIsoClient);
  const [deplacerSubmitting, setDeplacerSubmitting] = useState(false);

  const activeDeplacerPlateau = useMemo(
    () =>
      plateaux.find((p) => p.id === deplacerPlateauId) ??
      activePlateau ??
      plateaux[0] ??
      null,
    [plateaux, deplacerPlateauId, activePlateau],
  );

  const alveolesDeplacerDest = useMemo<AlveoleOccupationVue[]>(() => {
    if (!activeDeplacerPlateau) return [];
    return [...activeDeplacerPlateau.alveoles].sort(
      (a, b) => a.position - b.position,
    );
  }, [activeDeplacerPlateau]);

  const ouvrirDeplacerModal = (alv: AlveoleOccupationVue) => {
    setDeplacerAlveoleSource(alv);
    setDeplacerAlveoleDestId(null);
    setDeplacerDate(todayIsoClient());
    setDeplacerPlateauId(activePlateau?.id ?? plateaux[0]?.id ?? 0);
  };

  const handleConfirmerDeplacement = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!deplacerAlveoleSource?.plantActif || !deplacerAlveoleDestId) {
      toast.warning("Sélectionne une alvéole libre sur le plateau de destination.");
      return;
    }
    setDeplacerSubmitting(true);
    try {
      const res = await apiFetch<{ plateauOrigineLibere?: boolean }>(
        `/api/plants/${deplacerAlveoleSource.plantActif.id}/deplacer-plateau`,
        {
          method: "POST",
          body: JSON.stringify({
            alveoleDestinationId: deplacerAlveoleDestId,
            date: deplacerDate,
          }),
        },
      );
      toast.success(
        res.plateauOrigineLibere
          ? `${deplacerAlveoleSource.plantActif.varieteNom} déplacé vers ${activeDeplacerPlateau?.numero ?? "le nouveau plateau"} ! ${activePlateau?.numero ?? "Le plateau d'origine"} est désormais libre.`
          : `${deplacerAlveoleSource.plantActif.varieteNom} déplacé vers ${activeDeplacerPlateau?.numero ?? "le nouveau plateau"}.`,
      );
      setDeplacerAlveoleSource(null);
      setDeplacerAlveoleDestId(null);
      await onMutated?.();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Impossible de déplacer ce plant vers un autre plateau.",
      );
    } finally {
      setDeplacerSubmitting(false);
    }
  };

  useEffect(() => {
    if (!activePlateau) return;
    const courant = activePlateau.placementCourant;
    setLieuEdit(courant?.lieu ?? activePlateau.suggestionPlacement.lieu);
    setExpoEdit(
      courant?.exposition ?? activePlateau.suggestionPlacement.exposition,
    );
  }, [activePlateau]);

  const alveolesOrdonnees = useMemo<AlveoleOccupationVue[]>(() => {
    if (!activePlateau) return [];
    return [...activePlateau.alveoles].sort((a, b) => a.position - b.position);
  }, [activePlateau]);

  const selectedAlveole = useMemo(
    () =>
      alveolesOrdonnees.find((a) => a.id === selectedAlveoleId) ??
      alveolesOrdonnees.find((a) => a.plantActif !== null) ??
      alveolesOrdonnees[0] ??
      null,
    [alveolesOrdonnees, selectedAlveoleId],
  );

  const handleValiderPlacement = async () => {
    if (!activePlateau) return;
    setBusyKey(`placement-${activePlateau.id}`);
    try {
      if (activePlateau.placementCourant) {
        await apiFetch(`/api/plateaux/${activePlateau.id}/placement`, {
          method: "PATCH",
          body: JSON.stringify({
            placementId: activePlateau.placementCourant.id,
            lieu: lieuEdit,
            exposition: expoEdit,
            date: todayIsoClient(),
          }),
        });
      } else {
        await apiFetch(`/api/plateaux/${activePlateau.id}/placement`, {
          method: "POST",
          body: JSON.stringify({
            lieu: lieuEdit,
            exposition: expoEdit,
            statut: "validé",
            date: todayIsoClient(),
          }),
        });
      }
      toast.success(
        `Placement du plateau ${activePlateau.numero} validé (${getLabelLieu(lieuEdit)} · ${getLabelExposition(expoEdit)}).`,
      );
      await onMutated?.();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Impossible de valider le placement.",
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleGermination = async (plantId: number, varieteNom: string) => {
    setBusyKey(`germer-${plantId}`);
    try {
      await apiFetch(`/api/plants/${plantId}/germination`, {
        method: "POST",
        body: JSON.stringify({ date: todayIsoClient() }),
      });
      toast.success(`Germination enregistrée pour ${varieteNom}.`);
      await onMutated?.();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Impossible d'enregistrer la germination.",
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleArracher = async (plantId: number, varieteNom: string) => {
    setBusyKey(`arracher-${plantId}`);
    try {
      await apiFetch(`/api/plants/${plantId}/arracher`, {
        method: "POST",
        body: JSON.stringify({ date: todayIsoClient() }),
      });
      toast.success(`${varieteNom} retiré du plateau.`);
      await onMutated?.();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Impossible d'arracher ce plant.",
      );
    } finally {
      setBusyKey(null);
    }
  };

  if (plateaux.length === 0) {
    return (
      <EmptyState
        title="Aucun plateau de semis configuré"
        description="Ajoute des plateaux de semis depuis les réglages de structure."
      />
    );
  }

  return (
    <div className="space-y-5">
      {/* Bandeau de sélection des plateaux (P1–P8, extensible) */}
      <div
        role="tablist"
        aria-label="Liste des plateaux de semis"
        className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 xl:grid-cols-8"
      >
        {plateaux.map((plateau) => {
          const isSelected = activePlateau?.id === plateau.id;
          const lieu =
            plateau.placementCourant?.lieu ?? plateau.suggestionPlacement.lieu;
          const expo =
            plateau.placementCourant?.exposition ??
            plateau.suggestionPlacement.exposition;
          const statutPlacement =
            plateau.placementCourant?.statut ?? "suggéré";
          const occupe = plateau.statut === "occupé";

          return (
            <button
              key={plateau.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              data-testid={`plateau-card-${plateau.numero}`}
              onClick={() => {
                setSelectedPlateauId(plateau.id);
                setSelectedAlveoleId(null);
              }}
              className={`flex flex-col gap-1.5 rounded-2xl border p-3 text-left transition-all ${
                isSelected
                  ? "border-[var(--color-foret)] bg-[var(--color-foret-light)]/70 ring-2 ring-[var(--color-foret)]/25"
                  : "border-[var(--color-border)] bg-white hover:border-[var(--color-foret)]/50"
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-base font-bold text-[var(--color-ink)]">
                  {plateau.numero}
                </span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                    occupe
                      ? "bg-[var(--color-pousse-light)] text-[var(--color-foret)]"
                      : "bg-[var(--color-etat-libre)] text-[var(--color-ink-muted)]"
                  }`}
                >
                  {plateau.statut}
                </span>
              </div>

              <div className="text-xs font-medium text-[var(--color-ink-muted)]">
                {plateau.nbAlveolesOccupees} / {plateau.nbAlveolesTotal || 24}{" "}
                alvéoles
              </div>

              <div className="flex flex-wrap gap-1 pt-0.5 text-[10px] font-semibold">
                <span className="inline-flex items-center gap-0.5 rounded-md bg-white px-1.5 py-0.5 text-[var(--color-ink)] ring-1 ring-[var(--color-border)]">
                  {lieu === "maison" ? (
                    <Home className="h-2.5 w-2.5 text-[var(--color-bois)]" />
                  ) : (
                    <Warehouse className="h-2.5 w-2.5 text-[var(--color-foret)]" />
                  )}
                  {getLabelLieu(lieu)}
                </span>
                <span className="inline-flex items-center gap-0.5 rounded-md bg-white px-1.5 py-0.5 text-[var(--color-ink)] ring-1 ring-[var(--color-border)]">
                  {expo === "lumière" ? (
                    <Sun className="h-2.5 w-2.5 text-[var(--color-ambre)]" />
                  ) : (
                    <Moon className="h-2.5 w-2.5 text-slate-600" />
                  )}
                  {getLabelExposition(expo)}
                </span>
              </div>

              <span
                className={`inline-flex w-fit items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                  statutPlacement === "validé"
                    ? "bg-[var(--color-foret-light)] text-[var(--color-foret)]"
                    : "bg-[var(--color-ambre-light)] text-[#8A4F10]"
                }`}
              >
                {statutPlacement === "validé" ? "Validé" : "Suggéré"}
              </span>
            </button>
          );
        })}
      </div>

      {activePlateau && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Colonne gauche : Grille 6 × 4 = 24 alvéoles */}
          <Card className="lg:col-span-7">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-[var(--color-foret)]">
                  Plateau {activePlateau.numero} — Grille 6 × 4 (24 alvéoles)
                </h2>
                <p className="text-xs text-[var(--color-ink-muted)]">
                  {activePlateau.nbAlveolesOccupees} alvéole(s) occupée(s) ·
                  Clique sur une alvéole pour voir le détail ou agir.
                </p>
              </div>
              <Link
                href={`/plants/semis?mode=plateau&plateauId=${activePlateau.id}`}
              >
                <Button
                  variant="primary"
                  size="sm"
                  icon={<Sprout className="h-4 w-4" />}
                >
                  Semer sur {activePlateau.numero}
                </Button>
              </Link>
            </div>

            <div
              data-testid={`grille-plateau-${activePlateau.numero}`}
              className="grid grid-cols-6 gap-2"
            >
              {alveolesOrdonnees.map((alveole) => {
                const plant = alveole.plantActif;
                const etat = plant?.etat ?? "libre";
                const style = STYLES_ETATS_PLANT[etat];
                const isSelected = selectedAlveole?.id === alveole.id;

                return (
                  <button
                    key={alveole.id}
                    type="button"
                    data-testid={`alveole-${alveole.position}`}
                    aria-label={`Alvéole ${alveole.position} — ${
                      plant ? `${plant.varieteNom} (${style.label})` : "Libre"
                    }`}
                    onClick={() => setSelectedAlveoleId(alveole.id)}
                    className={`flex min-h-[64px] flex-col items-center justify-between rounded-xl border-2 p-1.5 text-center transition-all sm:min-h-[72px] ${
                      isSelected
                        ? "scale-[1.02] ring-2 ring-[var(--color-foret)] ring-offset-1"
                        : "hover:opacity-90"
                    }`}
                    style={{
                      backgroundColor: style.fond,
                      borderColor: isSelected ? "#1F5E3B" : style.couleur,
                      color: style.texte,
                    }}
                  >
                    <span className="self-start text-[10px] font-bold opacity-80">
                      A{alveole.position}
                    </span>
                    <span className="line-clamp-2 text-[11px] font-semibold leading-tight">
                      {plant ? abbreviateVariete(plant.varieteNom) : "Libre"}
                    </span>
                    <span
                      className="h-1.5 w-6 rounded-full"
                      style={{ backgroundColor: style.couleur }}
                    />
                  </button>
                );
              })}
            </div>
          </Card>

          {/* Colonne droite : Placement F-EM-03 + Détail de l'alvéole sélectionnée */}
          <div className="space-y-4 lg:col-span-5">
            {/* Carte Placement du plateau (F-EM-03) */}
            <Card>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-[var(--color-ink)]">
                    Placement du plateau {activePlateau.numero}
                  </h3>
                  <p className="mt-0.5 text-xs text-[var(--color-ink-muted)]">
                    Suggéré automatiquement selon les variétés et la saison.
                  </p>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    activePlateau.placementCourant?.statut === "validé"
                      ? "bg-[var(--color-foret-light)] text-[var(--color-foret)]"
                      : "bg-[var(--color-ambre-light)] text-[#8A4F10]"
                  }`}
                >
                  {activePlateau.placementCourant?.statut === "validé"
                    ? "Validé"
                    : "Suggéré"}
                </span>
              </div>

              <div className="mt-3 rounded-xl border border-[var(--color-eau)]/30 bg-[var(--color-eau-light)]/60 p-3 text-xs text-[#145D73]">
                <div className="flex items-center gap-1.5 font-semibold">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    Suggestion :{" "}
                    {getLabelLieu(activePlateau.suggestionPlacement.lieu)} ·{" "}
                    {getLabelExposition(
                      activePlateau.suggestionPlacement.exposition,
                    )}
                  </span>
                </div>
                <p className="mt-1 leading-relaxed">
                  {activePlateau.suggestionPlacement.motif}
                </p>
              </div>

              <div className="mt-3 grid grid-cols-2 gap-2.5">
                <div>
                  <span className="mb-1 block text-[11px] font-semibold text-[var(--color-ink-muted)] uppercase">
                    Lieu
                  </span>
                  <div className="grid grid-cols-2 gap-1">
                    {LIEUX.map((l) => (
                      <button
                        key={l}
                        type="button"
                        onClick={() => setLieuEdit(l)}
                        className={`rounded-lg border px-2 py-1.5 text-xs font-semibold transition-colors ${
                          lieuEdit === l
                            ? "border-[var(--color-foret)] bg-[var(--color-foret)] text-white"
                            : "border-[var(--color-border)] bg-white text-[var(--color-ink)]"
                        }`}
                      >
                        {getLabelLieu(l)}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <span className="mb-1 block text-[11px] font-semibold text-[var(--color-ink-muted)] uppercase">
                    Exposition
                  </span>
                  <div className="grid grid-cols-2 gap-1">
                    {EXPOSITIONS.map((e) => (
                      <button
                        key={e}
                        type="button"
                        onClick={() => setExpoEdit(e)}
                        className={`rounded-lg border px-2 py-1.5 text-xs font-semibold transition-colors ${
                          expoEdit === e
                            ? "border-[var(--color-foret)] bg-[var(--color-foret)] text-white"
                            : "border-[var(--color-border)] bg-white text-[var(--color-ink)]"
                        }`}
                      >
                        {getLabelExposition(e)}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-3 flex justify-end">
                <Button
                  variant="primary"
                  size="sm"
                  loading={busyKey === `placement-${activePlateau.id}`}
                  onClick={() => void handleValiderPlacement()}
                  icon={<Check className="h-4 w-4" />}
                >
                  Valider placement
                </Button>
              </div>
            </Card>

            {/* Détail de l'alvéole sélectionnée */}
            <Card>
              <h3 className="text-base font-bold text-[var(--color-ink)]">
                Détail alvéole{" "}
                {selectedAlveole ? `A${selectedAlveole.position}` : ""}
              </h3>

              {!selectedAlveole || !selectedAlveole.plantActif ? (
                <div className="mt-3 space-y-3">
                  <div className="flex items-center gap-2">
                    <BadgeEtat etat="libre" size="sm" />
                    <span className="text-xs text-[var(--color-ink-muted)]">
                      Alvéole prête à accueillir un Easyplug.
                    </span>
                  </div>
                  <Link
                    href={`/plants/semis?mode=plateau&plateauId=${activePlateau.id}`}
                  >
                    <Button variant="secondary" size="sm">
                      Lancer un semis sur {activePlateau.numero}
                    </Button>
                  </Link>
                </div>
              ) : (
                <div className="mt-3 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <Link
                        href={`/plants/detail?id=${selectedAlveole.plantActif.id}`}
                        className="text-base font-bold text-[var(--color-foret)] hover:underline"
                      >
                        {selectedAlveole.plantActif.varieteNom}
                      </Link>
                      <p className="text-xs text-[var(--color-ink-muted)]">
                        {selectedAlveole.plantActif.cultureNom}
                      </p>
                    </div>
                    <BadgeEtat
                      etat={selectedAlveole.plantActif.etat}
                      size="sm"
                    />
                  </div>

                  <dl className="grid grid-cols-2 gap-2 rounded-xl bg-[var(--color-surface)] p-3 text-xs">
                    <div>
                      <dt className="text-[var(--color-ink-muted)]">
                        Date de semis
                      </dt>
                      <dd className="font-semibold text-[var(--color-ink)]">
                        {formatDateFr(selectedAlveole.plantActif.dateSemis)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[var(--color-ink-muted)]">
                        Graines / Easyplug
                      </dt>
                      <dd className="font-semibold text-[var(--color-ink)]">
                        {selectedAlveole.plantActif.nombreGraines ?? "—"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[var(--color-ink-muted)]">
                        Germination cible
                      </dt>
                      <dd className="font-semibold text-[var(--color-ink)]">
                        {formatDateFr(
                          selectedAlveole.plantActif.dateCibleGermination,
                        )}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[var(--color-ink-muted)]">
                        T° min germination
                      </dt>
                      <dd className="font-semibold text-[var(--color-ink)]">
                        {selectedAlveole.plantActif.temperatureGerminationMin !==
                        null
                          ? `${selectedAlveole.plantActif.temperatureGerminationMin} °C`
                          : "—"}
                      </dd>
                    </div>
                  </dl>

                  <div className="flex flex-wrap gap-2">
                    {selectedAlveole.plantActif.etat === "semé" && (
                      <Button
                        variant="water"
                        size="sm"
                        loading={
                          busyKey === `germer-${selectedAlveole.plantActif.id}`
                        }
                        onClick={() =>
                          void handleGermination(
                            selectedAlveole.plantActif!.id,
                            selectedAlveole.plantActif!.varieteNom,
                          )
                        }
                        icon={<CheckCircle2 className="h-4 w-4" />}
                      >
                        Enregistrer germination
                      </Button>
                    )}

                    {selectedAlveole.plantActif.etat === "germé" && (
                      <Link href={`/plants/detail?id=${selectedAlveole.plantActif.id}`}>
                        <Button variant="primary" size="sm">
                          Repiquer / Scinder
                        </Button>
                      </Link>
                    )}

                    {(selectedAlveole.plantActif.etat === "semé" ||
                      selectedAlveole.plantActif.etat === "germé") && (
                      <Button
                        variant="secondary"
                        size="sm"
                        onClick={() => ouvrirDeplacerModal(selectedAlveole)}
                        icon={<ArrowLeftRight className="h-4 w-4" />}
                      >
                        Déplacer
                      </Button>
                    )}

                    <Button
                      variant="ghost"
                      size="sm"
                      loading={
                        busyKey === `arracher-${selectedAlveole.plantActif.id}`
                      }
                      onClick={() =>
                        void handleArracher(
                          selectedAlveole.plantActif!.id,
                          selectedAlveole.plantActif!.varieteNom,
                        )
                      }
                      icon={<Trash2 className="h-4 w-4 text-red-600" />}
                      className="text-red-700 hover:bg-red-50"
                    >
                      Arracher
                    </Button>
                  </div>
                </div>
              )}
            </Card>
          </div>
        </div>
      )}

      {/* Modale F-PL-11 : Déplacer un plant (même plateau ou autre plateau) */}
      <Modal
        open={deplacerAlveoleSource !== null}
        onClose={() => setDeplacerAlveoleSource(null)}
        title="Déplacer le plant (alvéole / plateau)"
        description={
          deplacerAlveoleSource?.plantActif && activePlateau
            ? `Déplace ${deplacerAlveoleSource.plantActif.varieteNom} (${activePlateau.numero} · A${deplacerAlveoleSource.position}) avec son Easyplug vers une autre alvéole libre (même plateau ou autre plateau), sans modifier son état.`
            : undefined
        }
        size="lg"
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setDeplacerAlveoleSource(null)}
            >
              Annuler
            </Button>
            <Button
              type="submit"
              form="form-trays-deplacer-plateau"
              variant="primary"
              size="sm"
              loading={deplacerSubmitting}
              disabled={!deplacerAlveoleDestId}
              icon={<ArrowLeftRight className="h-4 w-4" />}
            >
              Confirmer le déplacement
            </Button>
          </>
        }
      >
        <form
          id="form-trays-deplacer-plateau"
          onSubmit={(e) => void handleConfirmerDeplacement(e)}
          className="space-y-4"
        >
          <div>
            <span className="mb-1.5 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase">
              Plateau de destination
            </span>
            <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-8">
              {plateaux.map((p) => {
                const libres =
                  (p.nbAlveolesTotal || 24) - p.nbAlveolesOccupees;
                const isSelected = activeDeplacerPlateau?.id === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setDeplacerPlateauId(p.id);
                      setDeplacerAlveoleDestId(null);
                    }}
                    className={`flex flex-col items-center rounded-lg border px-2 py-1.5 text-xs font-bold transition-colors ${
                      isSelected
                        ? "border-[var(--color-foret)] bg-[var(--color-foret)] text-white"
                        : "border-[var(--color-border)] bg-white text-[var(--color-ink)] hover:border-[var(--color-foret)]/50"
                    }`}
                  >
                    <span>{p.numero}</span>
                    <span
                      className={`text-[10px] font-normal ${
                        isSelected
                          ? "text-white/85"
                          : "text-[var(--color-ink-muted)]"
                      }`}
                    >
                      {libres} libre{libres > 1 ? "s" : ""}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {activeDeplacerPlateau && (
            <div>
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="font-semibold text-[var(--color-ink)]">
                  Grille 6 × 4 — Plateau {activeDeplacerPlateau.numero}
                </span>
                <span className="text-[var(--color-ink-muted)]">
                  {deplacerAlveoleDestId
                    ? `Alvéole sélectionnée : A${
                        alveolesDeplacerDest.find(
                          (a) => a.id === deplacerAlveoleDestId,
                        )?.position ?? "?"
                      }`
                    : "Clique sur une alvéole libre"}
                </span>
              </div>
              <div className="grid grid-cols-6 gap-1.5">
                {alveolesDeplacerDest.map((alv) => {
                  const occupee = alv.plantActif !== null;
                  const selectionnee = deplacerAlveoleDestId === alv.id;
                  const style = occupee
                    ? STYLES_ETATS_PLANT[alv.plantActif!.etat]
                    : STYLES_ETATS_PLANT.libre;
                  return (
                    <button
                      key={alv.id}
                      type="button"
                      disabled={occupee}
                      onClick={() =>
                        setDeplacerAlveoleDestId(selectionnee ? null : alv.id)
                      }
                      className={`flex min-h-[52px] flex-col items-center justify-between rounded-lg border-2 p-1 text-center text-[10px] font-semibold transition-all ${
                        occupee
                          ? "cursor-not-allowed opacity-70"
                          : selectionnee
                            ? "border-[var(--color-foret)] bg-[var(--color-foret)] text-white"
                            : "border-dashed border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-ink-muted)] hover:border-[var(--color-foret)]"
                      }`}
                      style={
                        occupee
                          ? {
                              backgroundColor: style.fond,
                              borderColor: style.couleur,
                              color: style.texte,
                            }
                          : undefined
                      }
                    >
                      <span className="self-start">A{alv.position}</span>
                      <span className="line-clamp-1">
                        {occupee
                          ? abbreviateVariete(alv.plantActif!.varieteNom)
                          : selectionnee
                            ? "✓"
                            : "Libre"}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="trays-deplacer-date"
                className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
              >
                Date du déplacement
              </label>
              <input
                id="trays-deplacer-date"
                type="date"
                required
                value={deplacerDate}
                onChange={(e) => setDeplacerDate(e.target.value)}
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm"
              />
            </div>
            <div className="flex items-center rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-xs text-[var(--color-ink-muted)]">
              Le plant conserve son état et aucun nouvel Easyplug n&apos;est
              consommé.
            </div>
          </div>
        </form>
      </Modal>
    </div>
  );
}
