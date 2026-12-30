"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Filter,
  GitCompareArrows,
  History,
  RefreshCw,
  Scale,
  Sparkles,
  Sprout,
} from "lucide-react";
import type { TypeEmplacementAdapte } from "@/db/schema/00-enums";
import type { VarieteEnrichie } from "@/modules/cultures-semences/queries";
import type { OccupationSerreVue } from "@/modules/emplacements/queries";
import type {
  PlanOccupationDetail,
  SuccessionCulturesEmplacement,
  SuiviEcartsResultat,
} from "@/modules/planification/queries";
import {
  BadgeEtat,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  ToastBanner,
  apiFetch,
  formatDateFr,
} from "@/components/ui";

type AnalyseTab = "successions" | "ecarts";

function formatEcartJours(jours: number | null): {
  label: string;
  className: string;
} {
  if (jours === null) {
    return {
      label: "—",
      className: "bg-gray-100 text-gray-500",
    };
  }
  if (jours === 0) {
    return {
      label: "À l'heure (0 j)",
      className: "bg-[var(--color-foret-light)] text-[var(--color-foret-dark)]",
    };
  }
  if (jours > 0) {
    return {
      label: `+${jours} j (retard)`,
      className:
        jours > 7
          ? "bg-red-50 text-red-700"
          : "bg-[var(--color-ambre-light)] text-[#8A4F10]",
    };
  }
  return {
    label: `${jours} j (avance)`,
    className: "bg-[var(--color-eau-light)] text-[#145D73]",
  };
}

function formatStatutConformite(
  statut: "conforme" | "variete_differente" | "non_occupe",
): { label: string; className: string } {
  if (statut === "conforme") {
    return {
      label: "Conforme",
      className:
        "border-[var(--color-foret)]/30 bg-[var(--color-foret-light)] text-[var(--color-foret-dark)]",
    };
  }
  if (statut === "variete_differente") {
    return {
      label: "Variété différente",
      className:
        "border-[var(--color-ambre)]/40 bg-[var(--color-ambre-light)] text-[#8A4F10]",
    };
  }
  return {
    label: "Non occupé",
    className: "border-red-200 bg-red-50 text-red-700",
  };
}

