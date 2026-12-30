"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Calendar,
  CalendarClock,
  Check,
  CheckCircle2,
  Droplets,
  Edit3,
  Filter,
  ListChecks,
  Plus,
  RefreshCw,
  Repeat,
  Sprout,
  Tag,
  Trash2,
  X,
  XCircle,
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
  Modal,
  ToastBanner,
  apiFetch,
  formatDateFr,
  todayIsoClient,
  useToast,
} from "@/components/ui";
import {
  CIBLES_TACHE,
  STATUTS_TACHE,
  type CibleTache,
  type StatutTache,
} from "@/db/schema/00-enums";

interface TypeTacheItem {
  id: number;
  nom: string;
}

interface TacheItem {
  id: number;
  typeId: number;
  typeNom: string;
  cible: CibleTache;
  ciblePlantId: number | null;
  cibleGroupeId: number | null;
  datePrevue: string;
  statut: StatutTache;
  dateRealisation: string | null;
  observations: string | null;
  recurrente: boolean;
  frequence: string | null;
  prochaineEcheance: string | null;
}

interface RappelItem {
  tache: TacheItem;
  echeance: string;
  enRetard: boolean;
}

interface PlantOption {
  id: number;
  varieteNom: string;
  cultureNom: string;
  etat: string;
  emplacement: {
    libelle: string;
  };
}

interface GroupeOption {
  id: number;
  varieteNom: string;
  cultureNom: string;
  etat: string;
  emplacement: {
    libelle: string;
  };
}

interface RealiserTacheResponse {
  tache: TacheItem;
  prochaineOccurrence: TacheItem | null;
  journalId: number;
}

type OngletTaches = "rappels" | "toutes" | "types";

const FREQUENCES_RAPIDES: readonly { label: string; valeur: string }[] = [
  { label: "Régulièrement", valeur: "Régulièrement" },
  { label: "Toutes les 2 semaines", valeur: "Toutes les 2 semaines" },
  { label: "Saisonnière (sels)", valeur: "Saisonnière (sels)" },
  { label: "Tous les mois", valeur: "Tous les mois" },
  { label: "Tous les ans", valeur: "Tous les ans" },
];

const CIBLE_LABELS: Record<CibleTache, string> = {
  système: "Système aquaponique",
  plant: "Plant individuel",
  groupe: "Groupe de plants",
};

const STATUT_STYLES: Record<StatutTache, string> = {
  "à faire":
    "border-[var(--color-ambre)]/40 bg-[var(--color-ambre-light)] text-[#8A4F10]",
  faite:
    "border-[var(--color-foret)]/30 bg-[var(--color-foret-light)] text-[var(--color-foret-dark)]",
  annulée: "border-gray-300 bg-gray-100 text-gray-600",
};

