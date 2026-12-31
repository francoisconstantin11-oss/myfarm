"use client";

import React, {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  Filter,
  Flower2,
  Package,
  Plus,
  RefreshCw,
  Search,
  ShoppingBag,
  ShoppingBasket,
  Sprout,
  Trash2,
  X,
} from "lucide-react";
import {
  ETATS_PLANT,
  TYPES_EMPLACEMENT,
  type EtatPlant,
  type TypeEmplacement,
} from "@/db/schema/00-enums";
import type {
  FournisseurRecord,
  VarieteEnrichie,
} from "@/modules/cultures-semences/queries";
import type { EmplacementListeItem } from "@/modules/emplacements/queries";
import type { GroupeEnrichi, PlantEnrichi } from "@/modules/plants/queries";
import { STYLES_ETATS_PLANT } from "@/shared/domain/constants";
import {
  BadgeEtat,
  Button,
  Card,
  EmptyState,
  Modal,
  ToastBanner,
  apiFetch,
  formatDateFr,
  todayIsoClient,
  useToast,
} from "@/components/ui";

type OngletPlants = "plants" | "groupes";
type FiltreEtat = "actifs" | "tous" | EtatPlant;

function formaterEmplacementItem(emp: EmplacementListeItem): string {
  if (emp.type === "godet") {
    return `${emp.tourNumero ?? "Tour"} · G${emp.position ?? "?"}`;
  }
  if (emp.type === "seau") {
    if (emp.tourNumero && emp.nom) return `${emp.tourNumero} · ${emp.nom}`;
    return emp.nom ?? emp.tourNumero ?? `Seau #${emp.id}`;
  }
  if (emp.type === "alvéole") {
    return `${emp.plateauNumero ?? "Plateau"} · A${emp.position ?? "?"}`;
  }
  return emp.nom
    ? `${emp.bacNumero ?? "Bac"} · ${emp.nom}`
    : `${emp.bacNumero ?? "Bac"} · Zone #${emp.id}`;
}

function labelTypeEmplacement(type: TypeEmplacement): string {
  switch (type) {
    case "alvéole":
      return "Alvéole (plateau)";
    case "godet":
      return "Godet (tour)";
    case "seau":
      return "Seau (base tour)";
    case "zone de bac":
      return "Zone de bac";
  }
}