export default function AnalysePlanificationPage() {
  const [activeTab, setActiveTab] = useState<AnalyseTab>("successions");

  // Référentiels pour filtres
  const [occupation, setOccupation] = useState<OccupationSerreVue | null>(null);
  const [plansOccupation, setPlansOccupation] = useState<
    PlanOccupationDetail[]
  >([]);
  const [varietes, setVarietes] = useState<VarieteEnrichie[]>([]);

  // Données Successions (F-PA-06)
  const [successions, setSuccessions] = useState<
    SuccessionCulturesEmplacement[]
  >([]);
  const [succType, setSuccType] = useState<"" | TypeEmplacementAdapte>("");
  const [succTourId, setSuccTourId] = useState("");
  const [succBacId, setSuccBacId] = useState("");
  const [succInclureVides, setSuccInclureVides] = useState(false);

  // Données Écarts (F-PA-11)
  const [ecarts, setEcarts] = useState<SuiviEcartsResultat | null>(null);
  const [ecartPlanId, setEcartPlanId] = useState("");
  const [ecartVarieteId, setEcartVarieteId] = useState("");
  const [ecartDateDebut, setEcartDateDebut] = useState("");
  const [ecartDateFin, setEcartDateFin] = useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const chargerReferentiels = useCallback(async () => {
    const [occRes, plansRes, varRes] = await Promise.all([
      apiFetch<OccupationSerreVue>("/api/occupation"),
      apiFetch<{ items: PlanOccupationDetail[] }>("/api/plans-occupation"),
      apiFetch<{ items: VarieteEnrichie[] }>("/api/varietes"),
    ]);
    setOccupation(occRes);
    setPlansOccupation(plansRes.items ?? []);
    setVarietes(varRes.items ?? []);
  }, []);

  const chargerSuccessions = useCallback(async () => {
    const params = new URLSearchParams();
    if (succType) params.set("type", succType);
    if (succTourId) params.set("tourId", succTourId);
    if (succBacId) params.set("bacId", succBacId);
    params.set("inclureVides", succInclureVides ? "true" : "false");

    const res = await apiFetch<{ items: SuccessionCulturesEmplacement[] }>(
      `/api/planification/successions?${params.toString()}`,
    );
    setSuccessions(res.items ?? []);
  }, [succBacId, succInclureVides, succTourId, succType]);

  const chargerEcarts = useCallback(async () => {
    const params = new URLSearchParams();
    if (ecartPlanId) params.set("planOccupationId", ecartPlanId);
    if (ecartVarieteId) params.set("varieteId", ecartVarieteId);
    if (ecartDateDebut) params.set("dateDebut", ecartDateDebut);
    if (ecartDateFin) params.set("dateFin", ecartDateFin);

    const qs = params.toString();
    const res = await apiFetch<SuiviEcartsResultat>(
      `/api/planification/ecarts${qs ? `?${qs}` : ""}`,
    );
    setEcarts(res);
  }, [ecartDateDebut, ecartDateFin, ecartPlanId, ecartVarieteId]);

  const chargerTout = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      await Promise.all([
        chargerReferentiels(),
        chargerSuccessions(),
        chargerEcarts(),
      ]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Impossible de charger les analyses de planification.",
      );
    } finally {
      setLoading(false);
    }
  }, [chargerEcarts, chargerReferentiels, chargerSuccessions]);

  useEffect(() => {
    void chargerTout();
  }, [chargerTout]);

  // Compteurs rapides successions
  const succStats = useMemo(() => {
    let avecHistorique = 0;
    let totalEtapes = 0;
    let rotationsMultiples = 0;
    for (const s of successions) {
      if (s.nombreCultures > 0) avecHistorique += 1;
      if (s.nombreCultures >= 2) rotationsMultiples += 1;
      totalEtapes += s.nombreCultures;
    }
    return {
      emplacementsAffiches: successions.length,
      avecHistorique,
      totalEtapes,
      rotationsMultiples,
    };
  }, [successions]);

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:px-6 lg:px-8">
      {/* En-tête */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold tracking-wider text-[var(--color-foret)] uppercase">
            Analyse &amp; Pilotage
          </p>
          <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-[var(--color-ink)] sm:text-3xl">
            Successions &amp; Écarts planifié / réel
          </h1>
          <p className="mt-1 text-sm text-[var(--color-ink-muted)]">
            Consultez la rotation chronologique des variétés par emplacement et
            comparez vos plans prévisionnels aux semis, occupations et récoltes
            réels.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          icon={<RefreshCw className="h-4 w-4" />}
          onClick={() => void chargerTout()}
          disabled={loading}
        >
          Actualiser
        </Button>
      </div>

      {/* Navigation vers les 3 sous-sections */}
      <nav
        aria-label="Sous-sections Planification"
        className="flex flex-wrap gap-2 rounded-2xl border border-[var(--color-border)] bg-white p-1.5 shadow-xs"
      >
        <Link
          href="/planification"
          className="inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold text-[var(--color-ink-muted)] transition-colors hover:bg-[var(--color-foret-light)] hover:text-[var(--color-foret)]"
        >
          <CalendarDays className="h-4 w-4" aria-hidden="true" />
          <span>Calendrier de semis</span>
        </Link>
        <Link
          href="/planification/occupation"
          className="inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold text-[var(--color-ink-muted)] transition-colors hover:bg-[var(--color-graine-light)] hover:text-[var(--color-graine)]"
        >
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          <span>Studio Plan d&apos;occupation IA</span>
        </Link>
        <Link
          href="/planification/analyse"
          aria-current="page"
          className="inline-flex items-center gap-2 rounded-xl bg-[var(--color-foret)] px-3.5 py-2 text-sm font-semibold text-white shadow-xs"
        >
          <GitCompareArrows className="h-4 w-4" aria-hidden="true" />
          <span>Successions &amp; Écarts</span>
        </Link>
      </nav>

      {error && (
        <ToastBanner
          type="error"
          message={error}
          onClose={() => setError(null)}
        />
      )}

      {/* Onglets internes : Successions (F-PA-06) / Écarts (F-PA-11) */}
      <div
        role="tablist"
        aria-label="Vues d'analyse"
        className="inline-flex flex-wrap gap-1.5 rounded-2xl border border-[var(--color-border)] bg-white p-1.5 shadow-xs"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "successions"}
          onClick={() => setActiveTab("successions")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
            activeTab === "successions"
              ? "bg-[var(--color-foret)] text-white shadow-xs"
              : "text-[var(--color-ink-muted)] hover:bg-[var(--color-surface)] hover:text-[var(--color-ink)]"
          }`}
        >
          <History className="h-4 w-4" aria-hidden="true" />
          <span>Succession des cultures (F-PA-06)</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === "ecarts"}
          onClick={() => setActiveTab("ecarts")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors ${
            activeTab === "ecarts"
              ? "bg-[var(--color-foret)] text-white shadow-xs"
              : "text-[var(--color-ink-muted)] hover:bg-[var(--color-surface)] hover:text-[var(--color-ink)]"
          }`}
        >
          <Scale className="h-4 w-4" aria-hidden="true" />
          <span>Écarts planifié / réel (F-PA-11)</span>
        </button>
      </div>

      {/* ==================== ONGLET 1 : SUCCESSIONS (F-PA-06) ==================== */}
      {activeTab === "successions" && (
        <div className="space-y-4">
          {/* KPIs */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Card padding="sm">
              <p className="text-xs font-medium text-[var(--color-ink-muted)]">
                Emplacements affichés
              </p>
              <p className="mt-1 text-2xl font-bold text-[var(--color-ink)]">
                {succStats.emplacementsAffiches}
              </p>
            </Card>
            <Card padding="sm">
              <p className="text-xs font-medium text-[var(--color-foret)]">
                Emplacements cultivés
              </p>
              <p className="mt-1 text-2xl font-bold text-[var(--color-foret)]">
                {succStats.avecHistorique}
              </p>
            </Card>
            <Card padding="sm">
              <p className="text-xs font-medium text-[var(--color-pousse)]">
                Passages de cultures
              </p>
              <p className="mt-1 text-2xl font-bold text-[var(--color-pousse)]">
                {succStats.totalEtapes}
              </p>
            </Card>
            <Card padding="sm">
              <p className="text-xs font-medium text-[var(--color-eau)]">
                Rotations (≥ 2 cultures)
              </p>
              <p className="mt-1 text-2xl font-bold text-[var(--color-eau)]">
                {succStats.rotationsMultiples}
              </p>
            </Card>
          </div>

          {/* Filtres Successions */}
          <Card padding="sm">
            <div className="mb-2.5 flex items-center gap-2 text-sm font-semibold text-[var(--color-ink)]">
              <Filter
                className="h-4 w-4 text-[var(--color-foret)]"
                aria-hidden="true"
              />
              <span>Filtrer par support ou emplacement</span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label
                  htmlFor="succ-type"
                  className="mb-1 block text-xs font-medium text-[var(--color-ink-muted)]"
                >
                  Type de support
                </label>
                <select
                  id="succ-type"
                  value={succType}
                  onChange={(e) =>
                    setSuccType(e.target.value as "" | TypeEmplacementAdapte)
                  }
                  className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)]"
                >
                  <option value="">Tous les supports</option>
                  <option value="godet">Godets de tour</option>
                  <option value="seau">Seaux (base de tour)</option>
                  <option value="zone de bac">Zones de bac</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="succ-tour"
                  className="mb-1 block text-xs font-medium text-[var(--color-ink-muted)]"
                >
                  Tour
                </label>
                <select
                  id="succ-tour"
                  value={succTourId}
                  onChange={(e) => {
                    setSuccTourId(e.target.value);
                    if (e.target.value) setSuccBacId("");
                  }}
                  className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)]"
                >
                  <option value="">Toutes les tours</option>
                  {(occupation?.tours ?? []).map((t) => (
                    <option key={t.id} value={t.id}>
                      Tour {t.numero}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="succ-bac"
                  className="mb-1 block text-xs font-medium text-[var(--color-ink-muted)]"
                >
                  Bac
                </label>
                <select
                  id="succ-bac"
                  value={succBacId}
                  onChange={(e) => {
                    setSuccBacId(e.target.value);
                    if (e.target.value) setSuccTourId("");
                  }}
                  className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)]"
                >
                  <option value="">Tous les bacs</option>
                  {(occupation?.bacs ?? []).map((b) => (
                    <option key={b.id} value={b.id}>
                      Bac {b.numero}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-end pb-1">
                <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-[var(--color-ink)]">
                  <input
                    type="checkbox"
                    checked={succInclureVides}
                    onChange={(e) => setSuccInclureVides(e.target.checked)}
                    className="h-4 w-4 rounded border-[var(--color-border)] text-[var(--color-foret)] accent-[var(--color-foret)]"
                  />
                  <span>Inclure les emplacements sans historique</span>
                </label>
              </div>
            </div>
          </Card>

          {/* Liste des successions */}
          {loading ? (
            <Card>
              <div className="py-10 text-center text-sm text-[var(--color-ink-muted)]">
                Chargement des successions de cultures…
              </div>
            </Card>
          ) : successions.length === 0 ? (
            <EmptyState
              title="Aucune succession enregistrée pour ces filtres"
              description="Activez l'option « Inclure les emplacements sans historique » ou enregistrez vos premiers plants dans la serre."
              icon={<History className="h-5 w-5" />}
              action={
                !succInclureVides ? (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setSuccInclureVides(true)}
                  >
                    Afficher tous les emplacements
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <div className="space-y-3">
              {successions.map((item) => (
                <Card key={item.emplacement.id} padding="sm">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--color-border)] pb-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg bg-[var(--color-foret-light)] px-2.5 py-1 text-xs font-bold text-[var(--color-foret-dark)]">
                        {item.emplacement.libelle}
                      </span>
                      <span className="rounded-full bg-[var(--color-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--color-ink-muted)]">
                        {item.emplacement.type}
                      </span>
                    </div>
                    <span className="text-xs font-medium text-[var(--color-ink-muted)]">
                      {item.nombreCultures} culture
                      {item.nombreCultures > 1 ? "s" : ""}
                    </span>
                  </div>

                  {item.etapes.length === 0 ? (
                    <p className="pt-2.5 text-xs text-[var(--color-ink-muted)]">
                      Aucune culture enregistrée sur cet emplacement.
                    </p>
                  ) : (
                    <div className="space-y-2 pt-3">
                      <div className="flex flex-wrap items-center gap-2">
                        {item.etapes.map((etape, idx) => (
                          <React.Fragment
                            key={`${etape.source}-${etape.sourceId}-${idx}`}
                          >
                            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]/80 px-3 py-2 text-xs">
                              <div className="flex items-center gap-2">
                                <span className="font-bold text-[var(--color-ink)]">
                                  {etape.varieteNom}
                                </span>
                                <BadgeEtat
                                  etat={etape.etat}
                                  size="xs"
                                  compact
                                />
                              </div>
                              <div className="mt-1 flex flex-wrap items-center gap-x-2 text-[11px] text-[var(--color-ink-muted)]">
                                <span>{etape.cultureNom}</span>
                                <span>·</span>
                                <span>
                                  {etape.source === "groupe"
                                    ? `Groupe #${etape.sourceId}`
                                    : `Plant #${etape.sourceId}`}
                                </span>
                              </div>
                              <div className="mt-1 text-[11px] font-medium text-[var(--color-ink)]">
                                {formatDateFr(etape.dateDebut)} →{" "}
                                {etape.enCours
                                  ? "En cours"
                                  : formatDateFr(etape.dateFin)}
                              </div>
                            </div>
                            {idx < item.etapes.length - 1 && (
                              <ArrowRight
                                className="h-4 w-4 shrink-0 text-[var(--color-foret)]"
                                aria-hidden="true"
                              />
                            )}
                          </React.Fragment>
                        ))}
                      </div>
                      {item.enchainement && (
                        <p className="text-[11px] text-[var(--color-ink-muted)]">
                          Chronologie : {item.enchainement}
                        </p>
                      )}
                    </div>
                  )}
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ==================== ONGLET 2 : ÉCARTS PLANIFIÉ / RÉEL (F-PA-11) ==================== */}
      {activeTab === "ecarts" && (
        <div className="space-y-5">
          {/* Filtres Écarts */}
          <Card padding="sm">
            <div className="mb-2.5 flex items-center gap-2 text-sm font-semibold text-[var(--color-ink)]">
              <Filter
                className="h-4 w-4 text-[var(--color-foret)]"
                aria-hidden="true"
              />
              <span>Paramètres de comparaison</span>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label
                  htmlFor="ecart-plan"
                  className="mb-1 block text-xs font-medium text-[var(--color-ink-muted)]"
                >
                  Plan d&apos;occupation de référence
                </label>
                <select
                  id="ecart-plan"
                  value={ecartPlanId}
                  onChange={(e) => setEcartPlanId(e.target.value)}
                  className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)]"
                >
                  <option value="">Dernier plan validé (par défaut)</option>
                  {plansOccupation.map((p) => (
                    <option key={p.id} value={p.id}>
                      Plan #{p.id} ({p.statutValidation} —{" "}
                      {formatDateFr(p.dateCreation)})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="ecart-variete"
                  className="mb-1 block text-xs font-medium text-[var(--color-ink-muted)]"
                >
                  Variété
                </label>
                <select
                  id="ecart-variete"
                  value={ecartVarieteId}
                  onChange={(e) => setEcartVarieteId(e.target.value)}
                  className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)]"
                >
                  <option value="">Toutes les variétés</option>
                  {varietes.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.nom} ({v.cultureNom})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="ecart-debut"
                  className="mb-1 block text-xs font-medium text-[var(--color-ink-muted)]"
                >
                  Date début
                </label>
                <input
                  id="ecart-debut"
                  type="date"
                  value={ecartDateDebut}
                  onChange={(e) => setEcartDateDebut(e.target.value)}
                  className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)]"
                />
              </div>

              <div>
                <label
                  htmlFor="ecart-fin"
                  className="mb-1 block text-xs font-medium text-[var(--color-ink-muted)]"
                >
                  Date fin
                </label>
                <input
                  id="ecart-fin"
                  type="date"
                  value={ecartDateFin}
                  onChange={(e) => setEcartDateFin(e.target.value)}
                  className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)]"
                />
              </div>
            </div>
          </Card>

          {loading || !ecarts ? (
            <Card>
              <div className="py-10 text-center text-sm text-[var(--color-ink-muted)]">
                Calcul des écarts planifié / réel…
              </div>
            </Card>
          ) : (
            <>
              {/* Synthèse KPI */}
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
                <Card padding="sm">
                  <p className="text-xs font-medium text-[var(--color-ink-muted)]">
                    Plans de semis
                  </p>
                  <p className="mt-1 text-2xl font-bold text-[var(--color-ink)]">
                    {ecarts.synthese.plansSemisRealises}/
                    {ecarts.synthese.totalPlansSemis}
                  </p>
                  <p className="text-[11px] text-[var(--color-ink-muted)]">
                    réalisés ({ecarts.synthese.plansSemisAvecReel} appariés)
                  </p>
                </Card>

                <Card padding="sm">
                  <p className="text-xs font-medium text-[var(--color-ink-muted)]">
                    Écart moyen semis
                  </p>
                  <p className="mt-1 text-2xl font-bold text-[var(--color-eau)]">
                    {ecarts.synthese.ecartMoyenJoursSemis !== null
                      ? `${ecarts.synthese.ecartMoyenJoursSemis > 0 ? "+" : ""}${ecarts.synthese.ecartMoyenJoursSemis} j`
                      : "—"}
                  </p>
                  <p className="text-[11px] text-[var(--color-ink-muted)]">
                    réel vs date prévue
                  </p>
                </Card>

                <Card padding="sm">
                  <p className="text-xs font-medium text-[var(--color-foret)]">
                    Affectations conformes
                  </p>
                  <p className="mt-1 text-2xl font-bold text-[var(--color-foret)]">
                    {ecarts.synthese.affectationsConformes}/
                    {ecarts.synthese.totalAffectations}
                  </p>
                  <p className="text-[11px] text-[var(--color-ink-muted)]">
                    bonne variété en place
                  </p>
                </Card>

                <Card padding="sm">
                  <p className="text-xs font-medium text-[#8A4F10]">
                    Écarts d&apos;occupation
                  </p>
                  <p className="mt-1 text-2xl font-bold text-[var(--color-ambre)]">
                    {ecarts.synthese.affectationsVarieteDifferente +
                      ecarts.synthese.affectationsNonOccupees}
                  </p>
                  <p className="text-[11px] text-[var(--color-ink-muted)]">
                    {ecarts.synthese.affectationsVarieteDifferente} autre var. ·{" "}
                    {ecarts.synthese.affectationsNonOccupees} vide(s)
                  </p>
                </Card>

                <Card padding="sm">
                  <p className="text-xs font-medium text-[var(--color-pousse)]">
                    Récoltes suivies
                  </p>
                  <p className="mt-1 text-2xl font-bold text-[var(--color-pousse)]">
                    {ecarts.synthese.totalRecoltesEnregistrees}
                  </p>
                  <p className="text-[11px] text-[var(--color-ink-muted)]">
                    sur emplacements planifiés
                  </p>
                </Card>
              </div>

              {/* Section A : Plans de semis vs Semis réels */}
              <Card padding="md">
                <CardHeader>
                  <div>
                    <CardTitle>
                      Plans de semis vs Semis réels ({ecarts.ecartsSemis.length}
                      )
                    </CardTitle>
                    <CardDescription>
                      Compare les dates, quantités et jalons (germination,
                      récolte) prévus au calendrier avec les semis réellement
                      effectués.
                    </CardDescription>
                  </div>
                </CardHeader>

                <CardContent>
                  {ecarts.ecartsSemis.length === 0 ? (
                    <EmptyState
                      title="Aucun plan de semis à comparer"
                      description="Créez des plans dans le calendrier de semis pour mesurer les écarts avec la réalité."
                      icon={<CalendarDays className="h-5 w-5" />}
                    />
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[780px] border-collapse text-left text-xs sm:text-sm">
                        <thead>
                          <tr className="border-b border-[var(--color-border)] text-xs font-semibold text-[var(--color-ink-muted)] uppercase">
                            <th className="py-2.5 pr-3">Variété &amp; Cible</th>
                            <th className="px-3 py-2.5">Semis prévu / réel</th>
                            <th className="px-3 py-2.5">Quantité</th>
                            <th className="px-3 py-2.5">Germination</th>
                            <th className="px-3 py-2.5">Récolte</th>
                            <th className="py-2.5 pl-3">Statut</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--color-border)]">
                          {ecarts.ecartsSemis.map((row) => {
                            const ecartSemis = formatEcartJours(
                              row.ecartJoursSemis,
                            );
                            const ecartGerm = formatEcartJours(
                              row.ecartJoursGermination,
                            );
                            const ecartRec = formatEcartJours(
                              row.ecartJoursRecolte,
                            );
                            const cible =
                              row.mode === "plateau"
                                ? `Plateau ${row.plateauCibleNumero ?? "?"}`
                                : row.emplacementCible?.libelle ?? "Direct";

                            return (
                              <tr
                                key={row.planSemisId}
                                className="hover:bg-[var(--color-surface)]/70"
                              >
                                <td className="py-2.5 pr-3 align-top">
                                  <div className="font-semibold text-[var(--color-ink)]">
                                    {row.varieteNom}
                                  </div>
                                  <div className="text-xs text-[var(--color-ink-muted)]">
                                    {row.cultureNom} · {cible}
                                  </div>
                                  {row.cibleConforme !== null && (
                                    <span
                                      className={`mt-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium ${
                                        row.cibleConforme
                                          ? "bg-[var(--color-foret-light)] text-[var(--color-foret-dark)]"
                                          : "bg-[var(--color-ambre-light)] text-[#8A4F10]"
                                      }`}
                                    >
                                      {row.cibleConforme
                                        ? "Cible conforme"
                                        : "Autre cible utilisée"}
                                    </span>
                                  )}
                                </td>

                                <td className="px-3 py-2.5 align-top">
                                  <div className="text-xs">
                                    Prévu :{" "}
                                    <strong>
                                      {formatDateFr(row.datePrevue)}
                                    </strong>
                                  </div>
                                  <div className="text-xs text-[var(--color-ink-muted)]">
                                    Réel : {formatDateFr(row.dateReelle)}
                                  </div>
                                  <span
                                    className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${ecartSemis.className}`}
                                  >
                                    {ecartSemis.label}
                                  </span>
                                </td>

                                <td className="px-3 py-2.5 align-top text-xs">
                                  <div>
                                    Prévue : <strong>{row.quantitePrevue}</strong>
                                  </div>
                                  <div>Réelle : {row.quantiteReelle}</div>
                                  <div
                                    className={`font-semibold ${
                                      row.ecartQuantite === 0
                                        ? "text-[var(--color-foret)]"
                                        : row.ecartQuantite > 0
                                          ? "text-[var(--color-eau)]"
                                          : "text-[#8A4F10]"
                                    }`}
                                  >
                                    Écart :{" "}
                                    {row.ecartQuantite > 0 ? "+" : ""}
                                    {row.ecartQuantite}
                                  </div>
                                </td>

                                <td className="px-3 py-2.5 align-top text-xs">
                                  <div>
                                    Cible :{" "}
                                    {formatDateFr(row.dateCibleGermination)}
                                  </div>
                                  <div className="text-[var(--color-ink-muted)]">
                                    Réel :{" "}
                                    {formatDateFr(row.dateReelleGermination)}
                                  </div>
                                  {row.ecartJoursGermination !== null && (
                                    <span
                                      className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${ecartGerm.className}`}
                                    >
                                      {ecartGerm.label}
                                    </span>
                                  )}
                                </td>

                                <td className="px-3 py-2.5 align-top text-xs">
                                  <div>
                                    Cible : {formatDateFr(row.dateCibleRecolte)}
                                  </div>
                                  <div className="text-[var(--color-ink-muted)]">
                                    Réel : {formatDateFr(row.dateReelleRecolte)}
                                  </div>
                                  {row.ecartJoursRecolte !== null && (
                                    <span
                                      className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${ecartRec.className}`}
                                    >
                                      {ecartRec.label}
                                    </span>
                                  )}
                                </td>

                                <td className="py-2.5 pl-3 align-top">
                                  <span className="inline-flex rounded-full bg-[var(--color-surface)] px-2.5 py-0.5 text-xs font-semibold text-[var(--color-ink)]">
                                    {row.statut}
                                  </span>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Section B : Affectations planifiées vs Occupation & Récoltes */}
              <Card padding="md">
                <CardHeader>
                  <div>
                    <CardTitle>
                      Affectations du plan d&apos;occupation vs Réel (
                      {ecarts.ecartsOccupation.length})
                    </CardTitle>
                    <CardDescription>
                      {ecarts.planOccupationReference
                        ? `Plan de référence : #${ecarts.planOccupationReference.id} (${ecarts.planOccupationReference.statutValidation}, créé le ${formatDateFr(ecarts.planOccupationReference.dateCreation)}${ecarts.planOccupationReference.dateValidation ? `, validé le ${formatDateFr(ecarts.planOccupationReference.dateValidation)}` : ""}).`
                        : "Aucun plan d'occupation validé trouvé. Validez un plan dans le Studio Plan IA pour suivre les écarts d'occupation."}
                    </CardDescription>
                  </div>
                </CardHeader>

                <CardContent>
                  {ecarts.ecartsOccupation.length === 0 ? (
                    <EmptyState
                      title="Aucune affectation planifiée à comparer"
                      description="Sélectionnez un plan d'occupation comportant des affectations ou validez votre plan dans le Studio IA."
                      icon={<Sprout className="h-5 w-5" />}
                      action={
                        <Link
                          href="/planification/occupation"
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--color-graine)] px-4 py-2 text-sm font-semibold text-white"
                        >
                          <Sparkles className="h-4 w-4" aria-hidden="true" />
                          <span>Ouvrir le Studio Plan IA</span>
                        </Link>
                      }
                    />
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[780px] border-collapse text-left text-xs sm:text-sm">
                        <thead>
                          <tr className="border-b border-[var(--color-border)] text-xs font-semibold text-[var(--color-ink-muted)] uppercase">
                            <th className="py-2.5 pr-3">Emplacement</th>
                            <th className="px-3 py-2.5">Variété planifiée</th>
                            <th className="px-3 py-2.5">
                              Période prévue / réelle
                            </th>
                            <th className="px-3 py-2.5">Conformité</th>
                            <th className="py-2.5 pl-3">Récoltes réelles</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[var(--color-border)]">
                          {ecarts.ecartsOccupation.map((aff) => {
                            const conf = formatStatutConformite(
                              aff.statutConformite,
                            );
                            const ecartDeb = formatEcartJours(
                              aff.ecartJoursDebut,
                            );

                            return (
                              <tr
                                key={aff.affectationId}
                                className="hover:bg-[var(--color-surface)]/70"
                              >
                                <td className="py-2.5 pr-3 align-top">
                                  <div className="font-semibold text-[var(--color-ink)]">
                                    {aff.emplacement.libelle}
                                  </div>
                                  <div className="text-[11px] text-[var(--color-ink-muted)]">
                                    {aff.emplacement.type}
                                  </div>
                                </td>

                                <td className="px-3 py-2.5 align-top">
                                  <div className="font-semibold text-[var(--color-ink)]">
                                    {aff.varieteNom}
                                  </div>
                                  <div className="text-xs text-[var(--color-ink-muted)]">
                                    {aff.cultureNom}
                                  </div>
                                </td>

                                <td className="px-3 py-2.5 align-top text-xs">
                                  <div>
                                    Prévu :{" "}
                                    <strong>
                                      {formatDateFr(aff.dateDebutPrevue)} →{" "}
                                      {formatDateFr(aff.dateFinPrevue)}
                                    </strong>
                                  </div>
                                  <div className="text-[var(--color-ink-muted)]">
                                    Réel :{" "}
                                    {aff.dateDebutReelle
                                      ? `${formatDateFr(aff.dateDebutReelle)} → ${aff.dateFinReelle ? formatDateFr(aff.dateFinReelle) : "en cours"}`
                                      : "—"}
                                  </div>
                                  {aff.ecartJoursDebut !== null && (
                                    <span
                                      className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${ecartDeb.className}`}
                                    >
                                      Début : {ecartDeb.label}
                                    </span>
                                  )}
                                </td>

                                <td className="px-3 py-2.5 align-top">
                                  <span
                                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${conf.className}`}
                                  >
                                    {aff.statutConformite === "conforme" && (
                                      <CheckCircle2
                                        className="h-3.5 w-3.5"
                                        aria-hidden="true"
                                      />
                                    )}
                                    {conf.label}
                                  </span>
                                  {aff.occupationsReelles.length > 0 && (
                                    <div className="mt-1 space-y-0.5 text-[11px] text-[var(--color-ink-muted)]">
                                      {aff.occupationsReelles.map((o, i) => (
                                        <div key={i}>
                                          Réel : {o.varieteNom} ({o.etat})
                                        </div>
                                      ))}
                                    </div>
                                  )}
                                </td>

                                <td className="py-2.5 pl-3 align-top text-xs">
                                  {aff.recoltes.nombreRecoltes > 0 ? (
                                    <div>
                                      <div className="font-bold text-[var(--color-foret)]">
                                        {aff.recoltes.quantiteTotale}{" "}
                                        {aff.recoltes.uniteRecolte}
                                      </div>
                                      <div className="text-[11px] text-[var(--color-ink-muted)]">
                                        {aff.recoltes.nombreRecoltes} récolte
                                        {aff.recoltes.nombreRecoltes > 1
                                          ? "s"
                                          : ""}
                                        {aff.recoltes.premiereDate &&
                                          ` (${formatDateFr(aff.recoltes.premiereDate)})`}
                                      </div>
                                    </div>
                                  ) : (
                                    <span className="text-[var(--color-ink-muted)]">
                                      Aucune récolte
                                    </span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </CardContent>
              </Card>
            </>
          )}
        </div>
      )}
    </div>
  );
}