export default function TachesPage() {
  const toast = useToast();

  const [onglet, setOnglet] = useState<OngletTaches>("rappels");
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [rappels, setRappels] = useState<RappelItem[]>([]);
  const [fenetreJours, setFenetreJours] = useState<number>(0);
  const [taches, setTaches] = useState<TacheItem[]>([]);
  const [typesTaches, setTypesTaches] = useState<TypeTacheItem[]>([]);
  const [plantsActifs, setPlantsActifs] = useState<PlantOption[]>([]);
  const [groupesActifs, setGroupesActifs] = useState<GroupeOption[]>([]);

  // Filtres onglet « Toutes les tâches »
  const [filtreStatut, setFiltreStatut] = useState<string>("tous");
  const [filtreCible, setFiltreCible] = useState<string>("toutes");
  const [filtreTypeId, setFiltreTypeId] = useState<string>("tous");
  const [filtreRecurrente, setFiltreRecurrente] = useState<boolean>(false);

  // Modale Planifier une tâche (F-TA-02)
  const [modalPlanifierOpen, setModalPlanifierOpen] = useState(false);
  const [planTypeId, setPlanTypeId] = useState<string>("");
  const [planCible, setPlanCible] = useState<CibleTache>("système");
  const [planPlantId, setPlanPlantId] = useState<string>("");
  const [planGroupeId, setPlanGroupeId] = useState<string>("");
  const [planDatePrevue, setPlanDatePrevue] = useState<string>(todayIsoClient());
  const [planRecurrente, setPlanRecurrente] = useState<boolean>(false);
  const [planFrequence, setPlanFrequence] = useState<string>("");
  const [planObservations, setPlanObservations] = useState<string>("");
  const [planSaving, setPlanSaving] = useState(false);

  // Modale Réaliser / Annuler (F-TA-03)
  const [actionTache, setActionTache] = useState<{
    tache: TacheItem;
    mode: "realiser" | "annuler";
  } | null>(null);
  const [actionDate, setActionDate] = useState<string>(todayIsoClient());
  const [actionObservations, setActionObservations] = useState<string>("");
  const [actionSaving, setActionSaving] = useState(false);

  // CRUD Types de tâches (F-TA-01)
  const [nouveauTypeNom, setNouveauTypeNom] = useState("");
  const [typeSaving, setTypeSaving] = useState(false);
  const [editingTypeId, setEditingTypeId] = useState<number | null>(null);
  const [editingTypeNom, setEditingTypeNom] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const paramOnglet = params.get("onglet");
    if (
      paramOnglet === "rappels" ||
      paramOnglet === "toutes" ||
      paramOnglet === "types"
    ) {
      setOnglet(paramOnglet);
    }
  }, []);

  const chargerDonnees = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const today = todayIsoClient();
      const rappelParams = new URLSearchParams({ dateRef: today });
      if (fenetreJours > 0) {
        rappelParams.set("inclureAVenirJours", String(fenetreJours));
      }

      const [rappelsRes, tachesRes, typesRes, plantsRes, groupesRes] =
        await Promise.all([
          apiFetch<{ dateRef: string; items: RappelItem[] }>(
            `/api/rappels?${rappelParams.toString()}`,
          ),
          apiFetch<{ items: TacheItem[] }>("/api/taches"),
          apiFetch<{ items: TypeTacheItem[] }>("/api/types-taches"),
          apiFetch<{ plants: PlantOption[] }>(
            "/api/plants?actifsUniquement=true",
          ),
          apiFetch<{ groupes: GroupeOption[] }>(
            "/api/groupes?actifsUniquement=true",
          ),
        ]);

      setRappels(rappelsRes.items);
      setTaches(tachesRes.items);
      setTypesTaches(typesRes.items);
      setPlantsActifs(plantsRes.plants);
      setGroupesActifs(groupesRes.groupes);

      setPlanTypeId((prev) =>
        prev || (typesRes.items[0] ? String(typesRes.items[0].id) : ""),
      );
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : "Impossible de charger les tâches et rappels.";
      setErrorMessage(msg);
    } finally {
      setLoading(false);
    }
  }, [fenetreJours]);

  useEffect(() => {
    void chargerDonnees();
  }, [chargerDonnees]);

  const plantById = useMemo(
    () => new Map(plantsActifs.map((p) => [p.id, p])),
    [plantsActifs],
  );
  const groupeById = useMemo(
    () => new Map(groupesActifs.map((g) => [g.id, g])),
    [groupesActifs],
  );

  const decrireCible = useCallback(
    (t: TacheItem): string => {
      if (t.cible === "système") return "Système";
      if (t.cible === "plant" && t.ciblePlantId !== null) {
        const p = plantById.get(t.ciblePlantId);
        return p
          ? `Plant #${p.id} · ${p.varieteNom} (${p.emplacement.libelle})`
          : `Plant #${t.ciblePlantId}`;
      }
      if (t.cible === "groupe" && t.cibleGroupeId !== null) {
        const g = groupeById.get(t.cibleGroupeId);
        return g
          ? `Groupe #${g.id} · ${g.varieteNom} (${g.emplacement.libelle})`
          : `Groupe #${t.cibleGroupeId}`;
      }
      return CIBLE_LABELS[t.cible];
    },
    [plantById, groupeById],
  );

  const nbEnRetard = useMemo(
    () => rappels.filter((r) => r.enRetard).length,
    [rappels],
  );

  const tachesFiltrees = useMemo(() => {
    return taches.filter((t) => {
      if (filtreStatut !== "tous" && t.statut !== filtreStatut) return false;
      if (filtreCible !== "toutes" && t.cible !== filtreCible) return false;
      if (filtreTypeId !== "tous" && String(t.typeId) !== filtreTypeId) {
        return false;
      }
      if (filtreRecurrente && !t.recurrente) return false;
      return true;
    });
  }, [taches, filtreStatut, filtreCible, filtreTypeId, filtreRecurrente]);

  const ouvrirModalePlanifier = () => {
    setPlanDatePrevue(todayIsoClient());
    setPlanCible("système");
    setPlanPlantId(plantsActifs[0] ? String(plantsActifs[0].id) : "");
    setPlanGroupeId(groupesActifs[0] ? String(groupesActifs[0].id) : "");
    setPlanRecurrente(false);
    setPlanFrequence("");
    setPlanObservations("");
    if (!planTypeId && typesTaches[0]) {
      setPlanTypeId(String(typesTaches[0].id));
    }
    setModalPlanifierOpen(true);
  };

  const handlePlanifier = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!planTypeId) {
      toast.error("Veuillez sélectionner un type de tâche.");
      return;
    }
    if (planCible === "plant" && !planPlantId) {
      toast.error("Veuillez sélectionner un plant cible.");
      return;
    }
    if (planCible === "groupe" && !planGroupeId) {
      toast.error("Veuillez sélectionner un groupe cible.");
      return;
    }
    if (planRecurrente && !planFrequence.trim()) {
      toast.error("Veuillez indiquer une fréquence pour une tâche récurrente.");
      return;
    }

    setPlanSaving(true);
    try {
      await apiFetch<TacheItem>("/api/taches", {
        method: "POST",
        body: JSON.stringify({
          typeId: Number(planTypeId),
          cible: planCible,
          ciblePlantId: planCible === "plant" ? Number(planPlantId) : null,
          cibleGroupeId: planCible === "groupe" ? Number(planGroupeId) : null,
          datePrevue: planDatePrevue,
          observations: planObservations.trim() || null,
          recurrente: planRecurrente,
          frequence: planRecurrente ? planFrequence.trim() : null,
        }),
      });
      toast.success("Tâche planifiée avec succès.");
      setModalPlanifierOpen(false);
      await chargerDonnees();
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Impossible de planifier la tâche.",
      );
    } finally {
      setPlanSaving(false);
    }
  };

  const ouvrirActionTache = (t: TacheItem, mode: "realiser" | "annuler") => {
    setActionTache({ tache: t, mode });
    setActionDate(todayIsoClient());
    setActionObservations(t.observations ?? "");
  };

  const handleConfirmerAction = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!actionTache) return;

    setActionSaving(true);
    try {
      const { tache: item, mode } = actionTache;
      if (mode === "realiser") {
        const res = await apiFetch<RealiserTacheResponse>(
          `/api/taches/${item.id}`,
          {
            method: "PATCH",
            body: JSON.stringify({
              action: "realiser",
              dateRealisation: actionDate,
              observations: actionObservations.trim() || null,
            }),
          },
        );
        if (res.prochaineOccurrence) {
          toast.success(
            `Tâche réalisée · prochaine échéance générée le ${formatDateFr(res.prochaineOccurrence.datePrevue)}.`,
          );
        } else {
          toast.success(`Tâche « ${item.typeNom} » marquée comme réalisée.`);
        }
      } else {
        await apiFetch(`/api/taches/${item.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            action: "annuler",
            date: actionDate,
            observations: actionObservations.trim() || null,
          }),
        });
        toast.info(`Tâche « ${item.typeNom} » annulée.`);
      }
      setActionTache(null);
      await chargerDonnees();
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Impossible de mettre à jour la tâche.",
      );
    } finally {
      setActionSaving(false);
    }
  };

  const handleSupprimerTache = async (item: TacheItem) => {
    if (
      !window.confirm(
        `Supprimer définitivement la tâche « ${item.typeNom} » du ${formatDateFr(item.datePrevue)} ?`,
      )
    ) {
      return;
    }
    try {
      await apiFetch(`/api/taches/${item.id}`, { method: "DELETE" });
      toast.success("Tâche supprimée.");
      await chargerDonnees();
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Impossible de supprimer cette tâche.",
      );
    }
  };

  const handleCreerTypeTache = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!nouveauTypeNom.trim()) return;
    setTypeSaving(true);
    try {
      await apiFetch<TypeTacheItem>("/api/types-taches", {
        method: "POST",
        body: JSON.stringify({ nom: nouveauTypeNom.trim() }),
      });
      setNouveauTypeNom("");
      toast.success("Type de tâche ajouté.");
      await chargerDonnees();
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Impossible d'ajouter ce type de tâche.",
      );
    } finally {
      setTypeSaving(false);
    }
  };

  const handleModifierTypeTache = async (id: number) => {
    if (!editingTypeNom.trim()) return;
    setTypeSaving(true);
    try {
      await apiFetch<TypeTacheItem>(`/api/types-taches/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ nom: editingTypeNom.trim() }),
      });
      setEditingTypeId(null);
      setEditingTypeNom("");
      toast.success("Type de tâche renommé.");
      await chargerDonnees();
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Impossible de renommer ce type de tâche.",
      );
    } finally {
      setTypeSaving(false);
    }
  };

  const handleSupprimerTypeTache = async (item: TypeTacheItem) => {
    if (
      !window.confirm(`Supprimer le type de tâche « ${item.nom} » ?`)
    ) {
      return;
    }
    try {
      await apiFetch(`/api/types-taches/${item.id}`, { method: "DELETE" });
      toast.success(`Type « ${item.nom} » supprimé.`);
      await chargerDonnees();
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Impossible de supprimer ce type de tâche.",
      );
    }
  };

  return (
    <div className="space-y-5">
      {/* En-tête */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--color-ink)] sm:text-3xl">
            Tâches &amp; Rappels
          </h1>
          <p className="mt-0.5 text-sm text-[var(--color-ink-muted)]">
            Suivi quotidien des tâches récurrentes, entretien de la serre et
            maintenance aquaponique.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/taches/maintenance"
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-[var(--color-eau)]/35 bg-[var(--color-eau-light)] px-4 py-2 text-sm font-semibold text-[#145D73] transition-colors hover:bg-[var(--color-eau)] hover:text-white"
          >
            <Droplets className="h-4 w-4" aria-hidden="true" />
            <span>Carnet Aquaponique</span>
          </Link>
          <Button
            variant="primary"
            icon={<Plus className="h-4 w-4" />}
            onClick={ouvrirModalePlanifier}
          >
            Planifier une tâche
          </Button>
        </div>
      </div>

      {errorMessage && (
        <ToastBanner
          type="error"
          message={errorMessage}
          onClose={() => setErrorMessage(null)}
        />
      )}

      {/* Onglets */}
      <div
        role="tablist"
        aria-label="Vues des tâches"
        className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] pb-3"
      >
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            role="tab"
            aria-selected={onglet === "rappels"}
            onClick={() => setOnglet("rappels")}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition-colors ${
              onglet === "rappels"
                ? "bg-[var(--color-foret)] text-white shadow-xs"
                : "bg-white text-[var(--color-ink)] border border-[var(--color-border)] hover:bg-[var(--color-foret-light)]"
            }`}
          >
            <CalendarClock className="h-4 w-4" aria-hidden="true" />
            <span>Rappels du jour / en retard</span>
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                onglet === "rappels"
                  ? "bg-white/20 text-white"
                  : nbEnRetard > 0
                    ? "bg-red-100 text-red-700"
                    : "bg-[var(--color-ambre-light)] text-[#8A4F10]"
              }`}
            >
              {rappels.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={onglet === "toutes"}
            onClick={() => setOnglet("toutes")}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition-colors ${
              onglet === "toutes"
                ? "bg-[var(--color-foret)] text-white shadow-xs"
                : "bg-white text-[var(--color-ink)] border border-[var(--color-border)] hover:bg-[var(--color-foret-light)]"
            }`}
          >
            <ListChecks className="h-4 w-4" aria-hidden="true" />
            <span>Toutes les tâches</span>
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                onglet === "toutes"
                  ? "bg-white/20 text-white"
                  : "bg-[var(--color-surface)] text-[var(--color-ink-muted)]"
              }`}
            >
              {taches.length}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={onglet === "types"}
            onClick={() => setOnglet("types")}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition-colors ${
              onglet === "types"
                ? "bg-[var(--color-foret)] text-white shadow-xs"
                : "bg-white text-[var(--color-ink)] border border-[var(--color-border)] hover:bg-[var(--color-foret-light)]"
            }`}
          >
            <Tag className="h-4 w-4" aria-hidden="true" />
            <span>Types de tâches</span>
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                onglet === "types"
                  ? "bg-white/20 text-white"
                  : "bg-[var(--color-surface)] text-[var(--color-ink-muted)]"
              }`}
            >
              {typesTaches.length}
            </span>
          </button>
        </div>

        <Button
          variant="ghost"
          size="sm"
          icon={<RefreshCw className="h-4 w-4" />}
          onClick={() => void chargerDonnees()}
          loading={loading}
        >
          Actualiser
        </Button>
      </div>

      {/* ONGLET 1 : Rappels du jour / en retard */}
      {onglet === "rappels" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-[var(--color-border)] bg-white px-4 py-3">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-semibold text-[var(--color-ink)]">
                Horizon des rappels :
              </span>
              {[
                { label: "Aujourd'hui + retard", jours: 0 },
                { label: "+ 7 jours", jours: 7 },
                { label: "+ 14 jours", jours: 14 },
              ].map((opt) => (
                <button
                  key={opt.jours}
                  type="button"
                  onClick={() => setFenetreJours(opt.jours)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                    fenetreJours === opt.jours
                      ? "bg-[var(--color-foret-light)] text-[var(--color-foret)] border border-[var(--color-foret)]/30"
                      : "bg-[var(--color-surface)] text-[var(--color-ink-muted)] hover:bg-[var(--color-foret-light)]/50"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            {nbEnRetard > 0 && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-3 py-1 text-xs font-semibold text-red-700 border border-red-200">
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                {nbEnRetard} tâche{nbEnRetard > 1 ? "s" : ""} en retard
              </span>
            )}
          </div>

          {loading ? (
            <Card>
              <p className="py-8 text-center text-sm text-[var(--color-ink-muted)]">
                Chargement des rappels...
              </p>
            </Card>
          ) : rappels.length === 0 ? (
            <EmptyState
              title="Aucun rappel en attente"
              description="Toutes les tâches prévues jusqu'à cette échéance sont à jour. Vous pouvez planifier une nouvelle tâche ou ouvrir le carnet aquaponique."
              icon={<CheckCircle2 className="h-5 w-5" />}
              action={
                <Button
                  variant="primary"
                  size="sm"
                  icon={<Plus className="h-4 w-4" />}
                  onClick={ouvrirModalePlanifier}
                >
                  Planifier une tâche
                </Button>
              }
            />
          ) : (
            <div className="space-y-3">
              {rappels.map((rappel) => {
                const { tache } = rappel;
                const estAujourdhui = rappel.echeance === todayIsoClient();
                return (
                  <Card
                    key={tache.id}
                    padding="sm"
                    className={`transition-colors ${
                      rappel.enRetard
                        ? "border-red-300 bg-red-50/30"
                        : estAujourdhui
                          ? "border-[var(--color-ambre)]/50 bg-[var(--color-ambre-light)]/25"
                          : ""
                    }`}
                  >
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-base font-semibold text-[var(--color-ink)]">
                            {tache.typeNom}
                          </h2>
                          {rappel.enRetard ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-800">
                              <AlertTriangle className="h-3 w-3" />
                              En retard · {formatDateFr(rappel.echeance)}
                            </span>
                          ) : estAujourdhui ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-ambre-light)] px-2.5 py-0.5 text-xs font-semibold text-[#8A4F10] border border-[var(--color-ambre)]/40">
                              <Calendar className="h-3 w-3" />
                              Aujourd&apos;hui
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-eau-light)] px-2.5 py-0.5 text-xs font-semibold text-[#145D73]">
                              <Calendar className="h-3 w-3" />
                              Prévue le {formatDateFr(rappel.echeance)}
                            </span>
                          )}
                          {tache.recurrente && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-graine-light)] px-2.5 py-0.5 text-xs font-medium text-[#5B21B6]">
                              <Repeat className="h-3 w-3" />
                              {tache.frequence ?? "Récurrente"}
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--color-ink-muted)] sm:text-sm">
                          <span className="inline-flex items-center gap-1">
                            <Sprout className="h-3.5 w-3.5 text-[var(--color-foret)]" />
                            {decrireCible(tache)}
                          </span>
                          {tache.prochaineEcheance && (
                            <span>
                              Prochaine échéance estimée :{" "}
                              <strong className="text-[var(--color-ink)]">
                                {formatDateFr(tache.prochaineEcheance)}
                              </strong>
                            </span>
                          )}
                        </div>

                        {tache.observations && (
                          <p className="text-xs text-[var(--color-ink-muted)] italic">
                            « {tache.observations} »
                          </p>
                        )}
                      </div>

                      <div className="flex shrink-0 flex-wrap items-center gap-2">
                        <Button
                          variant="primary"
                          size="sm"
                          icon={<Check className="h-4 w-4" />}
                          onClick={() => ouvrirActionTache(tache, "realiser")}
                        >
                          Réaliser
                        </Button>
                        <Button
                          variant="secondary"
                          size="sm"
                          icon={<XCircle className="h-4 w-4" />}
                          onClick={() => ouvrirActionTache(tache, "annuler")}
                        >
                          Annuler
                        </Button>
                      </div>
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ONGLET 2 : Toutes les tâches */}
      {onglet === "toutes" && (
        <div className="space-y-4">
          <Card padding="sm">
            <div className="flex flex-wrap items-end gap-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--color-ink-muted)] sm:self-center">
                <Filter className="h-4 w-4 text-[var(--color-foret)]" />
                <span>Filtres</span>
              </div>

              <div className="min-w-[140px] flex-1">
                <label className="mb-1 block text-xs font-medium text-[var(--color-ink-muted)]">
                  Statut
                </label>
                <select
                  value={filtreStatut}
                  onChange={(e) => setFiltreStatut(e.target.value)}
                  className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
                >
                  <option value="tous">Tous les statuts</option>
                  {STATUTS_TACHE.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>

              <div className="min-w-[140px] flex-1">
                <label className="mb-1 block text-xs font-medium text-[var(--color-ink-muted)]">
                  Cible
                </label>
                <select
                  value={filtreCible}
                  onChange={(e) => setFiltreCible(e.target.value)}
                  className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
                >
                  <option value="toutes">Toutes les cibles</option>
                  {CIBLES_TACHE.map((c) => (
                    <option key={c} value={c}>
                      {CIBLE_LABELS[c]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="min-w-[160px] flex-1">
                <label className="mb-1 block text-xs font-medium text-[var(--color-ink-muted)]">
                  Type de tâche
                </label>
                <select
                  value={filtreTypeId}
                  onChange={(e) => setFiltreTypeId(e.target.value)}
                  className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
                >
                  <option value="tous">Tous les types</option>
                  {typesTaches.map((tt) => (
                    <option key={tt.id} value={String(tt.id)}>
                      {tt.nom}
                    </option>
                  ))}
                </select>
              </div>

              <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm font-medium text-[var(--color-ink)]">
                <input
                  type="checkbox"
                  checked={filtreRecurrente}
                  onChange={(e) => setFiltreRecurrente(e.target.checked)}
                  className="h-4 w-4 rounded accent-[var(--color-foret)]"
                />
                <span>Récurrentes uniquement</span>
              </label>
            </div>
          </Card>

          {tachesFiltrees.length === 0 ? (
            <EmptyState
              title="Aucune tâche ne correspond à ces filtres"
              description="Ajustez vos critères de filtrage ou planifiez une nouvelle tâche."
              action={
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setFiltreStatut("tous");
                    setFiltreCible("toutes");
                    setFiltreTypeId("tous");
                    setFiltreRecurrente(false);
                  }}
                >
                  Réinitialiser les filtres
                </Button>
              }
            />
          ) : (
            <div className="space-y-2.5">
              {tachesFiltrees.map((item) => (
                <Card key={item.id} padding="sm">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-[var(--color-ink)]">
                          {item.typeNom}
                        </span>
                        <span
                          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUT_STYLES[item.statut]}`}
                        >
                          {item.statut}
                        </span>
                        {item.recurrente && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-graine-light)] px-2.5 py-0.5 text-xs font-medium text-[#5B21B6]">
                            <Repeat className="h-3 w-3" />
                            {item.frequence}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--color-ink-muted)] sm:text-sm">
                        <span>Cible : {decrireCible(item)}</span>
                        <span>Prévue : {formatDateFr(item.datePrevue)}</span>
                        {item.dateRealisation && (
                          <span>
                            Réalisée : {formatDateFr(item.dateRealisation)}
                          </span>
                        )}
                      </div>

                      {item.observations && (
                        <p className="text-xs text-[var(--color-ink-muted)]">
                          {item.observations}
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-2">
                      {item.statut === "à faire" && (
                        <>
                          <Button
                            variant="primary"
                            size="xs"
                            icon={<Check className="h-3.5 w-3.5" />}
                            onClick={() => ouvrirActionTache(item, "realiser")}
                          >
                            Réaliser
                          </Button>
                          <Button
                            variant="secondary"
                            size="xs"
                            icon={<XCircle className="h-3.5 w-3.5" />}
                            onClick={() => ouvrirActionTache(item, "annuler")}
                          >
                            Annuler
                          </Button>
                        </>
                      )}
                      <Button
                        variant="ghost"
                        size="xs"
                        icon={<Trash2 className="h-3.5 w-3.5 text-red-600" />}
                        aria-label={`Supprimer la tâche ${item.typeNom}`}
                        onClick={() => void handleSupprimerTache(item)}
                      />
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ONGLET 3 : Types de tâches (F-TA-01) */}
      {onglet === "types" && (
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Référentiel des types de tâches</CardTitle>
                <CardDescription>
                  Définissez les catégories de tâches récurrentes ou ponctuelles
                  (entretien système, taille, apport de sels, nettoyage…).
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <form
                onSubmit={(e) => void handleCreerTypeTache(e)}
                className="flex flex-col gap-2 sm:flex-row"
              >
                <input
                  type="text"
                  value={nouveauTypeNom}
                  onChange={(e) => setNouveauTypeNom(e.target.value)}
                  placeholder="Ex. Nettoyage pompe, Taille gourmands, Contrôle filtre..."
                  className="min-h-10 flex-1 rounded-xl border border-[var(--color-border)] bg-white px-3.5 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
                  required
                />
                <Button
                  type="submit"
                  variant="primary"
                  icon={<Plus className="h-4 w-4" />}
                  loading={typeSaving}
                >
                  Ajouter ce type
                </Button>
              </form>

              {typesTaches.length === 0 ? (
                <EmptyState
                  title="Aucun type de tâche configuré"
                  description="Créez votre premier type de tâche ci-dessus."
                />
              ) : (
                <ul className="divide-y divide-[var(--color-border)] rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]/40">
                  {typesTaches.map((tt) => (
                    <li
                      key={tt.id}
                      className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
                    >
                      {editingTypeId === tt.id ? (
                        <div className="flex flex-1 flex-wrap items-center gap-2">
                          <input
                            type="text"
                            value={editingTypeNom}
                            onChange={(e) => setEditingTypeNom(e.target.value)}
                            className="min-h-9 flex-1 rounded-lg border border-[var(--color-foret)] bg-white px-3 py-1.5 text-sm text-[var(--color-ink)] focus:outline-none"
                            autoFocus
                          />
                          <Button
                            size="xs"
                            variant="primary"
                            icon={<Check className="h-3.5 w-3.5" />}
                            loading={typeSaving}
                            onClick={() => void handleModifierTypeTache(tt.id)}
                          >
                            Valider
                          </Button>
                          <Button
                            size="xs"
                            variant="ghost"
                            icon={<X className="h-3.5 w-3.5" />}
                            onClick={() => {
                              setEditingTypeId(null);
                              setEditingTypeNom("");
                            }}
                          >
                            Annuler
                          </Button>
                        </div>
                      ) : (
                        <>
                          <div className="flex items-center gap-2.5">
                            <Tag className="h-4 w-4 text-[var(--color-foret)]" />
                            <span className="text-sm font-medium text-[var(--color-ink)]">
                              {tt.nom}
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <Button
                              size="xs"
                              variant="secondary"
                              icon={<Edit3 className="h-3.5 w-3.5" />}
                              onClick={() => {
                                setEditingTypeId(tt.id);
                                setEditingTypeNom(tt.nom);
                              }}
                            >
                              Renommer
                            </Button>
                            <Button
                              size="xs"
                              variant="ghost"
                              icon={
                                <Trash2 className="h-3.5 w-3.5 text-red-600" />
                              }
                              aria-label={`Supprimer ${tt.nom}`}
                              onClick={() => void handleSupprimerTypeTache(tt)}
                            />
                          </div>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* MODALE : Planifier une tâche (F-TA-02) */}
      <Modal
        open={modalPlanifierOpen}
        onClose={() => setModalPlanifierOpen(false)}
        title="Planifier une tâche"
        description="Associez un type de tâche à une cible, une échéance et éventuellement une récurrence."
        size="lg"
      >
        <form
          id="form-planifier-tache"
          onSubmit={(e) => void handlePlanifier(e)}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                Type de tâche *
              </label>
              <select
                value={planTypeId}
                onChange={(e) => setPlanTypeId(e.target.value)}
                required
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2.5 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
              >
                <option value="" disabled>
                  Choisir un type...
                </option>
                {typesTaches.map((tt) => (
                  <option key={tt.id} value={String(tt.id)}>
                    {tt.nom}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                Date prévue *
              </label>
              <input
                type="date"
                value={planDatePrevue}
                onChange={(e) => setPlanDatePrevue(e.target.value)}
                required
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2.5 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
              />
            </div>
          </div>

          {/* Cible */}
          <div className="space-y-2.5">
            <span className="block text-xs font-semibold text-[var(--color-ink)]">
              Cible de la tâche *
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(["système", "plant", "groupe"] as const).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setPlanCible(c)}
                  className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                    planCible === c
                      ? "border-[var(--color-foret)] bg-[var(--color-foret-light)] text-[var(--color-foret)]"
                      : "border-[var(--color-border)] bg-white text-[var(--color-ink-muted)] hover:bg-[var(--color-surface)]"
                  }`}
                >
                  {c === "système"
                    ? "Système"
                    : c === "plant"
                      ? "Plant"
                      : "Groupe"}
                </button>
              ))}
            </div>

            {planCible === "plant" && (
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--color-ink-muted)]">
                  Sélectionner le plant actif *
                </label>
                {plantsActifs.length === 0 ? (
                  <p className="rounded-xl border border-[var(--color-ambre)]/40 bg-[var(--color-ambre-light)] px-3 py-2 text-xs text-[#8A4F10]">
                    Aucun plant actif n&apos;est actuellement enregistré.
                  </p>
                ) : (
                  <select
                    value={planPlantId}
                    onChange={(e) => setPlanPlantId(e.target.value)}
                    required
                    className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2.5 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
                  >
                    <option value="" disabled>
                      Choisir un plant...
                    </option>
                    {plantsActifs.map((p) => (
                      <option key={p.id} value={String(p.id)}>
                        #{p.id} — {p.varieteNom} ({p.emplacement.libelle} ·{" "}
                        {p.etat})
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            {planCible === "groupe" && (
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--color-ink-muted)]">
                  Sélectionner le groupe de plants actif *
                </label>
                {groupesActifs.length === 0 ? (
                  <p className="rounded-xl border border-[var(--color-ambre)]/40 bg-[var(--color-ambre-light)] px-3 py-2 text-xs text-[#8A4F10]">
                    Aucun groupe de plants actif n&apos;est actuellement
                    enregistré.
                  </p>
                ) : (
                  <select
                    value={planGroupeId}
                    onChange={(e) => setPlanGroupeId(e.target.value)}
                    required
                    className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2.5 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
                  >
                    <option value="" disabled>
                      Choisir un groupe...
                    </option>
                    {groupesActifs.map((g) => (
                      <option key={g.id} value={String(g.id)}>
                        #{g.id} — {g.varieteNom} ({g.emplacement.libelle} ·{" "}
                        {g.etat})
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}
          </div>

          {/* Récurrence */}
          <div className="space-y-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)]/70 p-3.5">
            <label className="flex cursor-pointer items-center gap-2.5 text-sm font-semibold text-[var(--color-ink)]">
              <input
                type="checkbox"
                checked={planRecurrente}
                onChange={(e) => setPlanRecurrente(e.target.checked)}
                className="h-4 w-4 rounded accent-[var(--color-foret)]"
              />
              <Repeat className="h-4 w-4 text-[var(--color-graine)]" />
              <span>Tâche récurrente (génère la prochaine échéance)</span>
            </label>

            {planRecurrente && (
              <div className="space-y-2.5">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--color-ink-muted)]">
                    Fréquence libre *
                  </label>
                  <input
                    type="text"
                    value={planFrequence}
                    onChange={(e) => setPlanFrequence(e.target.value)}
                    placeholder="Ex. Toutes les 2 semaines, Tous les 10 jours..."
                    required
                    className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {FREQUENCES_RAPIDES.map((preset) => (
                    <button
                      key={preset.valeur}
                      type="button"
                      onClick={() => setPlanFrequence(preset.valeur)}
                      className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                        planFrequence === preset.valeur
                          ? "border-[var(--color-graine)] bg-[var(--color-graine-light)] text-[#5B21B6]"
                          : "border-[var(--color-border)] bg-white text-[var(--color-ink-muted)] hover:bg-[var(--color-foret-light)]/60"
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
              Observations (optionnel)
            </label>
            <textarea
              rows={2}
              value={planObservations}
              onChange={(e) => setPlanObservations(e.target.value)}
              placeholder="Consignes, matériel nécessaire ou repères..."
              className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              onClick={() => setModalPlanifierOpen(false)}
            >
              Annuler
            </Button>
            <Button type="submit" variant="primary" loading={planSaving}>
              Enregistrer la tâche
            </Button>
          </div>
        </form>
      </Modal>

      {/* MODALE : Réaliser ou Annuler une tâche (F-TA-03) */}
      <Modal
        open={actionTache !== null}
        onClose={() => setActionTache(null)}
        title={
          actionTache?.mode === "realiser"
            ? `Réaliser : ${actionTache.tache.typeNom}`
            : `Annuler : ${actionTache?.tache.typeNom ?? ""}`
        }
        description={
          actionTache?.mode === "realiser" && actionTache.tache.recurrente
            ? `Tâche récurrente (${actionTache.tache.frequence}) : la prochaine occurrence sera planifiée automatiquement.`
            : "L'opération sera consignée dans le journal des opérations."
        }
        size="md"
      >
        {actionTache && (
          <form
            onSubmit={(e) => void handleConfirmerAction(e)}
            className="space-y-4"
          >
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                {actionTache.mode === "realiser"
                  ? "Date de réalisation *"
                  : "Date d'annulation *"}
              </label>
              <input
                type="date"
                value={actionDate}
                onChange={(e) => setActionDate(e.target.value)}
                required
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2.5 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                Observations (optionnel)
              </label>
              <textarea
                rows={3}
                value={actionObservations}
                onChange={(e) => setActionObservations(e.target.value)}
                placeholder={
                  actionTache.mode === "realiser"
                    ? "Constat terrain, état constaté, ajustement effectué..."
                    : "Raison de l'annulation..."
                }
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setActionTache(null)}>
                Fermer
              </Button>
              <Button
                type="submit"
                variant={actionTache.mode === "realiser" ? "primary" : "danger"}
                loading={actionSaving}
                icon={
                  actionTache.mode === "realiser" ? (
                    <Check className="h-4 w-4" />
                  ) : (
                    <XCircle className="h-4 w-4" />
                  )
                }
              >
                {actionTache.mode === "realiser"
                  ? "Confirmer la réalisation"
                  : "Confirmer l'annulation"}
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
