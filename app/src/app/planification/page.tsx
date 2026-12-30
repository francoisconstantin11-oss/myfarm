"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Calendar,
  CalendarDays,
  CheckCircle2,
  Filter,
  GitCompareArrows,
  Pencil,
  Plus,
  RefreshCw,
  ShoppingCart,
  Sparkles,
  Sprout,
  Trash2,
  XCircle,
} from "lucide-react";
import type {
  ModeSemis,
  StatutPlanSemis,
  UniteQuantiteGraines,
} from "@/db/schema/00-enums";
import type { VarieteEnrichie } from "@/modules/cultures-semences/queries";
import type {
  EmplacementListeItem,
  PlateauOccupationVue,
} from "@/modules/emplacements/queries";
import type { PlanSemisEnrichi } from "@/modules/planification/queries";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  EmptyState,
  Modal,
  ToastBanner,
  apiFetch,
  formatDateFr,
  todayIsoClient,
  useToast,
} from "@/components/ui";

const STATUT_STYLES: Record<
  StatutPlanSemis,
  { label: string; bg: string; text: string; border: string }
> = {
  planifié: {
    label: "Planifié",
    bg: "bg-[var(--color-ambre-light)]",
    text: "text-[#8A4F10]",
    border: "border-[var(--color-ambre)]/40",
  },
  réalisé: {
    label: "Réalisé",
    bg: "bg-[var(--color-foret-light)]",
    text: "text-[var(--color-foret-dark)]",
    border: "border-[var(--color-foret)]/30",
  },
  annulé: {
    label: "Annulé",
    bg: "bg-gray-100",
    text: "text-gray-600",
    border: "border-gray-300",
  },
};

