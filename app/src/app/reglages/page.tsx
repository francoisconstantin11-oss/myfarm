"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Box,
  Check,
  Columns3,
  Droplets,
  Edit3,
  Grid3X3,
  Layers,
  Move,
  Plus,
  RefreshCw,
  RotateCw,
  ShoppingBasket,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import {
  ApiError,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  ToastBanner,
  apiFetch,
  useToast,
} from "@/components/ui";
import type { StatutPlateau } from "@/db/schema/00-enums";
import { STRUCTURE_MYFARM_PASSION } from "@/shared/domain/constants";

interface BacSummary {
  id: number;
  numero: string;
  nbZones: number;
}

interface TourSummary {
  id: number;
  numero: string;
  nbGodets: number;
  hasSeau: boolean;
}

interface PlateauSummary {
  id: number;
  numero: string;
  statut: StatutPlateau;
  nbAlveoles: number;
  nbAlveolesOccupees: number;
}

interface StructureSummary {
  bacs: BacSummary[];
  tours: TourSummary[];
  plateaux: PlateauSummary[];
}

type StructureItemType = "bac" | "tour" | "plateau";

interface EditingTarget {
  type: StructureItemType;
  id: number;
  numero: string;
}

export default function ReglagesPage() {
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [structure, setStructure] = useState<StructureSummary>({
    bacs: [],
    tours: [],
    plateaux: [],
  });

  // Formulaires d'ajout (F-EM-01)
  const [nouveauBacNumero, setNouveauBacNumero] = useState("");
  const [nouvelleTourNumero, setNouvelleTourNumero] = useState("");
  const [nouvelleTourSeau, setNouvelleTourSeau] = useState("");
  const [nouveauPlateauNumero, setNouveauPlateauNumero] = useState("");
  const [submittingType, setSubmittingType] =
    useState<StructureItemType | null>(null);

  // Édition inline du numéro
  const [editing, setEditing] = useState<EditingTarget | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  // Remplacement de plateau en cours
  const [replacingPlateauId, setReplacingPlateauId] = useState<number | null>(
    null,
  );

  const chargerStructure = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const data = await apiFetch<StructureSummary>("/api/structure");
      setStructure(data);
    } catch (err) {
      setErrorMessage(
        err instanceof ApiError
          ? err.message
          : "Impossible de charger la structure physique de la serre.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void chargerStructure();
  }, [chargerStructure]);

  const handleCreerBac = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!nouveauBacNumero.trim()) return;
    setSubmittingType("bac");
    try {
      await apiFetch("/api/structure", {
        method: "POST",
        body: JSON.stringify({
          type: "bac",
          numero: nouveauBacNumero.trim(),
        }),
      });
      toast.success(`Bac « ${nouveauBacNumero.trim()} » ajouté.`);
      setNouveauBacNumero("");
      await chargerStructure();
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Impossible d'ajouter ce bac.",
      );
    } finally {
      setSubmittingType(null);
    }
  };

  const handleCreerTour = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!nouvelleTourNumero.trim()) return;
    setSubmittingType("tour");
    try {
      await apiFetch("/api/structure", {
        method: "POST",
        body: JSON.stringify({
          type: "tour",
          numero: nouvelleTourNumero.trim(),
          nomSeau: nouvelleTourSeau.trim() || undefined,
        }),
      });
      toast.success(
        `Tour « ${nouvelleTourNumero.trim()} » créée avec ses 9 godets et son seau.`,
      );
      setNouvelleTourNumero("");
      setNouvelleTourSeau("");
      await chargerStructure();
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Impossible d'ajouter cette tour.",
      );
    } finally {
      setSubmittingType(null);
    }
  };

  const handleCreerPlateau = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!nouveauPlateauNumero.trim()) return;
    setSubmittingType("plateau");
    try {
      await apiFetch("/api/structure", {
        method: "POST",
        body: JSON.stringify({
          type: "plateau",
          numero: nouveauPlateauNumero.trim(),
        }),
      });
      toast.success(
        `Plateau « ${nouveauPlateauNumero.trim()} » créé avec 24 alvéoles.`,
      );
      setNouveauPlateauNumero("");
      await chargerStructure();
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Impossible d'ajouter ce plateau.",
      );
    } finally {
      setSubmittingType(null);
    }
  };

  const handleSauvegarderEdition = async () => {
    if (!editing || !editing.numero.trim()) return;
    setSavingEdit(true);
    try {
      await apiFetch("/api/structure", {
        method: "PATCH",
        body: JSON.stringify({
          type: editing.type,
          id: editing.id,
          numero: editing.numero.trim(),
        }),
      });
      toast.success(`Numéro mis à jour : « ${editing.numero.trim()} ».`);
      setEditing(null);
      await chargerStructure();
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Impossible de modifier ce numéro.",
      );
    } finally {
      setSavingEdit(false);
    }
  };

  const handleSupprimerElement = async (
    type: StructureItemType,
    id: number,
    numero: string,
  ) => {
    const labelType =
      type === "bac"
        ? "le bac"
        : type === "tour"
          ? "la tour"
          : "le plateau de semis";
    if (
      !window.confirm(
        `Supprimer ${labelType} « ${numero} » ? Cette action n'est autorisée que s'il ne contient aucun plant ni historique.`,
      )
    ) {
      return;
    }
    try {
      await apiFetch(`/api/structure?type=${type}&id=${id}`, {
        method: "DELETE",
      });
      toast.success(`Élément « ${numero} » supprimé.`);
      await chargerStructure();
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Impossible de supprimer cet élément.",
      );
    }
  };

  const handleRemplacerPlateau = async (plateau: PlateauSummary) => {
    if (
      !window.confirm(
        `Remplacer le plateau endommagé « ${plateau.numero} » tout en conservant son numéro persistant et ses 24 alvéoles ?`,
      )
    ) {
      return;
    }
    setReplacingPlateauId(plateau.id);
    try {
      await apiFetch("/api/plateaux", {
        method: "POST",
        body: JSON.stringify({
          action: "remplacer",
          plateauId: plateau.id,
        }),
      });
      toast.success(
        `Plateau « ${plateau.numero} » remplacé avec conservation de son numéro persistant.`,
      );
      await chargerStructure();
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Impossible de remplacer ce plateau.",
      );
    } finally {
      setReplacingPlateauId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* En-tête */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--color-ink)] sm:text-3xl">
            Réglages &amp; Structure de la serre
          </h1>
          <p className="mt-0.5 text-sm text-[var(--color-ink-muted)]">
            Configuration de l&apos;agencement visuel, des équipements physiques
            et des paramètres métier de la serre MyFarm Passion.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          icon={<RefreshCw className="h-4 w-4" />}
          onClick={() => void chargerStructure()}
          loading={loading}
        >
          Actualiser
        </Button>
      </div>

      {errorMessage && (
        <ToastBanner
          type="error"
          message={errorMessage}
          onClose={() => setErrorMessage(null)}
        />
      )}

      {/* Carte mise en avant : Agencement visuel de la serre */}
      <Card className="border-[var(--color-foret)]/30 bg-gradient-to-br from-[var(--color-foret-light)]/75 via-white to-white">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3.5">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--color-foret)] text-white shadow-xs">
              <Move className="h-6 w-6" aria-hidden="true" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[var(--color-ink)]">
                Agencement visuel de la serre (Plan 2D)
              </h2>
              <p className="mt-0.5 text-sm text-[var(--color-ink-muted)]">
                Ajustez les coordonnées (x, y), les dimensions et
                l&apos;orientation des {structure.tours.length} tours,{" "}
                {structure.bacs.length} bacs et du bassin{" "}
                {STRUCTURE_MYFARM_PASSION.capaciteBassinLitres} L pour refléter
                fidèlement votre installation réelle.
              </p>
            </div>
          </div>

          <Link
            href="/reglages/agencement"
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-[var(--color-foret)] px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[var(--color-foret-dark)]"
          >
            <span>Ouvrir l&apos;éditeur d&apos;agencement</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
      </Card>

      {/* Raccourcis de paramétrage métier */}
      <section aria-labelledby="section-raccourcis" className="space-y-3">
        <h2
          id="section-raccourcis"
          className="text-sm font-bold uppercase tracking-wide text-[var(--color-ink-muted)]"
        >
          Paramètres métier &amp; référentiels
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Link
            href="/taches/maintenance#cibles-eau"
            className="group flex items-center justify-between gap-3 rounded-2xl border border-[var(--color-border)] bg-white p-4 transition-all hover:border-[var(--color-eau)] hover:bg-[var(--color-eau-light)]/35"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--color-eau-light)] text-[var(--color-eau)]">
                <Droplets className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-bold text-[var(--color-ink)]">
                  Valeurs cibles d&apos;eau
                </p>
                <p className="text-xs text-[var(--color-ink-muted)]">
                  NO3, pH, température, KH, NO2
                </p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-[var(--color-ink-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--color-eau)]" />
          </Link>

          <Link
            href="/taches?onglet=types"
            className="group flex items-center justify-between gap-3 rounded-2xl border border-[var(--color-border)] bg-white p-4 transition-all hover:border-[var(--color-foret)] hover:bg-[var(--color-foret-light)]/40"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--color-foret-light)] text-[var(--color-foret)]">
                <Tag className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-bold text-[var(--color-ink)]">
                  Types de tâches
                </p>
                <p className="text-xs text-[var(--color-ink-muted)]">
                  Catégories d&apos;entretien et soins
                </p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-[var(--color-ink-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--color-foret)]" />
          </Link>

          <Link
            href="/recoltes"
            className="group flex items-center justify-between gap-3 rounded-2xl border border-[var(--color-border)] bg-white p-4 transition-all hover:border-[var(--color-ambre)] hover:bg-[var(--color-ambre-light)]/40"
          >
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--color-ambre-light)] text-[var(--color-ambre)]">
                <ShoppingBasket className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-sm font-bold text-[var(--color-ink)]">
                  Motifs de gaspillage
                </p>
                <p className="text-xs text-[var(--color-ink-muted)]">
                  Référentiel des pertes &amp; récoltes
                </p>
              </div>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-[var(--color-ink-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--color-ambre)]" />
          </Link>
        </div>
      </section>

      {/* Gestion de la structure physique (F-EM-01) */}
      <section aria-labelledby="section-structure" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2
              id="section-structure"
              className="flex items-center gap-2 text-lg font-bold text-[var(--color-ink)]"
            >
              <Layers className="h-5 w-5 text-[var(--color-foret)]" />
              <span>Structure physique de la serre</span>
            </h2>
            <p className="text-xs text-[var(--color-ink-muted)] sm:text-sm">
              Gérez vos bacs, tours verticales (9 godets + 1 seau) et plateaux
              de semis (24 alvéoles à numéro persistant).
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          {/* BACS */}
          <Card className="flex flex-col">
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Box className="h-4 w-4 text-[var(--color-foret)]" />
                  <span>Bacs ({structure.bacs.length})</span>
                </CardTitle>
                <CardDescription>
                  Bacs horizontaux à zones dynamiques (ex. B1..B3).
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="flex flex-1 flex-col justify-between space-y-4">
              {structure.bacs.length === 0 ? (
                <EmptyState title="Aucun bac configuré" />
              ) : (
                <ul className="divide-y divide-[var(--color-border)] rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]/40">
                  {structure.bacs.map((bac) => {
                    const isEditing =
                      editing?.type === "bac" && editing.id === bac.id;
                    return (
                      <li
                        key={bac.id}
                        className="flex items-center justify-between gap-2 px-3 py-2.5"
                      >
                        {isEditing ? (
                          <div className="flex flex-1 items-center gap-1.5">
                            <input
                              type="text"
                              value={editing.numero}
                              onChange={(e) =>
                                setEditing({
                                  ...editing,
                                  numero: e.target.value,
                                })
                              }
                              className="w-full rounded-lg border border-[var(--color-foret)] bg-white px-2.5 py-1 text-sm focus:outline-none"
                              autoFocus
                            />
                            <Button
                              size="xs"
                              variant="primary"
                              loading={savingEdit}
                              icon={<Check className="h-3.5 w-3.5" />}
                              onClick={() => void handleSauvegarderEdition()}
                            />
                            <Button
                              size="xs"
                              variant="ghost"
                              icon={<X className="h-3.5 w-3.5" />}
                              onClick={() => setEditing(null)}
                            />
                          </div>
                        ) : (
                          <>
                            <div>
                              <span className="font-bold text-[var(--color-ink)]">
                                {bac.numero}
                              </span>
                              <span className="ml-2 text-xs text-[var(--color-ink-muted)]">
                                {bac.nbZones} zone{bac.nbZones > 1 ? "s" : ""}
                              </span>
                            </div>
                            <div className="flex items-center gap-1">
                              <Button
                                size="xs"
                                variant="ghost"
                                icon={<Edit3 className="h-3.5 w-3.5" />}
                                aria-label={`Renommer ${bac.numero}`}
                                onClick={() =>
                                  setEditing({
                                    type: "bac",
                                    id: bac.id,
                                    numero: bac.numero,
                                  })
                                }
                              />
                              <Button
                                size="xs"
                                variant="ghost"
                                icon={
                                  <Trash2 className="h-3.5 w-3.5 text-red-600" />
                                }
                                aria-label={`Supprimer ${bac.numero}`}
                                onClick={() =>
                                  void handleSupprimerElement(
                                    "bac",
                                    bac.id,
                                    bac.numero,
                                  )
                                }
                              />
                            </div>
                          </>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}

              <form
                onSubmit={(e) => void handleCreerBac(e)}
                className="flex gap-2 border-t border-[var(--color-border)] pt-3"
              >
                <input
                  type="text"
                  value={nouveauBacNumero}
                  onChange={(e) => setNouveauBacNumero(e.target.value)}
                  placeholder={`Ex. B${structure.bacs.length + 1}`}
                  required
                  className="min-h-9 flex-1 rounded-xl border border-[var(--color-border)] bg-white px-3 py-1.5 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
                />
                <Button
                  type="submit"
                  size="sm"
                  variant="primary"
                  icon={<Plus className="h-4 w-4" />}
                  loading={submittingType === "bac"}
                >
                  Ajouter
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* TOURS */}
          <Card className="flex flex-col">
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Columns3 className="h-4 w-4 text-[var(--color-pousse)]" />
                  <span>Tours ({structure.tours.length})</span>
                </CardTitle>
                <CardDescription>
                  Colonnes verticales de 9 godets + 1 seau de pied (ex. T1..T12).
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="flex flex-1 flex-col justify-between space-y-4">
              {structure.tours.length === 0 ? (
                <EmptyState title="Aucune tour configurée" />
              ) : (
                <ul className="max-h-72 divide-y divide-[var(--color-border)] overflow-y-auto rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]/40">
                  {structure.tours.map((tour) => {
                    const isEditing =
                      editing?.type === "tour" && editing.id === tour.id;
                    return (
                      <li
                        key={tour.id}
                        className="flex items-center justify-between gap-2 px-3 py-2.5"
                      >
                        {isEditing ? (
                          <div className="flex flex-1 items-center gap-1.5">
                            <input
                              type="text"
                              value={editing.numero}
                              onChange={(e) =>
                                setEditing({
                                  ...editing,
                                  numero: e.target.value,
                                })
                              }
                              className="w-full rounded-lg border border-[var(--color-foret)] bg-white px-2.5 py-1 text-sm focus:outline-none"
                              autoFocus
                            />
                            <Button
                              size="xs"
                              variant="primary"
                              loading={savingEdit}
                              icon={<Check className="h-3.5 w-3.5" />}
                              onClick={() => void handleSauvegarderEdition()}
                            />
                            <Button
                              size="xs"
                              variant="ghost"
                              icon={<X className="h-3.5 w-3.5" />}
                              onClick={() => setEditing(null)}
                            />
                          </div>
                        ) : (
                          <>
                            <div>
                              <span className="font-bold text-[var(--color-ink)]">
                                {tour.numero}
                              </span>
                              <span className="ml-2 text-xs text-[var(--color-ink-muted)]">
                                {tour.nbGodets} godets
                                {tour.hasSeau ? " · 1 seau" : ""}
                              </span>
                            </div>
                            <div className="flex items-center gap-1">
                              <Button
                                size="xs"
                                variant="ghost"
                                icon={<Edit3 className="h-3.5 w-3.5" />}
                                aria-label={`Renommer ${tour.numero}`}
                                onClick={() =>
                                  setEditing({
                                    type: "tour",
                                    id: tour.id,
                                    numero: tour.numero,
                                  })
                                }
                              />
                              <Button
                                size="xs"
                                variant="ghost"
                                icon={
                                  <Trash2 className="h-3.5 w-3.5 text-red-600" />
                                }
                                aria-label={`Supprimer ${tour.numero}`}
                                onClick={() =>
                                  void handleSupprimerElement(
                                    "tour",
                                    tour.id,
                                    tour.numero,
                                  )
                                }
                              />
                            </div>
                          </>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}

              <form
                onSubmit={(e) => void handleCreerTour(e)}
                className="space-y-2 border-t border-[var(--color-border)] pt-3"
              >
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={nouvelleTourNumero}
                    onChange={(e) => setNouvelleTourNumero(e.target.value)}
                    placeholder={`N° tour (ex. T${structure.tours.length + 1})`}
                    required
                    className="min-h-9 flex-1 rounded-xl border border-[var(--color-border)] bg-white px-3 py-1.5 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
                  />
                  <Button
                    type="submit"
                    size="sm"
                    variant="primary"
                    icon={<Plus className="h-4 w-4" />}
                    loading={submittingType === "tour"}
                  >
                    Ajouter
                  </Button>
                </div>
                <input
                  type="text"
                  value={nouvelleTourSeau}
                  onChange={(e) => setNouvelleTourSeau(e.target.value)}
                  placeholder="Nom du seau (optionnel, ex. S13)"
                  className="min-h-8 w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-1 text-xs text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
                />
              </form>
            </CardContent>
          </Card>

          {/* PLATEAUX DE SEMIS */}
          <Card className="flex flex-col">
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Grid3X3 className="h-4 w-4 text-[var(--color-ambre)]" />
                  <span>Plateaux ({structure.plateaux.length})</span>
                </CardTitle>
                <CardDescription>
                  Plateaux 6×4 (24 alvéoles) à numéro persistant (ex. P1..P8).
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="flex flex-1 flex-col justify-between space-y-4">
              {structure.plateaux.length === 0 ? (
                <EmptyState title="Aucun plateau configuré" />
              ) : (
                <ul className="max-h-72 divide-y divide-[var(--color-border)] overflow-y-auto rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]/40">
                  {structure.plateaux.map((plateau) => {
                    const isEditing =
                      editing?.type === "plateau" && editing.id === plateau.id;
                    const estOccupe = plateau.statut === "occupé";
                    return (
                      <li
                        key={plateau.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5"
                      >
                        {isEditing ? (
                          <div className="flex flex-1 items-center gap-1.5">
                            <input
                              type="text"
                              value={editing.numero}
                              onChange={(e) =>
                                setEditing({
                                  ...editing,
                                  numero: e.target.value,
                                })
                              }
                              className="w-full rounded-lg border border-[var(--color-foret)] bg-white px-2.5 py-1 text-sm focus:outline-none"
                              autoFocus
                            />
                            <Button
                              size="xs"
                              variant="primary"
                              loading={savingEdit}
                              icon={<Check className="h-3.5 w-3.5" />}
                              onClick={() => void handleSauvegarderEdition()}
                            />
                            <Button
                              size="xs"
                              variant="ghost"
                              icon={<X className="h-3.5 w-3.5" />}
                              onClick={() => setEditing(null)}
                            />
                          </div>
                        ) : (
                          <>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-[var(--color-ink)]">
                                  {plateau.numero}
                                </span>
                                <span
                                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                                    estOccupe
                                      ? "bg-[var(--color-ambre-light)] text-[#8A4F10]"
                                      : "bg-[var(--color-foret-light)] text-[var(--color-foret)]"
                                  }`}
                                >
                                  {plateau.statut}
                                </span>
                              </div>
                              <p className="text-[11px] text-[var(--color-ink-muted)]">
                                {plateau.nbAlveolesOccupees} /{" "}
                                {plateau.nbAlveoles} alvéoles occupées
                              </p>
                            </div>

                            <div className="flex items-center gap-1">
                              <Button
                                size="xs"
                                variant="secondary"
                                icon={<RotateCw className="h-3 w-3" />}
                                loading={replacingPlateauId === plateau.id}
                                disabled={estOccupe}
                                title={
                                  estOccupe
                                    ? "Impossible de remplacer un plateau occupé"
                                    : `Remplacer ${plateau.numero} en conservant son numéro persistant`
                                }
                                onClick={() =>
                                  void handleRemplacerPlateau(plateau)
                                }
                              >
                                Remplacer
                              </Button>
                              <Button
                                size="xs"
                                variant="ghost"
                                icon={<Edit3 className="h-3.5 w-3.5" />}
                                aria-label={`Renommer ${plateau.numero}`}
                                onClick={() =>
                                  setEditing({
                                    type: "plateau",
                                    id: plateau.id,
                                    numero: plateau.numero,
                                  })
                                }
                              />
                              <Button
                                size="xs"
                                variant="ghost"
                                icon={
                                  <Trash2 className="h-3.5 w-3.5 text-red-600" />
                                }
                                aria-label={`Supprimer ${plateau.numero}`}
                                onClick={() =>
                                  void handleSupprimerElement(
                                    "plateau",
                                    plateau.id,
                                    plateau.numero,
                                  )
                                }
                              />
                            </div>
                          </>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}

              <form
                onSubmit={(e) => void handleCreerPlateau(e)}
                className="flex gap-2 border-t border-[var(--color-border)] pt-3"
              >
                <input
                  type="text"
                  value={nouveauPlateauNumero}
                  onChange={(e) => setNouveauPlateauNumero(e.target.value)}
                  placeholder={`Ex. P${structure.plateaux.length + 1}`}
                  required
                  className="min-h-9 flex-1 rounded-xl border border-[var(--color-border)] bg-white px-3 py-1.5 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
                />
                <Button
                  type="submit"
                  size="sm"
                  variant="primary"
                  icon={<Plus className="h-4 w-4" />}
                  loading={submittingType === "plateau"}
                >
                  Ajouter
                </Button>
              </form>
            </CardContent>
          </Card>
        </div>
      </section>
    </div>
  );
}