function PlantsPageContent() {
  const toast = useToast();
  const searchParams = useSearchParams();

  const repiquerVersParam = searchParams.get("repiquerVers");
  const repiquerVersId =
    repiquerVersParam && /^\d+$/.test(repiquerVersParam)
      ? Number(repiquerVersParam)
      : null;

  const tabParam = searchParams.get("tab");
  const plantIdParam = searchParams.get("plantId");
  const highlightPlantId =
    plantIdParam && /^\d+$/.test(plantIdParam) ? Number(plantIdParam) : null;

  const [onglet, setOnglet] = useState<OngletPlants>(
    tabParam === "groupes" ? "groupes" : "plants",
  );
  const [plants, setPlants] = useState<PlantEnrichi[]>([]);
  const [groupes, setGroupes] = useState<GroupeEnrichi[]>([]);
  const [varietes, setVarietes] = useState<VarieteEnrichie[]>([]);
  const [fournisseurs, setFournisseurs] = useState<FournisseurRecord[]>([]);
  const [emplacements, setEmplacements] = useState<EmplacementListeItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [confirmArrachage, setConfirmArrachage] = useState<string | null>(null);

  // Filtres F-PL-10
  const [filtreEtat, setFiltreEtat] = useState<FiltreEtat>(
    repiquerVersId ? "germé" : "actifs",
  );
  const [filtreVarieteId, setFiltreVarieteId] = useState<string>("");
  const [filtreTypeEmp, setFiltreTypeEmp] = useState<string>("");
  const [recherche, setRecherche] = useState("");

  // Modale Achat de plants (F-PL-09)
  const [achatModalOpen, setAchatModalOpen] = useState(false);
  const [achatVarieteId, setAchatVarieteId] = useState("");
  const [achatFournisseurId, setAchatFournisseurId] = useState("");
  const [achatRefFournisseur, setAchatRefFournisseur] = useState("");
  const [achatDate, setAchatDate] = useState(todayIsoClient);
  const [achatDateRecolte, setAchatDateRecolte] = useState("");
  const [achatEmpTypeFilter, setAchatEmpTypeFilter] = useState<
    "godet" | "seau" | "zone de bac"
  >("godet");
  const [achatEmpIds, setAchatEmpIds] = useState<number[]>([]);
  const [achatSubmitting, setAchatSubmitting] = useState(false);

  useEffect(() => {
    if (tabParam === "groupes") {
      setOnglet("groupes");
    } else if (tabParam === "plants") {
      setOnglet("plants");
    }
  }, [tabParam]);

  useEffect(() => {
    if (repiquerVersId) {
      setOnglet("plants");
      setFiltreEtat("germé");
    }
  }, [repiquerVersId]);

  const chargerDonnees = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [plantsRes, groupesRes, varietesRes, fournisseursRes, empRes] =
        await Promise.all([
          apiFetch<{ plants: PlantEnrichi[] }>("/api/plants"),
          apiFetch<{ groupes: GroupeEnrichi[] }>("/api/groupes"),
          apiFetch<{ items: VarieteEnrichie[] }>("/api/varietes"),
          apiFetch<{ items: FournisseurRecord[] }>("/api/fournisseurs"),
          apiFetch<{ emplacements: EmplacementListeItem[] }>("/api/emplacements"),
        ]);
      setPlants(plantsRes.plants ?? []);
      setGroupes(groupesRes.groupes ?? []);
      setVarietes(varietesRes.items ?? []);
      setFournisseurs(fournisseursRes.items ?? []);
      setEmplacements(empRes.emplacements ?? []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Impossible de charger la liste des plants.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void chargerDonnees();
  }, [chargerDonnees]);

  const emplacementCibleRepiquage = useMemo(() => {
    if (!repiquerVersId) return null;
    return emplacements.find((e) => e.id === repiquerVersId) ?? null;
  }, [emplacements, repiquerVersId]);

  const plantsFiltres = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    return plants.filter((p) => {
      if (filtreEtat === "actifs" && p.etat === "arraché") return false;
      if (
        filtreEtat !== "actifs" &&
        filtreEtat !== "tous" &&
        p.etat !== filtreEtat
      ) {
        return false;
      }
      if (filtreVarieteId && p.varieteId !== Number(filtreVarieteId)) {
        return false;
      }
      if (filtreTypeEmp && p.emplacement.type !== filtreTypeEmp) {
        return false;
      }
      if (q) {
        const hay = [
          p.varieteNom,
          p.cultureNom,
          p.emplacement.libelle,
          p.fournisseurNom ?? "",
          `#${p.id}`,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [plants, filtreEtat, filtreVarieteId, filtreTypeEmp, recherche]);

  const groupesFiltres = useMemo(() => {
    const q = recherche.trim().toLowerCase();
    return groupes.filter((g) => {
      if (filtreEtat === "actifs" && g.etat === "arraché") return false;
      if (
        filtreEtat !== "actifs" &&
        filtreEtat !== "tous" &&
        g.etat !== filtreEtat
      ) {
        return false;
      }
      if (filtreVarieteId && g.varieteId !== Number(filtreVarieteId)) {
        return false;
      }
      if (filtreTypeEmp && g.emplacement.type !== filtreTypeEmp) {
        return false;
      }
      if (q) {
        const hay = [
          g.varieteNom,
          g.cultureNom,
          g.emplacement.libelle,
          `#${g.id}`,
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [groupes, filtreEtat, filtreVarieteId, filtreTypeEmp, recherche]);

  const stats = useMemo(() => {
    const plantsActifs = plants.filter((p) => p.etat !== "arraché").length;
    const plantsGermes = plants.filter((p) => p.etat === "germé").length;
    const plantsRecoltables = plants.filter(
      (p) => p.etat === "récoltable",
    ).length;
    const groupesActifs = groupes.filter((g) => g.etat !== "arraché").length;
    return {
      plantsActifs,
      plantsGermes,
      plantsRecoltables,
      groupesActifs,
    };
  }, [plants, groupes]);

  // Emplacements éligibles à l'achat de plants (pas les alvéoles)
  const emplacementsAchatDisponibles = useMemo(() => {
    return emplacements
      .filter((e) => e.type === achatEmpTypeFilter)
      .filter((e) => (e.type === "godet" ? e.nbPlantsActifs === 0 : true))
      .sort((a, b) =>
        formaterEmplacementItem(a).localeCompare(
          formaterEmplacementItem(b),
          "fr",
          { numeric: true },
        ),
      );
  }, [emplacements, achatEmpTypeFilter]);

  const openAchatModal = () => {
    setAchatVarieteId(varietes[0] ? String(varietes[0].id) : "");
    setAchatFournisseurId(fournisseurs[0] ? String(fournisseurs[0].id) : "");
    setAchatRefFournisseur("");
    setAchatDate(todayIsoClient());
    setAchatDateRecolte("");
    setAchatEmpTypeFilter("godet");
    setAchatEmpIds([]);
    setAchatModalOpen(true);
  };

  const toggleAchatEmp = (id: number) => {
    setAchatEmpIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSubmitAchat = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!achatVarieteId) {
      toast.warning("Sélectionne une variété.");
      return;
    }
    if (!achatFournisseurId) {
      toast.warning(
        "Sélectionne un fournisseur (crée-le d'abord dans Référentiels si nécessaire).",
      );
      return;
    }
    if (achatEmpIds.length === 0) {
      toast.warning("Choisis au moins un emplacement pour les plants achetés.");
      return;
    }

    setAchatSubmitting(true);
    try {
      await apiFetch("/api/plants/achat", {
        method: "POST",
        body: JSON.stringify({
          varieteId: Number(achatVarieteId),
          fournisseurId: Number(achatFournisseurId),
          referenceFournisseur: achatRefFournisseur.trim() || null,
          dateAchat: achatDate,
          emplacementIds: achatEmpIds,
          dateCibleRecolte: achatDateRecolte || null,
        }),
      });
      toast.success(
        `${achatEmpIds.length} plant(s) acheté(s) créé(s) directement « en croissance ».`,
      );
      setAchatModalOpen(false);
      await chargerDonnees();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Impossible d'enregistrer l'achat de plants.",
      );
    } finally {
      setAchatSubmitting(false);
    }
  };

  const runAction = async (
    key: string,
    fn: () => Promise<void>,
    successMsg: string,
  ) => {
    setBusyKey(key);
    try {
      await fn();
      toast.success(successMsg);
      await chargerDonnees();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Action impossible pour le moment.",
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleGerminationPlant = (p: PlantEnrichi) =>
    runAction(
      `germer-p-${p.id}`,
      async () => {
        await apiFetch(`/api/plants/${p.id}/germination`, {
          method: "POST",
          body: JSON.stringify({ date: todayIsoClient() }),
        });
      },
      `Germination enregistrée pour ${p.varieteNom} (#${p.id}).`,
    );

  const handleRepiquerDirectVersCible = (p: PlantEnrichi) => {
    if (!repiquerVersId) return;
    void runAction(
      `repiquer-p-${p.id}`,
      async () => {
        await apiFetch(`/api/plants/${p.id}/repiquer`, {
          method: "POST",
          body: JSON.stringify({
            emplacementDestinationId: repiquerVersId,
            date: todayIsoClient(),
          }),
        });
      },
      `${p.varieteNom} (#${p.id}) repiqué vers ${
        emplacementCibleRepiquage
          ? formaterEmplacementItem(emplacementCibleRepiquage)
          : `l'emplacement #${repiquerVersId}`
      }.`,
    );
  };

  const handlePasserRecoltablePlant = (p: PlantEnrichi) =>
    runAction(
      `recoltable-p-${p.id}`,
      async () => {
        await apiFetch(`/api/plants/${p.id}/etat`, {
          method: "POST",
          body: JSON.stringify({
            nouvelEtat: "récoltable",
            date: todayIsoClient(),
          }),
        });
      },
      `${p.varieteNom} (#${p.id}) passé à l'état « récoltable ».`,
    );

  const handleArracherPlant = (p: PlantEnrichi) =>
    runAction(
      `arracher-p-${p.id}`,
      async () => {
        await apiFetch(`/api/plants/${p.id}/arracher`, {
          method: "POST",
          body: JSON.stringify({ date: todayIsoClient() }),
        });
        setConfirmArrachage(null);
      },
      `${p.varieteNom} (#${p.id}) arraché — emplacement libéré.`,
    );

  const handleGerminationGroupe = (g: GroupeEnrichi) =>
    runAction(
      `germer-g-${g.id}`,
      async () => {
        await apiFetch(`/api/groupes/${g.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            action: "germination",
            date: todayIsoClient(),
          }),
        });
      },
      `Germination du groupe ${g.varieteNom} (#${g.id}) enregistrée (passé en croissance).`,
    );

  const handlePasserEtatGroupe = (g: GroupeEnrichi, nouvelEtat: EtatPlant) =>
    runAction(
      `etat-g-${g.id}-${nouvelEtat}`,
      async () => {
        await apiFetch(`/api/groupes/${g.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            action: "etat",
            nouvelEtat,
            date: todayIsoClient(),
          }),
        });
      },
      `Groupe ${g.varieteNom} (#${g.id}) passé à l'état « ${nouvelEtat} ».`,
    );

  const handleArracherGroupe = (g: GroupeEnrichi) =>
    runAction(
      `arracher-g-${g.id}`,
      async () => {
        await apiFetch(`/api/groupes/${g.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            action: "arracher",
            date: todayIsoClient(),
          }),
        });
        setConfirmArrachage(null);
      },
      `Groupe ${g.varieteNom} (#${g.id}) arraché.`,
    );

  const hasActiveFilters =
    filtreEtat !== "actifs" ||
    filtreVarieteId !== "" ||
    filtreTypeEmp !== "" ||
    recherche.trim() !== "";

  return (
    <div className="space-y-5">
      {/* En-tête */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--color-ink)] sm:text-3xl">
            Plants &amp; Semis
          </h1>
          <p className="mt-0.5 text-sm text-[var(--color-ink-muted)]">
            {stats.plantsActifs} plant(s) actif(s) · {stats.plantsGermes} germé(s)
            à repiquer · {stats.plantsRecoltables} récoltable(s) ·{" "}
            {stats.groupesActifs} groupe(s) en semis direct
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void chargerDonnees()}
            loading={loading}
            icon={<RefreshCw className="h-4 w-4" />}
          >
            Actualiser
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={openAchatModal}
            icon={<ShoppingBag className="h-4 w-4" />}
          >
            + Achat de plants
          </Button>
          <Link href="/plants/semis">
            <Button
              variant="primary"
              size="sm"
              icon={<Plus className="h-4 w-4" />}
            >
              + Nouveau semis
            </Button>
          </Link>
        </div>
      </div>

      {error && (
        <ToastBanner
          type="error"
          message={error}
          onClose={() => setError(null)}
        />
      )}

      {/* Bandeau contextuel de repiquage vers un emplacement choisi depuis /serre */}
      {repiquerVersId && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--color-eau)]/40 bg-[var(--color-eau-light)] px-4 py-3 text-sm text-[#145D73]">
          <div className="flex items-center gap-2">
            <Sprout className="h-5 w-5 shrink-0 text-[var(--color-eau)]" />
            <div>
              <p className="font-semibold">
                Mode repiquage rapide vers{" "}
                {emplacementCibleRepiquage
                  ? formaterEmplacementItem(emplacementCibleRepiquage)
                  : `l'emplacement #${repiquerVersId}`}
              </p>
              <p className="text-xs">
                Clique sur « Repiquer ici » sur un plant germé ci-dessous pour
                l&apos;y transférer immédiatement.
              </p>
            </div>
          </div>
          <Link href="/plants">
            <Button variant="secondary" size="xs" icon={<X className="h-3.5 w-3.5" />}>
              Quitter
            </Button>
          </Link>
        </div>
      )}

      {/* Onglets Plants individuels / Groupes */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--color-border)] pb-3">
        <div
          role="tablist"
          aria-label="Types de suivi végétal"
          className="inline-flex rounded-xl border border-[var(--color-border)] bg-white p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={onglet === "plants"}
            onClick={() => setOnglet("plants")}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors ${
              onglet === "plants"
                ? "bg-[var(--color-foret)] text-white shadow-xs"
                : "text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
            }`}
          >
            <Sprout className="h-4 w-4" aria-hidden="true" />
            <span>Plants individuels ({plantsFiltres.length})</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={onglet === "groupes"}
            onClick={() => setOnglet("groupes")}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors ${
              onglet === "groupes"
                ? "bg-[var(--color-foret)] text-white shadow-xs"
                : "text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
            }`}
          >
            <Package className="h-4 w-4" aria-hidden="true" />
            <span>Groupes — semis direct ({groupesFiltres.length})</span>
          </button>
        </div>

        {/* Raccourci filtres rapides par état */}
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { value: "actifs", label: "Actifs" },
              { value: "semé", label: "Semés" },
              { value: "germé", label: "Germés" },
              { value: "en croissance", label: "Croissance" },
              { value: "récoltable", label: "Récoltables" },
              { value: "en production de graines", label: "Graines" },
              { value: "arraché", label: "Arrachés" },
              { value: "tous", label: "Tous" },
            ] as const
          ).map((chip) => {
            const active = filtreEtat === chip.value;
            return (
              <button
                key={chip.value}
                type="button"
                onClick={() => setFiltreEtat(chip.value)}
                className={`rounded-full border px-2.5 py-1 text-xs font-semibold transition-colors ${
                  active
                    ? "border-[var(--color-foret)] bg-[var(--color-foret)] text-white"
                    : "border-[var(--color-border)] bg-white text-[var(--color-ink-muted)] hover:border-[var(--color-foret)]/40 hover:text-[var(--color-ink)]"
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Barre de filtres avancés */}
      <Card padding="sm">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--color-ink-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder="Rechercher variété, culture, tour…"
              aria-label="Rechercher un plant ou un groupe"
              className="w-full rounded-xl border border-[var(--color-border)] bg-white py-2 pr-3 pl-9 text-sm focus:border-[var(--color-foret)] focus:outline-none"
            />
          </div>

          <div>
            <select
              value={filtreVarieteId}
              onChange={(e) => setFiltreVarieteId(e.target.value)}
              aria-label="Filtrer par variété"
              className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm focus:border-[var(--color-foret)] focus:outline-none"
            >
              <option value="">Toutes les variétés</option>
              {varietes.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.cultureNom} — {v.nom}
                </option>
              ))}
            </select>
          </div>

          <div>
            <select
              value={filtreTypeEmp}
              onChange={(e) => setFiltreTypeEmp(e.target.value)}
              aria-label="Filtrer par type d'emplacement"
              className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm focus:border-[var(--color-foret)] focus:outline-none"
            >
              <option value="">Tous les types d&apos;emplacement</option>
              {TYPES_EMPLACEMENT.map((t) => (
                <option key={t} value={t}>
                  {labelTypeEmplacement(t)}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-between gap-2">
            <select
              value={filtreEtat}
              onChange={(e) => setFiltreEtat(e.target.value as FiltreEtat)}
              aria-label="Filtrer par état"
              className="min-w-0 flex-1 rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm focus:border-[var(--color-foret)] focus:outline-none"
            >
              <option value="actifs">États actifs uniquement</option>
              <option value="tous">Tous les états (inclus arrachés)</option>
              {ETATS_PLANT.map((etat) => (
                <option key={etat} value={etat}>
                  {STYLES_ETATS_PLANT[etat].label}
                </option>
              ))}
            </select>

            {hasActiveFilters && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setFiltreEtat("actifs");
                  setFiltreVarieteId("");
                  setFiltreTypeEmp("");
                  setRecherche("");
                }}
                icon={<Filter className="h-3.5 w-3.5" />}
              >
                Effacer
              </Button>
            )}
          </div>
        </div>
      </Card>

      {/* Liste des Plants individuels */}
      {onglet === "plants" ? (
        loading && plants.length === 0 ? (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-36 animate-pulse rounded-2xl border border-[var(--color-border)] bg-white"
              />
            ))}
          </div>
        ) : plantsFiltres.length === 0 ? (
          <EmptyState
            title="Aucun plant ne correspond à ces filtres"
            description="Lance un semis en plateau ou enregistre un achat de plants pour commencer le suivi du cycle de vie."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Link href="/plants/semis">
                  <Button variant="primary" size="sm">
                    + Nouveau semis
                  </Button>
                </Link>
                <Button variant="secondary" size="sm" onClick={openAchatModal}>
                  + Achat de plants
                </Button>
              </div>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {plantsFiltres.map((p) => {
              const confirmKey = `p-${p.id}`;
              const isHighlighted = highlightPlantId === p.id;
              return (
                <Card
                  key={p.id}
                  padding="sm"
                  className={`flex flex-col justify-between gap-3 transition-shadow hover:shadow-sm ${
                    isHighlighted
                      ? "border-[var(--color-foret)] ring-2 ring-[var(--color-foret)]/25"
                      : ""
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Link
                            href={`/plants/detail?id=${p.id}`}
                            className="truncate text-base font-bold text-[var(--color-ink)] hover:text-[var(--color-foret)] hover:underline"
                          >
                            {p.varieteNom}
                          </Link>
                          <span className="text-xs font-medium text-[var(--color-ink-muted)]">
                            #{p.id}
                          </span>
                        </div>
                        <p className="text-xs text-[var(--color-ink-muted)]">
                          {p.cultureNom} ·{" "}
                          {p.origine === "semis"
                            ? `Semis le ${formatDateFr(p.dateSemis)}`
                            : `Achat le ${formatDateFr(p.dateAchat)}${
                                p.fournisseurNom
                                  ? ` (${p.fournisseurNom})`
                                  : ""
                              }`}
                        </p>
                      </div>

                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <BadgeEtat etat={p.etat} size="xs" compact />
                        {p.productionGraines && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-graine-light)] px-2 py-0.5 text-[10px] font-semibold text-[#5B21B6]">
                            <Flower2 className="h-3 w-3" aria-hidden="true" />
                            Graines
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="inline-flex items-center gap-1 rounded-lg bg-[var(--color-surface)] px-2.5 py-1 font-semibold text-[var(--color-ink)] ring-1 ring-[var(--color-border)]">
                        {p.emplacement.libelle}
                        <span className="font-normal text-[var(--color-ink-muted)]">
                          ({p.emplacement.type})
                        </span>
                      </span>
                      {p.dateCibleGermination && p.etat === "semé" && (
                        <span className="text-[var(--color-ink-muted)]">
                          Germ. cible : {formatDateFr(p.dateCibleGermination)}
                        </span>
                      )}
                      {p.dateCibleRecolte &&
                        (p.etat === "en croissance" ||
                          p.etat === "récoltable") && (
                          <span className="text-[var(--color-ink-muted)]">
                            Récolte cible : {formatDateFr(p.dateCibleRecolte)}
                          </span>
                        )}
                    </div>
                  </div>

                  {/* Actions rapides sur le plant */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border)] pt-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {p.etat === "semé" && (
                        <Button
                          variant="water"
                          size="xs"
                          loading={busyKey === `germer-p-${p.id}`}
                          onClick={() => void handleGerminationPlant(p)}
                          icon={<CheckCircle2 className="h-3.5 w-3.5" />}
                        >
                          Germination
                        </Button>
                      )}

                      {p.etat === "germé" && repiquerVersId && (
                        <Button
                          variant="primary"
                          size="xs"
                          loading={busyKey === `repiquer-p-${p.id}`}
                          onClick={() => handleRepiquerDirectVersCible(p)}
                          icon={<ArrowRight className="h-3.5 w-3.5" />}
                        >
                          Repiquer ici
                        </Button>
                      )}

                      {p.etat === "germé" && !repiquerVersId && (
                        <Link href={`/plants/detail?id=${p.id}&action=repiquer`}>
                          <Button
                            variant="primary"
                            size="xs"
                            icon={<ArrowRight className="h-3.5 w-3.5" />}
                          >
                            Repiquer
                          </Button>
                        </Link>
                      )}

                      {p.etat === "en croissance" && (
                        <Button
                          variant="primary"
                          size="xs"
                          loading={busyKey === `recoltable-p-${p.id}`}
                          onClick={() => void handlePasserRecoltablePlant(p)}
                          icon={<Sprout className="h-3.5 w-3.5" />}
                        >
                          Récoltable
                        </Button>
                      )}

                      {p.etat === "récoltable" && (
                        <Link href={`/recoltes?plantId=${p.id}`}>
                          <Button
                            variant="amber"
                            size="xs"
                            icon={<ShoppingBasket className="h-3.5 w-3.5" />}
                          >
                            Récolter
                          </Button>
                        </Link>
                      )}

                      {p.etat !== "arraché" &&
                        confirmArrachage !== confirmKey && (
                          <Button
                            variant="ghost"
                            size="xs"
                            onClick={() => setConfirmArrachage(confirmKey)}
                            icon={<Trash2 className="h-3.5 w-3.5 text-red-600" />}
                            className="text-red-700 hover:bg-red-50 hover:text-red-800"
                          >
                            Arracher
                          </Button>
                        )}

                      {confirmArrachage === confirmKey && (
                        <div className="flex items-center gap-1 rounded-lg bg-red-50 px-2 py-0.5 text-xs">
                          <Button
                            variant="danger"
                            size="xs"
                            loading={busyKey === `arracher-p-${p.id}`}
                            onClick={() => void handleArracherPlant(p)}
                          >
                            Confirmer
                          </Button>
                          <Button
                            variant="secondary"
                            size="xs"
                            onClick={() => setConfirmArrachage(null)}
                          >
                            Non
                          </Button>
                        </div>
                      )}
                    </div>

                    <Link href={`/plants/detail?id=${p.id}`}>
                      <Button
                        variant="secondary"
                        size="xs"
                        icon={<Eye className="h-3.5 w-3.5" />}
                      >
                        Fiche
                      </Button>
                    </Link>
                  </div>
                </Card>
              );
            })}
          </div>
        )
      ) : /* Liste des Groupes (semis direct) */ loading &&
        groupes.length === 0 ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {[1, 2].map((i) => (
            <div
              key={i}
              className="h-36 animate-pulse rounded-2xl border border-[var(--color-border)] bg-white"
            />
          ))}
        </div>
      ) : groupesFiltres.length === 0 ? (
        <EmptyState
          title="Aucun groupe de semis direct"
          description="Les semis directs en zone de bac ou en seau sont suivis par groupe de plants."
          action={
            <Link href="/plants/semis?mode=direct">
              <Button variant="primary" size="sm">
                + Nouveau semis direct
              </Button>
            </Link>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {groupesFiltres.map((g) => {
            const confirmKey = `g-${g.id}`;
            return (
              <Card
                key={g.id}
                padding="sm"
                className="flex flex-col justify-between gap-3"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="truncate text-base font-bold text-[var(--color-ink)]">
                          {g.varieteNom}
                        </span>
                        <span className="rounded-full bg-[var(--color-bois-light)] px-2 py-0.5 text-[11px] font-semibold text-[#7A532E]">
                          Groupe #{g.id}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--color-ink-muted)]">
                        {g.cultureNom} · Semé le {formatDateFr(g.dateSemis)} · ~
                        {g.nombreGraines} graines
                      </p>
                    </div>
                    <BadgeEtat etat={g.etat} size="xs" compact />
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="inline-flex items-center gap-1 rounded-lg bg-[var(--color-surface)] px-2.5 py-1 font-semibold text-[var(--color-ink)] ring-1 ring-[var(--color-border)]">
                      {g.emplacement.libelle}
                      <span className="font-normal text-[var(--color-ink-muted)]">
                        ({g.emplacement.type})
                      </span>
                    </span>
                    {g.dateCibleGermination && g.etat === "semé" && (
                      <span className="text-[var(--color-ink-muted)]">
                        Germ. cible : {formatDateFr(g.dateCibleGermination)}
                      </span>
                    )}
                    {g.dateCibleRecolte &&
                      (g.etat === "en croissance" ||
                        g.etat === "récoltable") && (
                        <span className="text-[var(--color-ink-muted)]">
                          Récolte cible : {formatDateFr(g.dateCibleRecolte)}
                        </span>
                      )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border)] pt-2.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {g.etat === "semé" && (
                      <Button
                        variant="water"
                        size="xs"
                        loading={busyKey === `germer-g-${g.id}`}
                        onClick={() => void handleGerminationGroupe(g)}
                        icon={<CheckCircle2 className="h-3.5 w-3.5" />}
                      >
                        Germination (→ croissance)
                      </Button>
                    )}

                    {g.etat === "germé" && (
                      <Button
                        variant="primary"
                        size="xs"
                        loading={busyKey === `etat-g-${g.id}-en croissance`}
                        onClick={() =>
                          void handlePasserEtatGroupe(g, "en croissance")
                        }
                      >
                        En croissance
                      </Button>
                    )}

                    {g.etat === "en croissance" && (
                      <Button
                        variant="primary"
                        size="xs"
                        loading={busyKey === `etat-g-${g.id}-récoltable`}
                        onClick={() =>
                          void handlePasserEtatGroupe(g, "récoltable")
                        }
                        icon={<Sprout className="h-3.5 w-3.5" />}
                      >
                        Passer récoltable
                      </Button>
                    )}

                    {(g.etat === "récoltable" ||
                      g.etat === "en croissance") && (
                      <Link href={`/recoltes?groupeId=${g.id}`}>
                        <Button
                          variant="amber"
                          size="xs"
                          icon={<ShoppingBasket className="h-3.5 w-3.5" />}
                        >
                          Récolter
                        </Button>
                      </Link>
                    )}

                    {g.etat !== "arraché" &&
                      confirmArrachage !== confirmKey && (
                        <Button
                          variant="ghost"
                          size="xs"
                          onClick={() => setConfirmArrachage(confirmKey)}
                          icon={<Trash2 className="h-3.5 w-3.5 text-red-600" />}
                          className="text-red-700 hover:bg-red-50 hover:text-red-800"
                        >
                          Arracher
                        </Button>
                      )}

                    {confirmArrachage === confirmKey && (
                      <div className="flex items-center gap-1 rounded-lg bg-red-50 px-2 py-0.5 text-xs">
                        <Button
                          variant="danger"
                          size="xs"
                          loading={busyKey === `arracher-g-${g.id}`}
                          onClick={() => void handleArracherGroupe(g)}
                        >
                          Confirmer
                        </Button>
                        <Button
                          variant="secondary"
                          size="xs"
                          onClick={() => setConfirmArrachage(null)}
                        >
                          Non
                        </Button>
                      </div>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Modale F-PL-09 — Achat de plants (création directe en croissance) */}
      <Modal
        open={achatModalOpen}
        onClose={() => setAchatModalOpen(false)}
        title="Enregistrer un achat de plants"
        description="Les plants achetés démarrent directement à l'état « en croissance » sur les emplacements choisis."
        size="lg"
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setAchatModalOpen(false)}
            >
              Annuler
            </Button>
            <Button
              type="submit"
              form="form-achat-plants"
              variant="primary"
              size="sm"
              loading={achatSubmitting}
              icon={<Check className="h-4 w-4" />}
            >
              Créer {achatEmpIds.length > 0 ? `(${achatEmpIds.length})` : ""}
            </Button>
          </>
        }
      >
        <form
          id="form-achat-plants"
          onSubmit={handleSubmitAchat}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="achat-variete"
                className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
              >
                Variété *
              </label>
              <select
                id="achat-variete"
                required
                value={achatVarieteId}
                onChange={(e) => setAchatVarieteId(e.target.value)}
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm focus:border-[var(--color-foret)] focus:outline-none"
              >
                <option value="">Sélectionner une variété…</option>
                {varietes.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.cultureNom} — {v.nom}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="achat-fournisseur"
                className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
              >
                Fournisseur *
              </label>
              <select
                id="achat-fournisseur"
                required
                value={achatFournisseurId}
                onChange={(e) => setAchatFournisseurId(e.target.value)}
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm focus:border-[var(--color-foret)] focus:outline-none"
              >
                <option value="">Sélectionner un fournisseur…</option>
                {fournisseurs.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.nom}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label
                htmlFor="achat-date"
                className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
              >
                Date d&apos;achat
              </label>
              <input
                id="achat-date"
                type="date"
                required
                value={achatDate}
                onChange={(e) => setAchatDate(e.target.value)}
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm focus:border-[var(--color-foret)] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="achat-ref"
                className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
              >
                Référence fournisseur
              </label>
              <input
                id="achat-ref"
                type="text"
                value={achatRefFournisseur}
                onChange={(e) => setAchatRefFournisseur(e.target.value)}
                placeholder="Ex. : Barquette 6 plants"
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm focus:border-[var(--color-foret)] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="achat-date-recolte"
                className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
              >
                Date cible récolte
              </label>
              <input
                id="achat-date-recolte"
                type="date"
                value={achatDateRecolte}
                onChange={(e) => setAchatDateRecolte(e.target.value)}
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm focus:border-[var(--color-foret)] focus:outline-none"
              />
            </div>
          </div>

          {/* Sélection des emplacements cibles */}
          <div className="space-y-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-[var(--color-ink)] uppercase">
                Emplacements d&apos;installation * ({achatEmpIds.length}{" "}
                sélectionné{achatEmpIds.length > 1 ? "s" : ""})
              </span>

              <div className="inline-flex rounded-lg border border-[var(--color-border)] bg-white p-0.5 text-xs">
                {(["godet", "seau", "zone de bac"] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setAchatEmpTypeFilter(t)}
                    className={`rounded-md px-2.5 py-1 font-semibold transition-colors ${
                      achatEmpTypeFilter === t
                        ? "bg-[var(--color-foret)] text-white"
                        : "text-[var(--color-ink-muted)]"
                    }`}
                  >
                    {t === "godet"
                      ? "Godets libres"
                      : t === "seau"
                        ? "Seaux"
                        : "Zones de bac"}
                  </button>
                ))}
              </div>
            </div>

            {emplacementsAchatDisponibles.length === 0 ? (
              <p className="py-4 text-center text-xs text-[var(--color-ink-muted)]">
                Aucun emplacement disponible pour ce type.
              </p>
            ) : (
              <div className="grid max-h-56 grid-cols-2 gap-1.5 overflow-y-auto sm:grid-cols-3">
                {emplacementsAchatDisponibles.map((emp) => {
                  const selected = achatEmpIds.includes(emp.id);
                  const nbOccupants = emp.nbPlantsActifs + emp.nbGroupesActifs;
                  return (
                    <button
                      key={emp.id}
                      type="button"
                      onClick={() => toggleAchatEmp(emp.id)}
                      className={`flex items-center justify-between gap-1 rounded-lg border px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                        selected
                          ? "border-[var(--color-foret)] bg-[var(--color-foret)] text-white"
                          : "border-[var(--color-border)] bg-white text-[var(--color-ink)] hover:border-[var(--color-foret)]/50"
                      }`}
                    >
                      <span className="truncate">
                        {formaterEmplacementItem(emp)}
                      </span>
                      {selected ? (
                        <Check className="h-3.5 w-3.5 shrink-0" />
                      ) : nbOccupants > 0 ? (
                        <span className="shrink-0 text-[10px] opacity-70">
                          ({nbOccupants})
                        </span>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            )}

            {achatEmpIds.length > 0 && (
              <div className="flex items-center justify-between pt-1 text-xs text-[var(--color-ink-muted)]">
                <span>
                  1 plant « en croissance » sera créé par emplacement sélectionné.
                </span>
                <button
                  type="button"
                  onClick={() => setAchatEmpIds([])}
                  className="font-semibold text-[var(--color-foret)] hover:underline"
                >
                  Tout désélectionner
                </button>
              </div>
            )}
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default function PlantsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-12 w-64 animate-pulse rounded-xl bg-white" />
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-36 animate-pulse rounded-2xl border border-[var(--color-border)] bg-white"
              />
            ))}
          </div>
        </div>
      }
    >
      <PlantsPageContent />
    </Suspense>
  );
}
