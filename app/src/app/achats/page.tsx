"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Calendar,
  Check,
  CheckCircle2,
  Filter,
  PackageCheck,
  Plus,
  RefreshCw,
  ShoppingBag,
  ShoppingCart,
  Sprout,
  Trash2,
} from "lucide-react";
import type {
  OrigineAchat,
  StatutAchat,
  TypeAchat,
  TypeSemence,
  UniteAchat,
} from "@/db/schema/00-enums";
import type { AchatEnrichi } from "@/modules/achat/queries";
import type { EnregistrerAchatRealiseResult } from "@/modules/achat/service";
import type {
  FournisseurRecord,
  VarieteEnrichie,
} from "@/modules/cultures-semences/queries";
import type { OccupationSerreVue } from "@/modules/emplacements/queries";
import type { PlanSemisEnrichi } from "@/modules/planification/queries";
import {
  Button,
  Card,
  CardContent,
  EmptyState,
  Modal,
  ToastBanner,
  apiFetch,
  formatDateFr,
  todayIsoClient,
  useToast,
} from "@/components/ui";

interface EmplacementDisponibleOption {
  id: number;
  type: "godet" | "seau" | "zone de bac";
  libelle: string;
  capaciteIllimitee: boolean;
  occupantsActuels: number;
}

interface NouvelAchatFormState {
  type: TypeAchat;
  varieteId: string;
  quantite: string;
  unite: UniteAchat;
  dateCible: string;
  origine: OrigineAchat;
  planSemisId: string;
}

function extraireEmplacementsDisponibles(
  occupation: OccupationSerreVue | null,
): EmplacementDisponibleOption[] {
  if (!occupation) return [];
  const options: EmplacementDisponibleOption[] = [];

  for (const tour of occupation.tours) {
    for (const godet of tour.godets) {
      if (!godet.plantActif) {
        options.push({
          id: godet.id,
          type: "godet",
          libelle: `${tour.numero}-G${godet.position}`,
          capaciteIllimitee: false,
          occupantsActuels: 0,
        });
      }
    }
    if (tour.seau) {
      options.push({
        id: tour.seau.id,
        type: "seau",
        libelle: `${tour.numero}-Seau${tour.seau.nom ? ` (${tour.seau.nom})` : ""}`,
        capaciteIllimitee: true,
        occupantsActuels:
          tour.seau.plantsActifs.length + tour.seau.groupesActifs.length,
      });
    }
  }

  for (const bac of occupation.bacs) {
    for (const zone of bac.zones) {
      options.push({
        id: zone.id,
        type: "zone de bac",
        libelle: `${bac.numero} — ${zone.nom}`,
        capaciteIllimitee: true,
        occupantsActuels: zone.nbOccupants,
      });
    }
  }

  return options;
}