const MOIS_LONGS_FR = [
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

function formaterMoisAnneeTitre(dateIso: string): string {
  const match = /^(\d{4})-(\d{2})/.exec(dateIso);
  if (!match) return "Autre période";
  const moisIdx = Number(match[2]) - 1;
  const moisNom = MOIS_LONGS_FR[moisIdx] ?? match[2];
  return `${moisNom} ${match[1]}`;
}

function libelleEmplacementDirect(emp: EmplacementListeItem): string {
  if (emp.type === "seau") {
    return `${emp.tourNumero ?? `Tour #${emp.tourId ?? "?"}`} — Seau${emp.nom ? ` (${emp.nom})` : ""}`;
  }
  if (emp.type === "zone de bac") {
    return `${emp.bacNumero ?? `Bac #${emp.bacId ?? "?"}`} — ${emp.nom ?? `Zone ${emp.ordre ?? emp.id}`}`;
  }
  return `Emplacement #${emp.id}`;
}

interface PlanSemisFormState {
  varieteId: string;
  datePrevue: string;
  mode: ModeSemis;
  plateauCibleId: string;
  emplacementCibleId: string;
  quantite: string;
  dateCibleGermination: string;
  dateCibleRecolte: string;
}

function createEmptyFormState(
  defaultVarieteId = "",
  defaultPlateauId = "",
): PlanSemisFormState {
  return {
    varieteId: defaultVarieteId,
    datePrevue: todayIsoClient(),
    mode: "plateau",
    plateauCibleId: defaultPlateauId,
    emplacementCibleId: "",
    quantite: "6",
    dateCibleGermination: "",
    dateCibleRecolte: "",
  };
}

export default function PlanificationSemisPage() {
  const toast = useToast();

  // Données chargées
  const [plans, setPlans] = useState<PlanSemisEnrichi[]>([]);
  const [varietes, setVarietes] = useState<VarieteEnrichie[]>([]);
  const [plateaux, setPlateaux] = useState<PlateauOccupationVue[]>([]);
  const [emplacementsDirects, setEmplacementsDirects] = useState<
    EmplacementListeItem[]
  >([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filtres F-PA-05
  const [filtreStatut, setFiltreStatut] = useState<"" | StatutPlanSemis>("");
  const [filtreMode, setFiltreMode] = useState<"" | ModeSemis>("");
  const [filtreVarieteId, setFiltreVarieteId] = useState<string>("");
  const [filtreDateDebut, setFiltreDateDebut] = useState<string>("");
  const [filtreDateFin, setFiltreDateFin] = useState<string>("");

  // Modale création / édition Plan de semis (F-PA-01)
  const [formModalOpen, setFormModalOpen] = useState(false);
  const [editingPlanId, setEditingPlanId] = useState<number | null>(null);
  const [form, setForm] = useState<PlanSemisFormState>(() =>
    createEmptyFormState(),
  );
  const [formSubmitting, setFormSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Action statut / suppression
  const [busyPlanId, setBusyPlanId] = useState<number | null>(null);

  // Modale créer achat de graines pré-rempli (F-AC-01)
  const [achatPlan, setAchatPlan] = useState<PlanSemisEnrichi | null>(null);
  const [achatQuantite, setAchatQuantite] = useState("");
  const [achatUnite, setAchatUnite] =
    useState<UniteQuantiteGraines>("graines");
  const [achatDateCible, setAchatDateCible] = useState("");
  const [achatSubmitting, setAchatSubmitting] = useState(false);
  const [achatError, setAchatError] = useState<string | null>(null);

  const chargerReferentiels = useCallback(async () => {
    const [varRes, platRes, empRes] = await Promise.all([
      apiFetch<{ items: VarieteEnrichie[] }>("/api/varietes"),
      apiFetch<{ plateaux: PlateauOccupationVue[] }>("/api/plateaux"),
      apiFetch<{ emplacements: EmplacementListeItem[] }>("/api/emplacements"),
    ]);

    setVarietes(varRes.items ?? []);
    setPlateaux(platRes.plateaux ?? []);
    setEmplacementsDirects(
      (empRes.emplacements ?? []).filter(
        (e) => e.type === "zone de bac" || e.type === "seau",
      ),
    );
  }, []);

  const chargerPlans = useCallback(async () => {
    const params = new URLSearchParams();
    if (filtreStatut) params.set("statut", filtreStatut);
    if (filtreMode) params.set("mode", filtreMode);
    if (filtreVarieteId) params.set("varieteId", filtreVarieteId);
    if (filtreDateDebut) params.set("dateDebut", filtreDateDebut);
    if (filtreDateFin) params.set("dateFin", filtreDateFin);

    const qs = params.toString();
    const res = await apiFetch<{ items: PlanSemisEnrichi[] }>(
      `/api/plans-semis${qs ? `?${qs}` : ""}`,
    );
    setPlans(res.items ?? []);
  }, [
    filtreDateDebut,
    filtreDateFin,
    filtreMode,
    filtreStatut,
    filtreVarieteId,
  ]);

  const chargerTout = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      await Promise.all([chargerReferentiels(), chargerPlans()]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Impossible de charger le calendrier de semis.",
      );
    } finally {
      setLoading(false);
    }
  }, [chargerPlans, chargerReferentiels]);

  useEffect(() => {
    void chargerTout();
  }, [chargerTout]);

  // Compteurs rapides
  const stats = useMemo(() => {
    let planifies = 0;
    let realises = 0;
    let annules = 0;
    for (const p of plans) {
      if (p.statut === "planifié") planifies += 1;
      else if (p.statut === "réalisé") realises += 1;
      else if (p.statut === "annulé") annules += 1;
    }
    return { total: plans.length, planifies, realises, annules };
  }, [plans]);

  // Groupement chronologique par mois pour lecture type calendrier
  const plansParMois = useMemo(() => {
    const map = new Map<
      string,
      { label: string; items: PlanSemisEnrichi[] }
    >();
    for (const item of plans) {
      const key = item.datePrevue.slice(0, 7);
      const group = map.get(key) ?? {
        label: formaterMoisAnneeTitre(item.datePrevue),
        items: [],
      };
      group.items.push(item);
      map.set(key, group);
    }
    return Array.from(map.entries());
  }, [plans]);

  const ouvrirCreation = () => {
    setEditingPlanId(null);
    setFormError(null);
    setForm(
      createEmptyFormState(
        varietes[0] ? String(varietes[0].id) : "",
        plateaux[0] ? String(plateaux[0].id) : "",
      ),
    );
    setFormModalOpen(true);
  };

  const ouvrirEdition = (plan: PlanSemisEnrichi) => {
    setEditingPlanId(plan.id);
    setFormError(null);
    setForm({
      varieteId: String(plan.varieteId),
      datePrevue: plan.datePrevue,
      mode: plan.mode,
      plateauCibleId: plan.plateauCibleId ? String(plan.plateauCibleId) : "",
      emplacementCibleId: plan.emplacementCibleId
        ? String(plan.emplacementCibleId)
        : "",
      quantite: String(plan.quantite),
      dateCibleGermination: plan.dateCibleGermination ?? "",
      dateCibleRecolte: plan.dateCibleRecolte ?? "",
    });
    setFormModalOpen(true);
  };

  const handleSubmitForm = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);

    const varieteIdNum = Number(form.varieteId);
    const quantiteNum = Number(form.quantite);

    if (!Number.isInteger(varieteIdNum) || varieteIdNum <= 0) {
      setFormError("Veuillez sélectionner une variété.");
      return;
    }
    if (!form.datePrevue) {
      setFormError("La date prévue du semis est obligatoire.");
      return;
    }
    if (!Number.isInteger(quantiteNum) || quantiteNum <= 0) {
      setFormError("La quantité doit être un nombre entier strictement positif.");
      return;
    }

    const plateauCibleId =
      form.mode === "plateau" && form.plateauCibleId
        ? Number(form.plateauCibleId)
        : null;
    const emplacementCibleId =
      form.mode === "direct" && form.emplacementCibleId
        ? Number(form.emplacementCibleId)
        : null;

    if (form.mode === "plateau" && !plateauCibleId) {
      setFormError("Veuillez sélectionner un plateau de semis cible.");
      return;
    }
    if (form.mode === "direct" && !emplacementCibleId) {
      setFormError(
        "Veuillez sélectionner une zone de bac ou un seau pour le semis direct.",
      );
      return;
    }

    const payload = {
      varieteId: varieteIdNum,
      datePrevue: form.datePrevue,
      mode: form.mode,
      plateauCibleId,
      emplacementCibleId,
      quantite: quantiteNum,
      dateCibleGermination: form.dateCibleGermination || null,
      dateCibleRecolte: form.dateCibleRecolte || null,
    };

    setFormSubmitting(true);
    try {
      if (editingPlanId !== null) {
        await apiFetch<PlanSemisEnrichi>(`/api/plans-semis/${editingPlanId}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        toast.success("Plan de semis mis à jour.");
      } else {
        await apiFetch<PlanSemisEnrichi>("/api/plans-semis", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        toast.success("Plan de semis enregistré dans le calendrier.");
      }
      setFormModalOpen(false);
      await chargerPlans();
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : "Erreur lors de l'enregistrement du plan de semis.",
      );
    } finally {
      setFormSubmitting(false);
    }
  };

  const handleChangerStatut = async (
    plan: PlanSemisEnrichi,
    statut: "réalisé" | "annulé",
  ) => {
    setBusyPlanId(plan.id);
    try {
      await apiFetch<PlanSemisEnrichi>(`/api/plans-semis/${plan.id}`, {
        method: "PATCH",
        body: JSON.stringify({ statut }),
      });
      toast.success(
        statut === "réalisé"
          ? `Plan de semis #${plan.id} (${plan.varieteNom}) marqué comme réalisé.`
          : `Plan de semis #${plan.id} (${plan.varieteNom}) annulé.`,
      );
      await chargerPlans();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Impossible de mettre à jour le statut.",
      );
    } finally {
      setBusyPlanId(null);
    }
  };

  const handleSupprimerPlan = async (plan: PlanSemisEnrichi) => {
    setBusyPlanId(plan.id);
    try {
      await apiFetch(`/api/plans-semis/${plan.id}`, { method: "DELETE" });
      toast.info(`Plan de semis #${plan.id} supprimé.`);
      await chargerPlans();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Impossible de supprimer le plan de semis.",
      );
    } finally {
      setBusyPlanId(null);
    }
  };

  const ouvrirModaleAchat = (plan: PlanSemisEnrichi) => {
    setAchatPlan(plan);
    setAchatQuantite(String(plan.quantite));
    setAchatUnite("graines");
    setAchatDateCible(plan.datePrevue);
    setAchatError(null);
  };

  const handleCreerAchatGraines = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!achatPlan) return;
    setAchatError(null);

    const q = Number(achatQuantite);
    if (!Number.isFinite(q) || q <= 0) {
      setAchatError("La quantité à acheter doit être strictement positive.");
      return;
    }
    if (!achatDateCible) {
      setAchatError("La date cible d'achat est obligatoire.");
      return;
    }

    setAchatSubmitting(true);
    try {
      await apiFetch("/api/achats", {
        method: "POST",
        body: JSON.stringify({
          type: "graine",
          varieteId: achatPlan.varieteId,
          quantite: q,
          unite: achatUnite,
          dateCible: achatDateCible,
          origine: "planification",
          planSemisId: achatPlan.id,
        }),
      });
      toast.success(
        `Achat de graines créé pour ${achatPlan.varieteNom} (lié au plan #${achatPlan.id}).`,
      );
      setAchatPlan(null);
    } catch (err) {
      setAchatError(
        err instanceof Error
          ? err.message
          : "Impossible de créer l'achat de graines.",
      );
    } finally {
      setAchatSubmitting(false);
    }
  };

  const reinitialiserFiltres = () => {
    setFiltreStatut("");
    setFiltreMode("");
    setFiltreVarieteId("");
    setFiltreDateDebut("");
    setFiltreDateFin("");
  };

  const hasActiveFilters = Boolean(
    filtreStatut ||
      filtreMode ||
      filtreVarieteId ||
      filtreDateDebut ||
      filtreDateFin,
  );

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:px-6 lg:px-8">
      {/* En-tête + navigation des 3 sous-sections Planification */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold tracking-wider text-[var(--color-foret)] uppercase">
            Domaine Planification
          </p>
          <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-[var(--color-ink)] sm:text-3xl">
            Calendrier de semis
          </h1>
          <p className="mt-1 text-sm text-[var(--color-ink-muted)]">
            Planifiez vos semis en plateau ou en semis direct, suivez leur
            réalisation et anticipez les achats de graines.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            icon={<RefreshCw className="h-4 w-4" />}
            onClick={() => void chargerTout()}
            disabled={loading}
          >
            Actualiser
          </Button>
          <Button
            variant="primary"
            icon={<Plus className="h-4 w-4" />}
            onClick={ouvrirCreation}
          >
            Planifier un semis
          </Button>
        </div>
      </div>

      {/* Navigation vers les 3 sous-sections */}
      <nav
        aria-label="Sous-sections Planification"
        className="flex flex-wrap gap-2 rounded-2xl border border-[var(--color-border)] bg-white p-1.5 shadow-xs"
      >
        <Link
          href="/planification"
          aria-current="page"
          className="inline-flex items-center gap-2 rounded-xl bg-[var(--color-foret)] px-3.5 py-2 text-sm font-semibold text-white shadow-xs"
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
          className="inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold text-[var(--color-ink-muted)] transition-colors hover:bg-[var(--color-foret-light)] hover:text-[var(--color-foret)]"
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

      {/* Synthèse KPI */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card padding="sm">
          <p className="text-xs font-medium text-[var(--color-ink-muted)]">
            Total affiché
          </p>
          <p className="mt-1 text-2xl font-bold text-[var(--color-ink)]">
            {stats.total}
          </p>
        </Card>
        <Card padding="sm">
          <p className="text-xs font-medium text-[#8A4F10]">À semer</p>
          <p className="mt-1 text-2xl font-bold text-[var(--color-ambre)]">
            {stats.planifies}
          </p>
        </Card>
        <Card padding="sm">
          <p className="text-xs font-medium text-[var(--color-foret)]">
            Réalisés
          </p>
          <p className="mt-1 text-2xl font-bold text-[var(--color-foret)]">
            {stats.realises}
          </p>
        </Card>
        <Card padding="sm">
          <p className="text-xs font-medium text-gray-500">Annulés</p>
          <p className="mt-1 text-2xl font-bold text-gray-600">
            {stats.annules}
          </p>
        </Card>
      </div>

      {/* Filtres F-PA-05 */}
      <Card padding="sm">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--color-ink)]">
            <Filter
              className="h-4 w-4 text-[var(--color-foret)]"
              aria-hidden="true"
            />
            <span>Filtres du calendrier</span>
          </div>
          {hasActiveFilters && (
            <Button
              variant="ghost"
              size="xs"
              onClick={reinitialiserFiltres}
            >
              Réinitialiser
            </Button>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label
              htmlFor="filtre-statut"
              className="mb-1 block text-xs font-medium text-[var(--color-ink-muted)]"
            >
              Statut
            </label>
            <select
              id="filtre-statut"
              value={filtreStatut}
              onChange={(e) =>
                setFiltreStatut(e.target.value as "" | StatutPlanSemis)
              }
              className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
            >
              <option value="">Tous les statuts</option>
              <option value="planifié">Planifié</option>
              <option value="réalisé">Réalisé</option>
              <option value="annulé">Annulé</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="filtre-mode"
              className="mb-1 block text-xs font-medium text-[var(--color-ink-muted)]"
            >
              Mode de semis
            </label>
            <select
              id="filtre-mode"
              value={filtreMode}
              onChange={(e) => setFiltreMode(e.target.value as "" | ModeSemis)}
              className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
            >
              <option value="">Tous les modes</option>
              <option value="plateau">En plateau (24 alvéoles)</option>
              <option value="direct">Semis direct (bac / seau)</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="filtre-variete"
              className="mb-1 block text-xs font-medium text-[var(--color-ink-muted)]"
            >
              Variété
            </label>
            <select
              id="filtre-variete"
              value={filtreVarieteId}
              onChange={(e) => setFiltreVarieteId(e.target.value)}
              className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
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
              htmlFor="filtre-date-debut"
              className="mb-1 block text-xs font-medium text-[var(--color-ink-muted)]"
            >
              À partir du
            </label>
            <input
              id="filtre-date-debut"
              type="date"
              value={filtreDateDebut}
              onChange={(e) => setFiltreDateDebut(e.target.value)}
              className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="filtre-date-fin"
              className="mb-1 block text-xs font-medium text-[var(--color-ink-muted)]"
            >
              Jusqu&apos;au
            </label>
            <input
              id="filtre-date-fin"
              type="date"
              value={filtreDateFin}
              onChange={(e) => setFiltreDateFin(e.target.value)}
              className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
            />
          </div>
        </div>
      </Card>

      {/* Liste / Calendrier groupé par mois */}
      {loading ? (
        <Card>
          <div className="flex items-center justify-center py-12 text-sm text-[var(--color-ink-muted)]">
            Chargement du calendrier de semis…
          </div>
        </Card>
      ) : plansParMois.length === 0 ? (
        <EmptyState
          title="Aucun plan de semis trouvé"
          description={
            hasActiveFilters
              ? "Essayez d'élargir vos filtres ou de les réinitialiser."
              : "Planifiez votre premier semis en plateau ou en semis direct pour préparer la saison."
          }
          icon={<Calendar className="h-5 w-5" />}
          action={
            <Button
              variant="primary"
              icon={<Plus className="h-4 w-4" />}
              onClick={ouvrirCreation}
            >
              Planifier un semis
            </Button>
          }
        />
      ) : (
        <div className="space-y-5">
          {plansParMois.map(([monthKey, group]) => (
            <section key={monthKey} className="space-y-3">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[var(--color-foret-light)] px-3 py-1 text-xs font-bold tracking-wide text-[var(--color-foret-dark)] uppercase">
                  <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                  {group.label}
                </span>
                <span className="text-xs text-[var(--color-ink-muted)]">
                  {group.items.length} semis prévu
                  {group.items.length > 1 ? "s" : ""}
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3">
                {group.items.map((plan) => {
                  const style = STATUT_STYLES[plan.statut];
                  const isBusy = busyPlanId === plan.id;
                  const cibleLabel =
                    plan.mode === "plateau"
                      ? `Plateau ${plan.plateauCibleNumero ?? `#${plan.plateauCibleId ?? "?"}`}`
                      : plan.emplacementCible?.libelle ??
                        `Emplacement #${plan.emplacementCibleId ?? "?"}`;

                  return (
                    <Card key={plan.id} padding="sm">
                      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                        {/* Infos principales */}
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-lg bg-[var(--color-surface)] px-2.5 py-1 text-xs font-bold text-[var(--color-ink)]">
                              {formatDateFr(plan.datePrevue)}
                            </span>
                            <span
                              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${style.bg} ${style.text} ${style.border}`}
                            >
                              {style.label}
                            </span>
                            <span
                              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                                plan.mode === "plateau"
                                  ? "bg-[var(--color-eau-light)] text-[#145D73]"
                                  : "bg-[var(--color-pousse-light)] text-[var(--color-foret-dark)]"
                              }`}
                            >
                              {plan.mode === "plateau"
                                ? "Semis en plateau"
                                : "Semis direct"}
                            </span>
                            <span className="text-xs text-[var(--color-ink-muted)]">
                              Plan #{plan.id}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                            <h2 className="text-base font-semibold text-[var(--color-ink)]">
                              {plan.varieteNom}
                            </h2>
                            <span className="text-xs text-[var(--color-ink-muted)]">
                              ({plan.cultureNom})
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--color-ink-muted)]">
                            <span>
                              <strong className="text-[var(--color-ink)]">
                                Quantité :
                              </strong>{" "}
                              {plan.quantite}{" "}
                              {plan.mode === "plateau"
                                ? `alvéole${plan.quantite > 1 ? "s" : ""}`
                                : `graine${plan.quantite > 1 ? "s" : ""}`}
                            </span>
                            <span>
                              <strong className="text-[var(--color-ink)]">
                                Cible :
                              </strong>{" "}
                              {cibleLabel}
                            </span>
                            {plan.dateCibleGermination && (
                              <span>
                                <strong className="text-[var(--color-ink)]">
                                  Germination cible :
                                </strong>{" "}
                                {formatDateFr(plan.dateCibleGermination)}
                              </span>
                            )}
                            {plan.dateCibleRecolte && (
                              <span>
                                <strong className="text-[var(--color-ink)]">
                                  Récolte cible :
                                </strong>{" "}
                                {formatDateFr(plan.dateCibleRecolte)}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Actions par ligne */}
                        <div className="flex flex-wrap items-center gap-2 border-t border-[var(--color-border)] pt-2.5 lg:border-t-0 lg:pt-0">
                          {plan.statut === "planifié" && (
                            <>
                              <Button
                                variant="primary"
                                size="xs"
                                loading={isBusy}
                                icon={<CheckCircle2 className="h-3.5 w-3.5" />}
                                onClick={() =>
                                  void handleChangerStatut(plan, "réalisé")
                                }
                              >
                                Réalisé
                              </Button>
                              <Button
                                variant="secondary"
                                size="xs"
                                loading={isBusy}
                                icon={<XCircle className="h-3.5 w-3.5" />}
                                onClick={() =>
                                  void handleChangerStatut(plan, "annulé")
                                }
                              >
                                Annuler
                              </Button>
                            </>
                          )}

                          <Link
                            href="/plants/semis"
                            className="inline-flex min-h-7 items-center gap-1 rounded-lg border border-[var(--color-foret)]/30 bg-[var(--color-foret-light)] px-2.5 py-1 text-xs font-medium text-[var(--color-foret-dark)] transition-colors hover:bg-[var(--color-foret)] hover:text-white"
                          >
                            <Sprout
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            <span>Enregistrer le semis</span>
                            <ArrowRight
                              className="h-3 w-3"
                              aria-hidden="true"
                            />
                          </Link>

                          <Button
                            variant="amber"
                            size="xs"
                            icon={<ShoppingCart className="h-3.5 w-3.5" />}
                            onClick={() => ouvrirModaleAchat(plan)}
                          >
                            Créer achat de graines
                          </Button>

                          <Button
                            variant="ghost"
                            size="xs"
                            aria-label={`Modifier le plan #${plan.id}`}
                            icon={<Pencil className="h-3.5 w-3.5" />}
                            onClick={() => ouvrirEdition(plan)}
                          >
                            Modifier
                          </Button>

                          <Button
                            variant="ghost"
                            size="xs"
                            loading={isBusy}
                            aria-label={`Supprimer le plan #${plan.id}`}
                            icon={
                              <Trash2 className="h-3.5 w-3.5 text-red-600" />
                            }
                            onClick={() => void handleSupprimerPlan(plan)}
                          />
                        </div>
                      </div>
                    </Card>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Lien rapide vers les achats */}
      <Card padding="sm" className="bg-[var(--color-surface)]">
        <CardHeader className="pb-1">
          <div>
            <CardTitle className="text-sm sm:text-base">
              Besoin de vérifier vos commandes de semences ?
            </CardTitle>
            <CardDescription>
              Retrouvez tous les achats générés depuis la planification sur la
              page Achats.
            </CardDescription>
          </div>
          <Link
            href="/achats"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--color-border)] bg-white px-3.5 py-2 text-xs font-semibold text-[var(--color-foret)] transition-colors hover:bg-[var(--color-foret-light)] sm:text-sm"
          >
            <ShoppingCart className="h-4 w-4" aria-hidden="true" />
            <span>Voir les achats</span>
          </Link>
        </CardHeader>
      </Card>

      {/* Modale F-PA-01 : Planifier / Modifier un semis */}
      <Modal
        open={formModalOpen}
        onClose={() => setFormModalOpen(false)}
        title={
          editingPlanId !== null
            ? `Modifier le plan de semis #${editingPlanId}`
            : "Planifier un semis"
        }
        description="Définissez la variété, la date prévue, le mode de semis et la cible (plateau ou bac/seau)."
        size="lg"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setFormModalOpen(false)}
              disabled={formSubmitting}
            >
              Annuler
            </Button>
            <Button
              type="submit"
              form="plan-semis-form"
              variant="primary"
              loading={formSubmitting}
            >
              {editingPlanId !== null
                ? "Enregistrer les modifications"
                : "Enregistrer le plan"}
            </Button>
          </>
        }
      >
        <form
          id="plan-semis-form"
          onSubmit={(e) => void handleSubmitForm(e)}
          className="space-y-4"
        >
          {formError && <ToastBanner type="error" message={formError} />}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label
                htmlFor="ps-variete"
                className="mb-1 block text-sm font-medium text-[var(--color-ink)]"
              >
                Variété *
              </label>
              <select
                id="ps-variete"
                required
                value={form.varieteId}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, varieteId: e.target.value }))
                }
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
              >
                <option value="">Sélectionner une variété…</option>
                {varietes.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.nom} — {v.cultureNom}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="ps-date-prevue"
                className="mb-1 block text-sm font-medium text-[var(--color-ink)]"
              >
                Date prévue du semis *
              </label>
              <input
                id="ps-date-prevue"
                type="date"
                required
                value={form.datePrevue}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, datePrevue: e.target.value }))
                }
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="ps-quantite"
                className="mb-1 block text-sm font-medium text-[var(--color-ink)]"
              >
                Quantité ({form.mode === "plateau" ? "alvéoles" : "graines"}) *
              </label>
              <input
                id="ps-quantite"
                type="number"
                min={1}
                step={1}
                required
                value={form.quantite}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, quantite: e.target.value }))
                }
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
              />
            </div>

            {/* Mode de semis */}
            <div className="sm:col-span-2">
              <span className="mb-1.5 block text-sm font-medium text-[var(--color-ink)]">
                Mode de semis *
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      mode: "plateau",
                      emplacementCibleId: "",
                      plateauCibleId:
                        prev.plateauCibleId ||
                        (plateaux[0] ? String(plateaux[0].id) : ""),
                    }))
                  }
                  className={`rounded-xl border px-3 py-2.5 text-left text-sm font-medium transition-colors ${
                    form.mode === "plateau"
                      ? "border-[var(--color-foret)] bg-[var(--color-foret-light)] text-[var(--color-foret-dark)]"
                      : "border-[var(--color-border)] bg-white text-[var(--color-ink-muted)] hover:bg-[var(--color-surface)]"
                  }`}
                >
                  <div className="font-semibold">En plateau</div>
                  <div className="text-xs opacity-80">
                    Choix d&apos;un plateau 6×4 (24 alvéoles)
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setForm((prev) => ({
                      ...prev,
                      mode: "direct",
                      plateauCibleId: "",
                      emplacementCibleId:
                        prev.emplacementCibleId ||
                        (emplacementsDirects[0]
                          ? String(emplacementsDirects[0].id)
                          : ""),
                    }))
                  }
                  className={`rounded-xl border px-3 py-2.5 text-left text-sm font-medium transition-colors ${
                    form.mode === "direct"
                      ? "border-[var(--color-foret)] bg-[var(--color-foret-light)] text-[var(--color-foret-dark)]"
                      : "border-[var(--color-border)] bg-white text-[var(--color-ink-muted)] hover:bg-[var(--color-surface)]"
                  }`}
                >
                  <div className="font-semibold">Semis direct</div>
                  <div className="text-xs opacity-80">
                    Choix d&apos;une zone de bac ou d&apos;un seau
                  </div>
                </button>
              </div>
            </div>

            {/* Cible conditionnelle selon le mode */}
            {form.mode === "plateau" ? (
              <div className="sm:col-span-2">
                <label
                  htmlFor="ps-plateau"
                  className="mb-1 block text-sm font-medium text-[var(--color-ink)]"
                >
                  Plateau cible *
                </label>
                <select
                  id="ps-plateau"
                  required
                  value={form.plateauCibleId}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      plateauCibleId: e.target.value,
                    }))
                  }
                  className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
                >
                  <option value="">Sélectionner un plateau…</option>
                  {plateaux.map((p) => (
                    <option key={p.id} value={p.id}>
                      Plateau {p.numero} — {p.statut} ({p.nbAlveolesOccupees}/
                      {p.nbAlveolesTotal} alvéoles occupées)
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div className="sm:col-span-2">
                <label
                  htmlFor="ps-emplacement"
                  className="mb-1 block text-sm font-medium text-[var(--color-ink)]"
                >
                  Zone de bac ou seau cible *
                </label>
                <select
                  id="ps-emplacement"
                  required
                  value={form.emplacementCibleId}
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      emplacementCibleId: e.target.value,
                    }))
                  }
                  className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
                >
                  <option value="">
                    Sélectionner une zone de bac ou un seau…
                  </option>
                  {emplacementsDirects.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {libelleEmplacementDirect(emp)}
                    </option>
                  ))}
                </select>
                {emplacementsDirects.length === 0 && (
                  <p className="mt-1 text-xs text-[#8A4F10]">
                    Aucune zone de bac ni seau trouvé. Découpez un bac sur la
                    page Serre si nécessaire.
                  </p>
                )}
              </div>
            )}

            <div>
              <label
                htmlFor="ps-date-germ"
                className="mb-1 block text-sm font-medium text-[var(--color-ink)]"
              >
                Date cible de germination
              </label>
              <input
                id="ps-date-germ"
                type="date"
                value={form.dateCibleGermination}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    dateCibleGermination: e.target.value,
                  }))
                }
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="ps-date-recolte"
                className="mb-1 block text-sm font-medium text-[var(--color-ink)]"
              >
                Date cible de récolte
              </label>
              <input
                id="ps-date-recolte"
                type="date"
                value={form.dateCibleRecolte}
                onChange={(e) =>
                  setForm((prev) => ({
                    ...prev,
                    dateCibleRecolte: e.target.value,
                  }))
                }
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
              />
            </div>
          </div>
        </form>
      </Modal>

      {/* Modale F-AC-01 : Créer un achat de graines depuis le plan de semis */}
      <Modal
        open={achatPlan !== null}
        onClose={() => setAchatPlan(null)}
        title="Créer un achat de graines"
        description={
          achatPlan
            ? `Achat lié au plan de semis #${achatPlan.id} (${achatPlan.varieteNom} — origine : planification).`
            : undefined
        }
        size="md"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setAchatPlan(null)}
              disabled={achatSubmitting}
            >
              Annuler
            </Button>
            <Button
              type="submit"
              form="achat-depuis-plan-form"
              variant="amber"
              loading={achatSubmitting}
              icon={<ShoppingCart className="h-4 w-4" />}
            >
              Ajouter aux achats à réaliser
            </Button>
          </>
        }
      >
        {achatPlan && (
          <form
            id="achat-depuis-plan-form"
            onSubmit={(e) => void handleCreerAchatGraines(e)}
            className="space-y-4"
          >
            {achatError && <ToastBanner type="error" message={achatError} />}

            <CardContent className="rounded-xl bg-[var(--color-surface)] p-3 text-xs text-[var(--color-ink-muted)]">
              <div className="font-semibold text-[var(--color-ink)]">
                {achatPlan.varieteNom} ({achatPlan.cultureNom})
              </div>
              <div className="mt-1">
                Origine : <strong>planification</strong> · Plan de semis #
                {achatPlan.id} prévu le {formatDateFr(achatPlan.datePrevue)}
              </div>
            </CardContent>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="ac-plan-qte"
                  className="mb-1 block text-sm font-medium text-[var(--color-ink)]"
                >
                  Quantité à acheter *
                </label>
                <input
                  id="ac-plan-qte"
                  type="number"
                  min={achatUnite === "grammes" ? 0.1 : 1}
                  step={achatUnite === "grammes" ? 0.1 : 1}
                  required
                  value={achatQuantite}
                  onChange={(e) => setAchatQuantite(e.target.value)}
                  className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="ac-plan-unite"
                  className="mb-1 block text-sm font-medium text-[var(--color-ink)]"
                >
                  Unité *
                </label>
                <select
                  id="ac-plan-unite"
                  value={achatUnite}
                  onChange={(e) =>
                    setAchatUnite(e.target.value as UniteQuantiteGraines)
                  }
                  className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
                >
                  <option value="graines">graines</option>
                  <option value="grammes">grammes</option>
                </select>
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="ac-plan-date"
                  className="mb-1 block text-sm font-medium text-[var(--color-ink)]"
                >
                  Date cible d&apos;achat *
                </label>
                <input
                  id="ac-plan-date"
                  type="date"
                  required
                  value={achatDateCible}
                  onChange={(e) => setAchatDateCible(e.target.value)}
                  className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
                />
              </div>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