export default function AchatsPage() {
  const toast = useToast();

  // Données chargées
  const [achats, setAchats] = useState<AchatEnrichi[]>([]);
  const [varietes, setVarietes] = useState<VarieteEnrichie[]>([]);
  const [fournisseurs, setFournisseurs] = useState<FournisseurRecord[]>([]);
  const [plansSemis, setPlansSemis] = useState<PlanSemisEnrichi[]>([]);
  const [occupation, setOccupation] = useState<OccupationSerreVue | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filtres F-AC-03
  const [filtreStatut, setFiltreStatut] = useState<"" | StatutAchat>("");
  const [filtreType, setFiltreType] = useState<"" | TypeAchat>("");
  const [filtreOrigine, setFiltreOrigine] = useState<"" | OrigineAchat>("");
  const [filtreVarieteId, setFiltreVarieteId] = useState("");
  const [filtreDateDebut, setFiltreDateDebut] = useState("");
  const [filtreDateFin, setFiltreDateFin] = useState("");

  // Modale Nouvel achat à réaliser (F-AC-01)
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState<NouvelAchatFormState>({
    type: "graine",
    varieteId: "",
    quantite: "20",
    unite: "graines",
    dateCible: todayIsoClient(),
    origine: "manuel",
    planSemisId: "",
  });
  const [createSubmitting, setCreateSubmitting] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Modale Enregistrer l'achat réalisé (F-AC-02)
  const [realiserAchat, setRealiserAchat] = useState<AchatEnrichi | null>(null);
  const [realFournisseurId, setRealFournisseurId] = useState("");
  const [realReference, setRealReference] = useState("");
  const [realDateAchat, setRealDateAchat] = useState(todayIsoClient);
  const [realTypeSemence, setRealTypeSemence] =
    useState<TypeSemence>("fertile");
  const [realDateCibleRecolte, setRealDateCibleRecolte] = useState("");
  const [realEmplacementIds, setRealEmplacementIds] = useState<number[]>([]);
  const [realEmpFilter, setRealEmpFilter] = useState<
    "tous" | "godet" | "seau" | "zone de bac"
  >("tous");
  const [realEmpSearch, setRealEmpSearch] = useState("");
  const [realSubmitting, setRealSubmitting] = useState(false);
  const [realError, setRealError] = useState<string | null>(null);

  const [deletingId, setDeletingId] = useState<number | null>(null);

  const chargerReferentiels = useCallback(async () => {
    const [varRes, fournRes, plansRes, occRes] = await Promise.all([
      apiFetch<{ items: VarieteEnrichie[] }>("/api/varietes"),
      apiFetch<{ items: FournisseurRecord[] }>("/api/fournisseurs"),
      apiFetch<{ items: PlanSemisEnrichi[] }>("/api/plans-semis"),
      apiFetch<OccupationSerreVue>("/api/occupation"),
    ]);

    setVarietes(varRes.items ?? []);
    setFournisseurs(fournRes.items ?? []);
    setPlansSemis(plansRes.items ?? []);
    setOccupation(occRes);
  }, []);

  const chargerAchats = useCallback(async () => {
    const params = new URLSearchParams();
    if (filtreStatut) params.set("statut", filtreStatut);
    if (filtreType) params.set("type", filtreType);
    if (filtreOrigine) params.set("origine", filtreOrigine);
    if (filtreVarieteId) params.set("varieteId", filtreVarieteId);
    if (filtreDateDebut) params.set("dateDebut", filtreDateDebut);
    if (filtreDateFin) params.set("dateFin", filtreDateFin);

    const qs = params.toString();
    const res = await apiFetch<{ items: AchatEnrichi[] }>(
      `/api/achats${qs ? `?${qs}` : ""}`,
    );
    setAchats(res.items ?? []);
  }, [
    filtreDateDebut,
    filtreDateFin,
    filtreOrigine,
    filtreStatut,
    filtreType,
    filtreVarieteId,
  ]);

  const chargerTout = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      await Promise.all([chargerReferentiels(), chargerAchats()]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Impossible de charger la liste des achats.",
      );
    } finally {
      setLoading(false);
    }
  }, [chargerAchats, chargerReferentiels]);

  useEffect(() => {
    void chargerTout();
  }, [chargerTout]);

  // Compteurs KPI
  const stats = useMemo(() => {
    let aAcheter = 0;
    let aAcheterGraines = 0;
    let aAcheterPlants = 0;
    let achetes = 0;
    for (const a of achats) {
      if (a.statut === "à acheter") {
        aAcheter += 1;
        if (a.type === "graine") aAcheterGraines += 1;
        else aAcheterPlants += 1;
      } else {
        achetes += 1;
      }
    }
    return {
      total: achats.length,
      aAcheter,
      aAcheterGraines,
      aAcheterPlants,
      achetes,
    };
  }, [achats]);

  const emplacementsDisponibles = useMemo(
    () => extraireEmplacementsDisponibles(occupation),
    [occupation],
  );

  const emplacementsFiltresModale = useMemo(() => {
    const q = realEmpSearch.trim().toLowerCase();
    return emplacementsDisponibles.filter((emp) => {
      if (realEmpFilter !== "tous" && emp.type !== realEmpFilter) return false;
      if (q && !emp.libelle.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [emplacementsDisponibles, realEmpFilter, realEmpSearch]);

  // Ouvrir modale F-AC-01
  const ouvrirCreation = () => {
    setCreateError(null);
    setCreateForm({
      type: "graine",
      varieteId: varietes[0] ? String(varietes[0].id) : "",
      quantite: "20",
      unite: "graines",
      dateCible: todayIsoClient(),
      origine: "manuel",
      planSemisId: "",
    });
    setCreateOpen(true);
  };

  // Changement de type -> adaptation automatique des unités
  const handleChangeCreateType = (nextType: TypeAchat) => {
    setCreateForm((prev) => ({
      ...prev,
      type: nextType,
      unite:
        nextType === "plant"
          ? "plants"
          : prev.unite === "grammes"
            ? "grammes"
            : "graines",
      quantite:
        nextType === "plant"
          ? String(Math.max(1, Math.round(Number(prev.quantite) || 1)))
          : prev.quantite,
    }));
  };

  const handleSelectPlanSemis = (planIdStr: string) => {
    const plan = plansSemis.find((p) => p.id === Number(planIdStr));
    setCreateForm((prev) => ({
      ...prev,
      planSemisId: planIdStr,
      varieteId: plan ? String(plan.varieteId) : prev.varieteId,
      quantite: plan ? String(plan.quantite) : prev.quantite,
      dateCible: plan ? plan.datePrevue : prev.dateCible,
    }));
  };

  const handleSubmitCreate = async (event: React.FormEvent) => {
    event.preventDefault();
    setCreateError(null);

    const varieteId = Number(createForm.varieteId);
    const quantite = Number(createForm.quantite);

    if (!Number.isInteger(varieteId) || varieteId <= 0) {
      setCreateError("Veuillez sélectionner une variété.");
      return;
    }
    if (!Number.isFinite(quantite) || quantite <= 0) {
      setCreateError("La quantité doit être strictement positive.");
      return;
    }
    if (createForm.type === "plant" && !Number.isInteger(quantite)) {
      setCreateError("Le nombre de plants doit être un entier.");
      return;
    }
    if (!createForm.dateCible) {
      setCreateError("La date cible d'achat est obligatoire.");
      return;
    }

    const planSemisId =
      createForm.origine === "planification" && createForm.planSemisId
        ? Number(createForm.planSemisId)
        : null;

    if (createForm.origine === "planification" && !planSemisId) {
      setCreateError(
        "Sélectionnez le plan de semis associé pour un achat issu de la planification.",
      );
      return;
    }

    setCreateSubmitting(true);
    try {
      await apiFetch<AchatEnrichi>("/api/achats", {
        method: "POST",
        body: JSON.stringify({
          type: createForm.type,
          varieteId,
          quantite,
          unite: createForm.unite,
          dateCible: createForm.dateCible,
          origine: createForm.origine,
          planSemisId,
        }),
      });
      toast.success("Achat à réaliser ajouté à la liste.");
      setCreateOpen(false);
      await chargerAchats();
    } catch (err) {
      setCreateError(
        err instanceof Error
          ? err.message
          : "Impossible d'enregistrer cet achat à réaliser.",
      );
    } finally {
      setCreateSubmitting(false);
    }
  };

  // Ouvrir modale F-AC-02 (Enregistrer l'achat réalisé)
  const ouvrirRealisation = (achat: AchatEnrichi) => {
    setRealiserAchat(achat);
    setRealFournisseurId(fournisseurs[0] ? String(fournisseurs[0].id) : "");
    setRealReference("");
    setRealDateAchat(todayIsoClient());
    setRealTypeSemence("fertile");
    setRealDateCibleRecolte("");
    setRealEmplacementIds([]);
    setRealEmpFilter("tous");
    setRealEmpSearch("");
    setRealError(null);
  };

  const nbPlantsRequis = realiserAchat
    ? Math.max(1, Math.round(realiserAchat.quantite))
    : 0;

  const toggleEmplacementSelection = (emp: EmplacementDisponibleOption) => {
    setRealEmplacementIds((prev) => {
      if (prev.includes(emp.id)) {
        return prev.filter((id) => id !== emp.id);
      }
      if (prev.length >= nbPlantsRequis) {
        return prev;
      }
      return [...prev, emp.id];
    });
  };

  // Vérification si la sélection d'emplacements est valide pour un achat de plants
  const selectionEmplacementsValide = useMemo(() => {
    if (!realiserAchat || realiserAchat.type !== "plant") return true;
    if (realEmplacementIds.length === 0) return false;
    if (realEmplacementIds.length === nbPlantsRequis) return true;
    if (realEmplacementIds.length === 1 && nbPlantsRequis > 1) {
      const seul = emplacementsDisponibles.find(
        (e) => e.id === realEmplacementIds[0],
      );
      return Boolean(seul?.capaciteIllimitee);
    }
    return false;
  }, [
    emplacementsDisponibles,
    nbPlantsRequis,
    realEmplacementIds,
    realiserAchat,
  ]);

  const handleSubmitRealiser = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!realiserAchat) return;
    setRealError(null);

    const fournisseurId = Number(realFournisseurId);
    if (!Number.isInteger(fournisseurId) || fournisseurId <= 0) {
      setRealError("Veuillez sélectionner un fournisseur.");
      return;
    }
    if (!realDateAchat) {
      setRealError("La date d'achat est obligatoire.");
      return;
    }

    if (realiserAchat.type === "plant" && !selectionEmplacementsValide) {
      setRealError(
        nbPlantsRequis > 1
          ? `Sélectionnez exactement ${nbPlantsRequis} emplacements, ou 1 seul seau / zone de bac (capacité illimitée) pour installer tous les plants.`
          : "Sélectionnez un emplacement de destination pour installer le plant acheté.",
      );
      return;
    }

    setRealSubmitting(true);
    try {
      const payload =
        realiserAchat.type === "graine"
          ? {
              fournisseurId,
              dateAchat: realDateAchat,
              referenceFournisseur: realReference.trim() || null,
              typeSemence: realTypeSemence,
            }
          : {
              fournisseurId,
              dateAchat: realDateAchat,
              referenceFournisseur: realReference.trim() || null,
              emplacementIds: realEmplacementIds,
              dateCibleRecolte: realDateCibleRecolte || null,
            };

      const res = await apiFetch<EnregistrerAchatRealiseResult>(
        `/api/achats/${realiserAchat.id}/realiser`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        },
      );

      if (res.lotCree) {
        toast.success(
          `Achat enregistré ! Lot de graines #${res.lotCree.id} (${res.lotCree.typeSemence}) créé dans votre stock.`,
        );
      } else if (res.plantsCrees) {
        toast.success(
          `Achat enregistré ! ${res.plantsCrees.length} plant(s) installé(s) à l'état « en croissance ».`,
        );
      } else {
        toast.success("Achat marqué comme réalisé.");
      }

      setRealiserAchat(null);
      await chargerTout();
    } catch (err) {
      setRealError(
        err instanceof Error
          ? err.message
          : "Impossible d'enregistrer la réalisation de l'achat.",
      );
    } finally {
      setRealSubmitting(false);
    }
  };

  const handleSupprimerAchat = async (achat: AchatEnrichi) => {
    setDeletingId(achat.id);
    try {
      await apiFetch(`/api/achats/${achat.id}`, { method: "DELETE" });
      toast.info(`Achat #${achat.id} supprimé.`);
      await chargerAchats();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Impossible de supprimer cet achat.",
      );
    } finally {
      setDeletingId(null);
    }
  };

  const hasActiveFilters = Boolean(
    filtreStatut ||
      filtreType ||
      filtreOrigine ||
      filtreVarieteId ||
      filtreDateDebut ||
      filtreDateFin,
  );

  const reinitialiserFiltres = () => {
    setFiltreStatut("");
    setFiltreType("");
    setFiltreOrigine("");
    setFiltreVarieteId("");
    setFiltreDateDebut("");
    setFiltreDateFin("");
  };

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:px-6 lg:px-8">
      {/* En-tête */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold tracking-wider text-[var(--color-ambre)] uppercase">
            Domaine Achat
          </p>
          <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-[var(--color-ink)] sm:text-3xl">
            Achats de graines &amp; plants
          </h1>
          <p className="mt-1 text-sm text-[var(--color-ink-muted)]">
            Préparez votre liste de courses semences et plants, puis validez vos
            achats pour créer automatiquement vos lots de graines ou installer
            vos plants dans la serre.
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
            Nouvel achat à réaliser
          </Button>
        </div>
      </div>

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
          <p className="text-xs font-medium text-[#8A4F10]">À acheter</p>
          <p className="mt-1 text-2xl font-bold text-[var(--color-ambre)]">
            {stats.aAcheter}
          </p>
          <p className="text-[11px] text-[var(--color-ink-muted)]">
            {stats.aAcheterGraines} graine(s) · {stats.aAcheterPlants} plant(s)
          </p>
        </Card>
        <Card padding="sm">
          <p className="text-xs font-medium text-[var(--color-foret)]">
            Achetés
          </p>
          <p className="mt-1 text-2xl font-bold text-[var(--color-foret)]">
            {stats.achetes}
          </p>
        </Card>
        <Card padding="sm">
          <p className="text-xs font-medium text-[var(--color-ink-muted)]">
            Fournisseurs référencés
          </p>
          <p className="mt-1 text-2xl font-bold text-[var(--color-eau)]">
            {fournisseurs.length}
          </p>
        </Card>
      </div>

      {/* Filtres rapides + avancés (F-AC-03) */}
      <Card padding="sm">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--color-ink)]">
            <Filter
              className="h-4 w-4 text-[var(--color-foret)]"
              aria-hidden="true"
            />
            <span>Filtres</span>
          </div>
          {hasActiveFilters && (
            <Button variant="ghost" size="xs" onClick={reinitialiserFiltres}>
              Réinitialiser
            </Button>
          )}
        </div>

        {/* Boutons rapides statut / type / origine */}
        <div className="mb-3 flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-xl bg-[var(--color-surface)] p-1">
            {(
              [
                { value: "", label: "Tous" },
                { value: "à acheter", label: "À acheter" },
                { value: "acheté", label: "Achetés" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.label}
                type="button"
                onClick={() => setFiltreStatut(opt.value)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  filtreStatut === opt.value
                    ? "bg-[var(--color-foret)] text-white shadow-xs"
                    : "text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="inline-flex rounded-xl bg-[var(--color-surface)] p-1">
            {(
              [
                { value: "", label: "Graines & plants" },
                { value: "graine", label: "Graines" },
                { value: "plant", label: "Plants" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.label}
                type="button"
                onClick={() => setFiltreType(opt.value)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  filtreType === opt.value
                    ? "bg-[var(--color-ambre)] text-white shadow-xs"
                    : "text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="inline-flex rounded-xl bg-[var(--color-surface)] p-1">
            {(
              [
                { value: "", label: "Toutes origines" },
                { value: "planification", label: "Planification" },
                { value: "manuel", label: "Manuel" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.label}
                type="button"
                onClick={() => setFiltreOrigine(opt.value)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  filtreOrigine === opt.value
                    ? "bg-[var(--color-eau)] text-white shadow-xs"
                    : "text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label
              htmlFor="ac-filtre-variete"
              className="mb-1 block text-xs font-medium text-[var(--color-ink-muted)]"
            >
              Variété
            </label>
            <select
              id="ac-filtre-variete"
              value={filtreVarieteId}
              onChange={(e) => setFiltreVarieteId(e.target.value)}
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
              htmlFor="ac-filtre-debut"
              className="mb-1 block text-xs font-medium text-[var(--color-ink-muted)]"
            >
              Date cible à partir du
            </label>
            <input
              id="ac-filtre-debut"
              type="date"
              value={filtreDateDebut}
              onChange={(e) => setFiltreDateDebut(e.target.value)}
              className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)]"
            />
          </div>

          <div>
            <label
              htmlFor="ac-filtre-fin"
              className="mb-1 block text-xs font-medium text-[var(--color-ink-muted)]"
            >
              Date cible jusqu&apos;au
            </label>
            <input
              id="ac-filtre-fin"
              type="date"
              value={filtreDateFin}
              onChange={(e) => setFiltreDateFin(e.target.value)}
              className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)]"
            />
          </div>
        </div>
      </Card>

      {/* Liste des achats */}
      {loading ? (
        <Card>
          <div className="py-12 text-center text-sm text-[var(--color-ink-muted)]">
            Chargement de la liste des achats…
          </div>
        </Card>
      ) : achats.length === 0 ? (
        <EmptyState
          title="Aucun achat trouvé"
          description={
            hasActiveFilters
              ? "Aucun achat ne correspond aux filtres sélectionnés."
              : "Ajoutez votre premier besoin d'achat de graines ou de plants."
          }
          icon={<ShoppingCart className="h-5 w-5" />}
          action={
            <Button
              variant="primary"
              icon={<Plus className="h-4 w-4" />}
              onClick={ouvrirCreation}
            >
              Nouvel achat à réaliser
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {achats.map((achat) => {
            const estAAcheter = achat.statut === "à acheter";

            return (
              <Card key={achat.id} padding="sm">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                          estAAcheter
                            ? "border-[var(--color-ambre)]/40 bg-[var(--color-ambre-light)] text-[#8A4F10]"
                            : "border-[var(--color-foret)]/30 bg-[var(--color-foret-light)] text-[var(--color-foret-dark)]"
                        }`}
                      >
                        {estAAcheter ? (
                          <ShoppingBag
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                        ) : (
                          <CheckCircle2
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                        )}
                        {estAAcheter ? "À acheter" : "Acheté"}
                      </span>

                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          achat.type === "graine"
                            ? "bg-[var(--color-graine-light)] text-[#5B21B6]"
                            : "bg-[var(--color-pousse-light)] text-[var(--color-foret-dark)]"
                        }`}
                      >
                        {achat.type === "graine" ? "Graine" : "Plant"}
                      </span>

                      <span className="inline-flex rounded-full bg-[var(--color-surface)] px-2.5 py-0.5 text-xs font-medium text-[var(--color-ink-muted)]">
                        Origine :{" "}
                        {achat.origine === "planification"
                          ? `planification${achat.planSemis ? ` (Plan #${achat.planSemis.id})` : ""}`
                          : "manuel"}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                      <h2 className="text-base font-semibold text-[var(--color-ink)]">
                        {achat.varieteNom}
                      </h2>
                      <span className="text-xs text-[var(--color-ink-muted)]">
                        ({achat.cultureNom})
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--color-ink-muted)]">
                      <span>
                        <strong className="text-[var(--color-ink)]">
                          Quantité :
                        </strong>{" "}
                        {achat.quantite} {achat.unite}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
                        <strong className="text-[var(--color-ink)]">
                          Date cible :
                        </strong>{" "}
                        {formatDateFr(achat.dateCible)}
                      </span>
                    </div>

                    {/* Détails post-réalisation si acheté */}
                    {!estAAcheter && (
                      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-xl bg-[var(--color-foret-light)]/60 px-3 py-2 text-xs text-[var(--color-foret-dark)]">
                        <span>
                          <strong>Acheté le :</strong>{" "}
                          {formatDateFr(achat.dateAchat)}
                        </span>
                        {achat.fournisseurNom && (
                          <span>
                            <strong>Fournisseur :</strong>{" "}
                            {achat.fournisseurNom}
                          </span>
                        )}
                        {achat.referenceFournisseur && (
                          <span>
                            <strong>Réf. :</strong> {achat.referenceFournisseur}
                          </span>
                        )}
                        {achat.lotCree && (
                          <span className="inline-flex items-center gap-1 font-semibold">
                            <PackageCheck
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            Lot de graines #{achat.lotCree.id} (
                            {achat.lotCree.typeSemence})
                          </span>
                        )}
                        {achat.type === "plant" && (
                          <span className="inline-flex items-center gap-1 font-semibold">
                            <Sprout
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                            Plants installés en croissance
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Actions */}
                  {estAAcheter && (
                    <div className="flex flex-wrap items-center gap-2 border-t border-[var(--color-border)] pt-2.5 lg:border-t-0 lg:pt-0">
                      <Button
                        variant="primary"
                        size="sm"
                        icon={<PackageCheck className="h-4 w-4" />}
                        onClick={() => ouvrirRealisation(achat)}
                      >
                        Enregistrer l&apos;achat
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        loading={deletingId === achat.id}
                        aria-label={`Supprimer l'achat #${achat.id}`}
                        icon={<Trash2 className="h-4 w-4 text-red-600" />}
                        onClick={() => void handleSupprimerAchat(achat)}
                      />
                    </div>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* ==================== MODALE F-AC-01 : NOUVEL ACHAT À RÉALISER ==================== */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Nouvel achat à réaliser"
        description="L'unité s'adapte automatiquement selon que vous commandez des graines ou des plants."
        size="lg"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setCreateOpen(false)}
              disabled={createSubmitting}
            >
              Annuler
            </Button>
            <Button
              type="submit"
              form="nouvel-achat-form"
              variant="primary"
              loading={createSubmitting}
            >
              Ajouter à la liste d&apos;achats
            </Button>
          </>
        }
      >
        <form
          id="nouvel-achat-form"
          onSubmit={(e) => void handleSubmitCreate(e)}
          className="space-y-4"
        >
          {createError && <ToastBanner type="error" message={createError} />}

          {/* Type : graine vs plant */}
          <div>
            <span className="mb-1.5 block text-sm font-medium text-[var(--color-ink)]">
              Type d&apos;achat *
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleChangeCreateType("graine")}
                className={`rounded-xl border px-3 py-2.5 text-left text-sm transition-colors ${
                  createForm.type === "graine"
                    ? "border-[var(--color-graine)] bg-[var(--color-graine-light)] text-[#5B21B6]"
                    : "border-[var(--color-border)] bg-white text-[var(--color-ink-muted)] hover:bg-[var(--color-surface)]"
                }`}
              >
                <div className="font-semibold">Graine</div>
                <div className="text-xs opacity-80">
                  Unité : graines ou grammes
                </div>
              </button>
              <button
                type="button"
                onClick={() => handleChangeCreateType("plant")}
                className={`rounded-xl border px-3 py-2.5 text-left text-sm transition-colors ${
                  createForm.type === "plant"
                    ? "border-[var(--color-foret)] bg-[var(--color-foret-light)] text-[var(--color-foret-dark)]"
                    : "border-[var(--color-border)] bg-white text-[var(--color-ink-muted)] hover:bg-[var(--color-surface)]"
                }`}
              >
                <div className="font-semibold">Plant</div>
                <div className="text-xs opacity-80">
                  Unité : plants (repiquage direct)
                </div>
              </button>
            </div>
          </div>

          {/* Origine : manuel vs planification */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="ac-origine"
                className="mb-1 block text-sm font-medium text-[var(--color-ink)]"
              >
                Origine *
              </label>
              <select
                id="ac-origine"
                value={createForm.origine}
                onChange={(e) => {
                  const nextOrig = e.target.value as OrigineAchat;
                  setCreateForm((prev) => ({
                    ...prev,
                    origine: nextOrig,
                    planSemisId:
                      nextOrig === "planification" ? prev.planSemisId : "",
                  }));
                }}
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)]"
              >
                <option value="manuel">Saisie manuelle</option>
                <option value="planification">Issu d&apos;un plan de semis</option>
              </select>
            </div>

            {createForm.origine === "planification" && (
              <div>
                <label
                  htmlFor="ac-plan-semis"
                  className="mb-1 block text-sm font-medium text-[var(--color-ink)]"
                >
                  Plan de semis lié *
                </label>
                <select
                  id="ac-plan-semis"
                  required
                  value={createForm.planSemisId}
                  onChange={(e) => handleSelectPlanSemis(e.target.value)}
                  className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)]"
                >
                  <option value="">Sélectionner un plan de semis…</option>
                  {plansSemis.map((p) => (
                    <option key={p.id} value={p.id}>
                      Plan #{p.id} — {p.varieteNom} ({formatDateFr(p.datePrevue)}
                      )
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="sm:col-span-2">
              <label
                htmlFor="ac-variete"
                className="mb-1 block text-sm font-medium text-[var(--color-ink)]"
              >
                Variété *
              </label>
              <select
                id="ac-variete"
                required
                value={createForm.varieteId}
                onChange={(e) =>
                  setCreateForm((prev) => ({
                    ...prev,
                    varieteId: e.target.value,
                  }))
                }
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)]"
              >
                <option value="">Sélectionner une variété…</option>
                {varietes.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.nom} ({v.cultureNom})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="ac-quantite"
                className="mb-1 block text-sm font-medium text-[var(--color-ink)]"
              >
                Quantité *
              </label>
              <input
                id="ac-quantite"
                type="number"
                min={createForm.unite === "grammes" ? 0.1 : 1}
                step={createForm.unite === "grammes" ? 0.1 : 1}
                required
                value={createForm.quantite}
                onChange={(e) =>
                  setCreateForm((prev) => ({
                    ...prev,
                    quantite: e.target.value,
                  }))
                }
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)]"
              />
            </div>

            <div>
              <label
                htmlFor="ac-unite"
                className="mb-1 block text-sm font-medium text-[var(--color-ink)]"
              >
                Unité *
              </label>
              {createForm.type === "graine" ? (
                <select
                  id="ac-unite"
                  value={createForm.unite}
                  onChange={(e) =>
                    setCreateForm((prev) => ({
                      ...prev,
                      unite: e.target.value as UniteAchat,
                    }))
                  }
                  className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)]"
                >
                  <option value="graines">graines</option>
                  <option value="grammes">grammes</option>
                </select>
              ) : (
                <input
                  id="ac-unite"
                  type="text"
                  value="plants"
                  readOnly
                  className="w-full rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm font-medium text-[var(--color-ink-muted)]"
                />
              )}
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="ac-date-cible"
                className="mb-1 block text-sm font-medium text-[var(--color-ink)]"
              >
                Date cible d&apos;achat *
              </label>
              <input
                id="ac-date-cible"
                type="date"
                required
                value={createForm.dateCible}
                onChange={(e) =>
                  setCreateForm((prev) => ({
                    ...prev,
                    dateCible: e.target.value,
                  }))
                }
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)]"
              />
            </div>
          </div>
        </form>
      </Modal>

      {/* ==================== MODALE F-AC-02 : ENREGISTRER L'ACHAT RÉALISÉ ==================== */}
      <Modal
        open={realiserAchat !== null}
        onClose={() => setRealiserAchat(null)}
        title={
          realiserAchat
            ? `Enregistrer l'achat : ${realiserAchat.varieteNom}`
            : "Enregistrer l'achat"
        }
        description={
          realiserAchat?.type === "graine"
            ? "La validation crée automatiquement un nouveau lot de graines dans vos stocks."
            : "La validation crée directement les plants à l'état « en croissance » aux emplacements choisis."
        }
        size={realiserAchat?.type === "plant" ? "xl" : "md"}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setRealiserAchat(null)}
              disabled={realSubmitting}
            >
              Annuler
            </Button>
            <Button
              type="submit"
              form="realiser-achat-form"
              variant="primary"
              loading={realSubmitting}
              icon={<PackageCheck className="h-4 w-4" />}
            >
              Confirmer l&apos;achat réalisé
            </Button>
          </>
        }
      >
        {realiserAchat && (
          <form
            id="realiser-achat-form"
            onSubmit={(e) => void handleSubmitRealiser(e)}
            className="space-y-4"
          >
            {realError && <ToastBanner type="error" message={realError} />}

            <CardContent className="rounded-xl bg-[var(--color-surface)] p-3 text-xs text-[var(--color-ink-muted)]">
              <div className="font-semibold text-[var(--color-ink)]">
                {realiserAchat.quantite} {realiserAchat.unite} de{" "}
                {realiserAchat.varieteNom} ({realiserAchat.cultureNom})
              </div>
              <div className="mt-0.5">
                Type : <strong>{realiserAchat.type}</strong> · Date cible :{" "}
                {formatDateFr(realiserAchat.dateCible)}
              </div>
            </CardContent>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label
                  htmlFor="real-fournisseur"
                  className="mb-1 block text-sm font-medium text-[var(--color-ink)]"
                >
                  Fournisseur *
                </label>
                <select
                  id="real-fournisseur"
                  required
                  value={realFournisseurId}
                  onChange={(e) => setRealFournisseurId(e.target.value)}
                  className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)]"
                >
                  <option value="">Sélectionner un fournisseur…</option>
                  {fournisseurs.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.nom}
                    </option>
                  ))}
                </select>
                {fournisseurs.length === 0 && (
                  <p className="mt-1 text-xs text-[#8A4F10]">
                    Aucun fournisseur enregistré.{" "}
                    <Link
                      href="/referentiels/fournisseurs"
                      className="font-semibold underline"
                    >
                      Créer un fournisseur
                    </Link>
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="real-date"
                  className="mb-1 block text-sm font-medium text-[var(--color-ink)]"
                >
                  Date d&apos;achat *
                </label>
                <input
                  id="real-date"
                  type="date"
                  required
                  value={realDateAchat}
                  onChange={(e) => setRealDateAchat(e.target.value)}
                  className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)]"
                />
              </div>

              <div>
                <label
                  htmlFor="real-ref"
                  className="mb-1 block text-sm font-medium text-[var(--color-ink)]"
                >
                  Référence fournisseur (optionnel)
                </label>
                <input
                  id="real-ref"
                  type="text"
                  value={realReference}
                  onChange={(e) => setRealReference(e.target.value)}
                  placeholder="Ex. : REF-TOM-2026"
                  className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)]"
                />
              </div>
            </div>

            {/* Branche GRAINE : choix typeSemence -> Lot de graines automatique */}
            {realiserAchat.type === "graine" && (
              <div className="space-y-2 rounded-2xl border border-[var(--color-graine)]/35 bg-[var(--color-graine-light)]/50 p-3.5">
                <span className="block text-sm font-semibold text-[#5B21B6]">
                  Type de semence du lot créé *
                </span>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setRealTypeSemence("fertile")}
                    className={`rounded-xl border px-3 py-2.5 text-left text-xs transition-colors ${
                      realTypeSemence === "fertile"
                        ? "border-[var(--color-graine)] bg-white font-semibold text-[#5B21B6] shadow-xs"
                        : "border-transparent bg-white/60 text-[var(--color-ink-muted)] hover:bg-white"
                    }`}
                  >
                    <div className="text-sm font-bold">Fertile</div>
                    <div className="mt-0.5">
                      Permet la production de graines maison en fin de cycle.
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRealTypeSemence("hybride F1")}
                    className={`rounded-xl border px-3 py-2.5 text-left text-xs transition-colors ${
                      realTypeSemence === "hybride F1"
                        ? "border-[var(--color-graine)] bg-white font-semibold text-[#5B21B6] shadow-xs"
                        : "border-transparent bg-white/60 text-[var(--color-ink-muted)] hover:bg-white"
                    }`}
                  >
                    <div className="text-sm font-bold">Hybride F1</div>
                    <div className="mt-0.5">
                      Semence hybride (non reproductible fidèlement).
                    </div>
                  </button>
                </div>
              </div>
            )}

            {/* Branche PLANT : sélection des emplacements de destination -> Plants en croissance */}
            {realiserAchat.type === "plant" && (
              <div className="space-y-3 rounded-2xl border border-[var(--color-foret)]/30 bg-[var(--color-foret-light)]/35 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-[var(--color-foret-dark)]">
                      Emplacements de destination *
                    </div>
                    <p className="text-xs text-[var(--color-ink-muted)]">
                      Sélectionnez{" "}
                      <strong>
                        {nbPlantsRequis} emplacement
                        {nbPlantsRequis > 1 ? "s" : ""}
                      </strong>{" "}
                      (godets libres, seaux ou zones de bac)
                      {nbPlantsRequis > 1
                        ? ", ou 1 seul seau / zone de bac pour y installer tous les plants."
                        : "."}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-xs font-bold ${
                      selectionEmplacementsValide
                        ? "bg-[var(--color-foret)] text-white"
                        : "bg-[var(--color-ambre-light)] text-[#8A4F10]"
                    }`}
                  >
                    {realEmplacementIds.length} / {nbPlantsRequis} sélectionné
                    {realEmplacementIds.length > 1 ? "s" : ""}
                  </span>
                </div>

                {/* Date cible récolte optionnelle */}
                <div>
                  <label
                    htmlFor="real-date-recolte"
                    className="mb-1 block text-xs font-medium text-[var(--color-ink-muted)]"
                  >
                    Date cible de récolte (optionnel)
                  </label>
                  <input
                    id="real-date-recolte"
                    type="date"
                    value={realDateCibleRecolte}
                    onChange={(e) => setRealDateCibleRecolte(e.target.value)}
                    className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-1.5 text-sm text-[var(--color-ink)] sm:max-w-xs"
                  />
                </div>

                {/* Filtres des emplacements disponibles */}
                <div className="flex flex-wrap items-center gap-2">
                  {(
                    [
                      { value: "tous", label: "Tous" },
                      { value: "godet", label: "Godets libres" },
                      { value: "seau", label: "Seaux" },
                      { value: "zone de bac", label: "Zones de bac" },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.value}
                      type="button"
                      onClick={() => setRealEmpFilter(f.value)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                        realEmpFilter === f.value
                          ? "bg-[var(--color-foret)] text-white"
                          : "bg-white text-[var(--color-ink-muted)] hover:bg-[var(--color-surface)]"
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}

                  <input
                    type="search"
                    value={realEmpSearch}
                    onChange={(e) => setRealEmpSearch(e.target.value)}
                    placeholder="Rechercher T1-G9, B1…"
                    className="ml-auto rounded-lg border border-[var(--color-border)] bg-white px-2.5 py-1 text-xs text-[var(--color-ink)]"
                  />
                </div>

                {/* Grille de sélection */}
                {emplacementsFiltresModale.length === 0 ? (
                  <p className="rounded-xl bg-white p-4 text-center text-xs text-[var(--color-ink-muted)]">
                    Aucun emplacement disponible dans ce filtre.
                  </p>
                ) : (
                  <div className="grid max-h-56 grid-cols-2 gap-1.5 overflow-y-auto pr-1 sm:grid-cols-3 md:grid-cols-4">
                    {emplacementsFiltresModale.map((emp) => {
                      const isSelected = realEmplacementIds.includes(emp.id);
                      const disabled =
                        !isSelected &&
                        realEmplacementIds.length >= nbPlantsRequis;

                      return (
                        <button
                          key={emp.id}
                          type="button"
                          disabled={disabled}
                          onClick={() => toggleEmplacementSelection(emp)}
                          className={`flex items-center justify-between gap-1 rounded-xl border px-2.5 py-2 text-left text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
                            isSelected
                              ? "border-[var(--color-foret)] bg-[var(--color-foret)] text-white shadow-xs"
                              : "border-[var(--color-border)] bg-white text-[var(--color-ink)] hover:border-[var(--color-foret)]/50 hover:bg-[var(--color-foret-light)]/50"
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="truncate font-semibold">
                              {emp.libelle}
                            </div>
                            <div
                              className={`text-[10px] ${
                                isSelected
                                  ? "text-white/85"
                                  : "text-[var(--color-ink-muted)]"
                              }`}
                            >
                              {emp.capaciteIllimitee
                                ? `Multi (${emp.occupantsActuels} occ.)`
                                : "Godet libre"}
                            </div>
                          </div>
                          {isSelected && (
                            <Check
                              className="h-3.5 w-3.5 shrink-0"
                              aria-hidden="true"
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}

                {realEmplacementIds.length > 0 && (
                  <div className="flex items-center justify-between text-xs text-[var(--color-ink-muted)]">
                    <span>
                      Sélection :{" "}
                      {realEmplacementIds
                        .map(
                          (id) =>
                            emplacementsDisponibles.find((e) => e.id === id)
                              ?.libelle ?? `#${id}`,
                        )
                        .join(", ")}
                    </span>
                    <button
                      type="button"
                      onClick={() => setRealEmplacementIds([])}
                      className="font-semibold text-[var(--color-foret)] hover:underline"
                    >
                      Effacer
                    </button>
                  </div>
                )}
              </div>
            )}
          </form>
        )}
      </Modal>
    </div>
  );
}
