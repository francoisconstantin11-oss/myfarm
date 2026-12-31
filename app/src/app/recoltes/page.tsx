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
  AlertTriangle,
  Check,
  Edit3,
  Filter,
  Plus,
  RefreshCw,
  ShoppingBasket,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import {
  TYPES_RECOLTE,
  type TypeRecolte,
  type UniteRecolte,
} from "@/db/schema/00-enums";
import type { VarieteEnrichie } from "@/modules/cultures-semences/queries";
import type { GroupeEnrichi, PlantEnrichi } from "@/modules/plants/queries";
import type {
  GaspillageEnrichi,
  MotifGaspillageRecord,
  RecolteEnrichie,
} from "@/modules/recoltes/queries";
import type { CampagneAvecCompteur } from "@/modules/tracabilite/queries";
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
  todayIsoClient,
  useToast,
} from "@/components/ui";

type OngletRecoltes = "recoltes" | "gaspillages" | "motifs";
type TypeCibleRecolte = "plant" | "groupe";

function cumulerParUnite(
  items: ReadonlyArray<{ quantite: number; uniteRecolte: UniteRecolte }>,
): string {
  if (items.length === 0) return "0";
  const totals = new Map<UniteRecolte, number>();
  for (const item of items) {
    totals.set(
      item.uniteRecolte,
      (totals.get(item.uniteRecolte) ?? 0) + item.quantite,
    );
  }
  return Array.from(totals.entries())
    .map(([unite, sum]) => `${Math.round(sum * 100) / 100} ${unite}`)
    .join(" · ");
}

function RecoltesPageContent() {
  const toast = useToast();
  const searchParams = useSearchParams();

  const plantIdParam = searchParams.get("plantId");
  const groupeIdParam = searchParams.get("groupeId");
  const tabParam = searchParams.get("tab");

  const [onglet, setOnglet] = useState<OngletRecoltes>(
    tabParam === "gaspillages"
      ? "gaspillages"
      : tabParam === "motifs"
        ? "motifs"
        : "recoltes",
  );

  // Données référentielles & cibles actives
  const [plantsActifs, setPlantsActifs] = useState<PlantEnrichi[]>([]);
  const [groupesActifs, setGroupesActifs] = useState<GroupeEnrichi[]>([]);
  const [varietes, setVarietes] = useState<VarieteEnrichie[]>([]);
  const [campagnes, setCampagnes] = useState<CampagneAvecCompteur[]>([]);
  const [motifs, setMotifs] = useState<MotifGaspillageRecord[]>([]);

  // Données filtrées (F-RE-04)
  const [recoltes, setRecoltes] = useState<RecolteEnrichie[]>([]);
  const [gaspillages, setGaspillages] = useState<GaspillageEnrichi[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [initializedParams, setInitializedParams] = useState(false);

  // Filtres F-RE-04
  const [filtreCampagneId, setFiltreCampagneId] = useState("");
  const [filtreVarieteId, setFiltreVarieteId] = useState("");
  const [filtreTypeRecolte, setFiltreTypeRecolte] = useState("");
  const [filtreMotifId, setFiltreMotifId] = useState("");
  const [filtreDateDebut, setFiltreDateDebut] = useState("");
  const [filtreDateFin, setFiltreDateFin] = useState("");

  // Formulaire Récolte rapide (F-RE-01)
  const [cibleType, setCibleType] = useState<TypeCibleRecolte>(
    groupeIdParam ? "groupe" : "plant",
  );
  const [selectedPlantId, setSelectedPlantId] = useState("");
  const [selectedGroupeId, setSelectedGroupeId] = useState("");
  const [recDate, setRecDate] = useState(todayIsoClient);
  const [recQuantite, setRecQuantite] = useState("");
  const [recType, setRecType] = useState<TypeRecolte>("successive");
  const [recArracherApres, setRecArracherApres] = useState(false);
  const [recSubmitting, setRecSubmitting] = useState(false);

  // Formulaire Gaspillage (F-RE-02)
  const [gaspVarieteId, setGaspVarieteId] = useState("");
  const [gaspPlantId, setGaspPlantId] = useState("");
  const [gaspMotifId, setGaspMotifId] = useState("");
  const [gaspQuantite, setGaspQuantite] = useState("");
  const [gaspDate, setGaspDate] = useState(todayIsoClient);
  const [gaspSubmitting, setGaspSubmitting] = useState(false);

  // CRUD Motifs de gaspillage (F-RE-03)
  const [newMotifNom, setNewMotifNom] = useState("");
  const [creatingMotif, setCreatingMotif] = useState(false);
  const [editingMotifId, setEditingMotifId] = useState<number | null>(null);
  const [editingMotifNom, setEditingMotifNom] = useState("");
  const [busyMotifKey, setBusyMotifKey] = useState<string | null>(null);

  const chargerReferentiels = useCallback(async () => {
    const [plantsRes, groupesRes, varietesRes, campagnesRes, motifsRes] =
      await Promise.all([
        apiFetch<{ plants: PlantEnrichi[] }>(
          "/api/plants?actifsUniquement=true",
        ),
        apiFetch<{ groupes: GroupeEnrichi[] }>(
          "/api/groupes?actifsUniquement=true",
        ),
        apiFetch<{ items: VarieteEnrichie[] }>("/api/varietes"),
        apiFetch<{ items: CampagneAvecCompteur[] }>("/api/campagnes"),
        apiFetch<{ motifs: MotifGaspillageRecord[] }>("/api/motifs-gaspillage"),
      ]);

    setPlantsActifs(plantsRes.plants ?? []);
    setGroupesActifs(groupesRes.groupes ?? []);
    setVarietes(varietesRes.items ?? []);
    setCampagnes(campagnesRes.items ?? []);
    setMotifs(motifsRes.motifs ?? []);
  }, []);

  const chargerHistoriques = useCallback(async () => {
    const recParams = new URLSearchParams();
    const gaspParams = new URLSearchParams();

    if (filtreCampagneId) {
      recParams.set("campagneId", filtreCampagneId);
      gaspParams.set("campagneId", filtreCampagneId);
    }
    if (filtreVarieteId) {
      recParams.set("varieteId", filtreVarieteId);
      gaspParams.set("varieteId", filtreVarieteId);
    }
    if (filtreDateDebut) {
      recParams.set("dateDebut", filtreDateDebut);
      gaspParams.set("dateDebut", filtreDateDebut);
    }
    if (filtreDateFin) {
      recParams.set("dateFin", filtreDateFin);
      gaspParams.set("dateFin", filtreDateFin);
    }
    if (filtreTypeRecolte) {
      recParams.set("type", filtreTypeRecolte);
    }
    if (filtreMotifId) {
      gaspParams.set("motifId", filtreMotifId);
    }

    const [recRes, gaspRes] = await Promise.all([
      apiFetch<{ recoltes: RecolteEnrichie[] }>(
        `/api/recoltes${recParams.toString() ? `?${recParams.toString()}` : ""}`,
      ),
      apiFetch<{ gaspillages: GaspillageEnrichi[] }>(
        `/api/gaspillages${gaspParams.toString() ? `?${gaspParams.toString()}` : ""}`,
      ),
    ]);

    setRecoltes(recRes.recoltes ?? []);
    setGaspillages(gaspRes.gaspillages ?? []);
  }, [
    filtreCampagneId,
    filtreVarieteId,
    filtreTypeRecolte,
    filtreMotifId,
    filtreDateDebut,
    filtreDateFin,
  ]);

  const chargerTout = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      await Promise.all([chargerReferentiels(), chargerHistoriques()]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Impossible de charger les récoltes et gaspillages.",
      );
    } finally {
      setLoading(false);
    }
  }, [chargerReferentiels, chargerHistoriques]);

  useEffect(() => {
    void chargerTout();
  }, [chargerTout]);

  // Tri des plants/groupes pour mettre les "récoltable" en tête
  const plantsOrdonnes = useMemo(() => {
    const priority = (etat: string) => {
      if (etat === "récoltable") return 0;
      if (etat === "en croissance") return 1;
      return 2;
    };
    return [...plantsActifs].sort(
      (a, b) =>
        priority(a.etat) - priority(b.etat) ||
        a.varieteNom.localeCompare(b.varieteNom, "fr"),
    );
  }, [plantsActifs]);

  const groupesOrdonnes = useMemo(() => {
    const priority = (etat: string) => {
      if (etat === "récoltable") return 0;
      if (etat === "en croissance") return 1;
      return 2;
    };
    return [...groupesActifs].sort(
      (a, b) =>
        priority(a.etat) - priority(b.etat) ||
        a.varieteNom.localeCompare(b.varieteNom, "fr"),
    );
  }, [groupesActifs]);

  // Pré-sélection initiale depuis query params ou premiers éléments disponibles
  useEffect(() => {
    if (initializedParams || loading) return;

    if (groupeIdParam && /^\d+$/.test(groupeIdParam)) {
      setCibleType("groupe");
      setSelectedGroupeId(groupeIdParam);
    } else if (plantIdParam && /^\d+$/.test(plantIdParam)) {
      setCibleType("plant");
      setSelectedPlantId(plantIdParam);
    } else {
      if (plantsOrdonnes.length > 0) {
        setSelectedPlantId(String(plantsOrdonnes[0]!.id));
      }
      if (groupesOrdonnes.length > 0) {
        setSelectedGroupeId(String(groupesOrdonnes[0]!.id));
      }
    }

    if (varietes.length > 0) {
      setGaspVarieteId(String(varietes[0]!.id));
    }
    if (motifs.length > 0) {
      setGaspMotifId(String(motifs[0]!.id));
    }

    setInitializedParams(true);
  }, [
    initializedParams,
    loading,
    plantIdParam,
    groupeIdParam,
    plantsOrdonnes,
    groupesOrdonnes,
    varietes,
    motifs,
  ]);

  // Garder la sélection valide si un plant/groupe vient d'être arraché
  useEffect(() => {
    if (
      cibleType === "plant" &&
      selectedPlantId &&
      plantsOrdonnes.length > 0 &&
      !plantsOrdonnes.some((p) => String(p.id) === selectedPlantId)
    ) {
      setSelectedPlantId(String(plantsOrdonnes[0]!.id));
    }
  }, [cibleType, selectedPlantId, plantsOrdonnes]);

  useEffect(() => {
    if (
      cibleType === "groupe" &&
      selectedGroupeId &&
      groupesOrdonnes.length > 0 &&
      !groupesOrdonnes.some((g) => String(g.id) === selectedGroupeId)
    ) {
      setSelectedGroupeId(String(groupesOrdonnes[0]!.id));
    }
  }, [cibleType, selectedGroupeId, groupesOrdonnes]);

  const selectedPlant = useMemo(
    () =>
      plantsOrdonnes.find((p) => String(p.id) === selectedPlantId) ??
      plantsOrdonnes[0] ??
      null,
    [plantsOrdonnes, selectedPlantId],
  );

  const selectedGroupe = useMemo(
    () =>
      groupesOrdonnes.find((g) => String(g.id) === selectedGroupeId) ??
      groupesOrdonnes[0] ??
      null,
    [groupesOrdonnes, selectedGroupeId],
  );

  const uniteRecolteActive: UniteRecolte | null =
    cibleType === "plant"
      ? (selectedPlant?.uniteRecolte ?? null)
      : (selectedGroupe?.uniteRecolte ?? null);

  const selectedGaspVariete = useMemo(
    () => varietes.find((v) => String(v.id) === gaspVarieteId) ?? null,
    [varietes, gaspVarieteId],
  );

  const plantsPourGaspillage = useMemo(() => {
    if (!gaspVarieteId) return [];
    return plantsActifs.filter((p) => String(p.varieteId) === gaspVarieteId);
  }, [plantsActifs, gaspVarieteId]);

  useEffect(() => {
    if (
      gaspPlantId &&
      !plantsPourGaspillage.some((p) => String(p.id) === gaspPlantId)
    ) {
      setGaspPlantId("");
    }
  }, [plantsPourGaspillage, gaspPlantId]);

  // F-RE-01 : Soumettre une récolte
  const handleSubmitRecolte = async (event: React.FormEvent) => {
    event.preventDefault();
    const targetId =
      cibleType === "plant" ? selectedPlant?.id : selectedGroupe?.id;
    if (!targetId) {
      toast.warning(
        `Aucun ${cibleType === "plant" ? "plant" : "groupe"} actif sélectionné.`,
      );
      return;
    }

    const qte = Number(recQuantite.replace(",", "."));
    if (!Number.isFinite(qte) || qte <= 0) {
      toast.warning("Indique une quantité récoltée strictement positive.");
      return;
    }

    setRecSubmitting(true);
    try {
      await apiFetch("/api/recoltes", {
        method: "POST",
        body: JSON.stringify({
          ...(cibleType === "plant"
            ? { plantId: targetId }
            : { groupeId: targetId }),
          date: recDate,
          quantite: qte,
          type: recType,
          arracherApres: recArracherApres,
        }),
      });
      toast.success(
        `Récolte enregistrée (${qte} ${uniteRecolteActive ?? ""})${
          recArracherApres ? " et arrachage effectué." : "."
        }`,
      );
      setRecQuantite("");
      setRecArracherApres(false);
      await chargerTout();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Impossible d'enregistrer cette récolte.",
      );
    } finally {
      setRecSubmitting(false);
    }
  };

  // F-RE-02 : Soumettre un gaspillage
  const handleSubmitGaspillage = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!gaspVarieteId || !gaspMotifId) {
      toast.warning("Sélectionne une variété et un motif de gaspillage.");
      return;
    }
    const qte = Number(gaspQuantite.replace(",", "."));
    if (!Number.isFinite(qte) || qte <= 0) {
      toast.warning("Indique une quantité gaspillée strictement positive.");
      return;
    }

    setGaspSubmitting(true);
    try {
      await apiFetch("/api/gaspillages", {
        method: "POST",
        body: JSON.stringify({
          date: gaspDate,
          varieteId: Number(gaspVarieteId),
          motifId: Number(gaspMotifId),
          quantite: qte,
          plantId: gaspPlantId ? Number(gaspPlantId) : null,
        }),
      });
      toast.success(
        `Gaspillage enregistré (${qte} ${selectedGaspVariete?.uniteRecolte ?? ""}).`,
      );
      setGaspQuantite("");
      await chargerHistoriques();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Impossible d'enregistrer ce gaspillage.",
      );
    } finally {
      setGaspSubmitting(false);
    }
  };

  // F-RE-03 : CRUD Motifs de gaspillage
  const handleCreateMotif = async (event: React.FormEvent) => {
    event.preventDefault();
    const nom = newMotifNom.trim();
    if (!nom) {
      toast.warning("Saisis le nom du motif de gaspillage.");
      return;
    }
    setCreatingMotif(true);
    try {
      await apiFetch("/api/motifs-gaspillage", {
        method: "POST",
        body: JSON.stringify({ nom }),
      });
      setNewMotifNom("");
      toast.success(`Motif « ${nom} » ajouté.`);
      await chargerReferentiels();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Impossible de créer ce motif.",
      );
    } finally {
      setCreatingMotif(false);
    }
  };

  const handleSaveMotif = async (id: number) => {
    const nom = editingMotifNom.trim();
    if (!nom) {
      toast.warning("Le nom du motif ne peut pas être vide.");
      return;
    }
    setBusyMotifKey(`edit-${id}`);
    try {
      await apiFetch(`/api/motifs-gaspillage/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ nom }),
      });
      setEditingMotifId(null);
      toast.success(`Motif renommé en « ${nom} ».`);
      await Promise.all([chargerReferentiels(), chargerHistoriques()]);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Impossible de modifier ce motif.",
      );
    } finally {
      setBusyMotifKey(null);
    }
  };

  const handleDeleteMotif = async (motif: MotifGaspillageRecord) => {
    setBusyMotifKey(`del-${motif.id}`);
    try {
      await apiFetch(`/api/motifs-gaspillage/${motif.id}`, {
        method: "DELETE",
      });
      toast.success(`Motif « ${motif.nom} » supprimé.`);
      await chargerReferentiels();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Impossible de supprimer ce motif.",
      );
    } finally {
      setBusyMotifKey(null);
    }
  };

  const hasActiveFilters =
    filtreCampagneId !== "" ||
    filtreVarieteId !== "" ||
    filtreTypeRecolte !== "" ||
    filtreMotifId !== "" ||
    filtreDateDebut !== "" ||
    filtreDateFin !== "";

  return (
    <div className="space-y-5">
      {/* En-tête */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--color-ink)] sm:text-3xl">
            Récoltes &amp; Gaspillage
          </h1>
          <p className="mt-0.5 text-sm text-[var(--color-ink-muted)]">
            Saisie rapide des prélèvements (successifs ou uniques), suivi des
            pertes et gestion des motifs.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={() => void chargerTout()}
          loading={loading}
          icon={<RefreshCw className="h-4 w-4" />}
        >
          Actualiser
        </Button>
      </div>

      {error && (
        <ToastBanner
          type="error"
          message={error}
          onClose={() => setError(null)}
        />
      )}

      {/* Bandeau synthèse KPI */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card padding="sm" className="border-l-4 border-l-[var(--color-foret)]">
          <p className="text-xs font-semibold text-[var(--color-ink-muted)] uppercase">
            Récoltes (période filtrée)
          </p>
          <p className="mt-1 text-2xl font-bold text-[var(--color-ink)]">
            {recoltes.length}
          </p>
          <p className="mt-0.5 text-xs text-[var(--color-ink-muted)]">
            Cumul : {cumulerParUnite(recoltes)}
          </p>
        </Card>

        <Card padding="sm" className="border-l-4 border-l-[var(--color-ambre)]">
          <p className="text-xs font-semibold text-[var(--color-ink-muted)] uppercase">
            Plants / groupes récoltables
          </p>
          <p className="mt-1 text-2xl font-bold text-[var(--color-ink)]">
            {plantsActifs.filter((p) => p.etat === "récoltable").length +
              groupesActifs.filter((g) => g.etat === "récoltable").length}
          </p>
          <p className="mt-0.5 text-xs text-[var(--color-ink-muted)]">
            {plantsActifs.length} plants · {groupesActifs.length} groupes actifs
          </p>
        </Card>

        <Card padding="sm" className="border-l-4 border-l-red-500">
          <p className="text-xs font-semibold text-[var(--color-ink-muted)] uppercase">
            Gaspillages (période filtrée)
          </p>
          <p className="mt-1 text-2xl font-bold text-[var(--color-ink)]">
            {gaspillages.length}
          </p>
          <p className="mt-0.5 text-xs text-[var(--color-ink-muted)]">
            Cumul : {cumulerParUnite(gaspillages)}
          </p>
        </Card>

        <Card padding="sm" className="border-l-4 border-l-[var(--color-bois)]">
          <p className="text-xs font-semibold text-[var(--color-ink-muted)] uppercase">
            Motifs de gaspillage
          </p>
          <p className="mt-1 text-2xl font-bold text-[var(--color-ink)]">
            {motifs.length}
          </p>
          <p className="mt-0.5 text-xs text-[var(--color-ink-muted)]">
            Liste contrôlée éditable
          </p>
        </Card>
      </div>

      {/* Onglets */}
      <div
        role="tablist"
        aria-label="Sections récoltes et gaspillages"
        className="inline-flex flex-wrap rounded-xl border border-[var(--color-border)] bg-white p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={onglet === "recoltes"}
          onClick={() => setOnglet("recoltes")}
          className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors ${
            onglet === "recoltes"
              ? "bg-[var(--color-foret)] text-white shadow-xs"
              : "text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
          }`}
        >
          <ShoppingBasket className="h-4 w-4" aria-hidden="true" />
          <span>Récoltes ({recoltes.length})</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={onglet === "gaspillages"}
          onClick={() => setOnglet("gaspillages")}
          className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors ${
            onglet === "gaspillages"
              ? "bg-[var(--color-foret)] text-white shadow-xs"
              : "text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
          }`}
        >
          <AlertTriangle className="h-4 w-4" aria-hidden="true" />
          <span>Gaspillages ({gaspillages.length})</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={onglet === "motifs"}
          onClick={() => setOnglet("motifs")}
          className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors ${
            onglet === "motifs"
              ? "bg-[var(--color-foret)] text-white shadow-xs"
              : "text-[var(--color-ink-muted)] hover:text-[var(--color-ink)]"
          }`}
        >
          <Tag className="h-4 w-4" aria-hidden="true" />
          <span>Motifs de gaspillage ({motifs.length})</span>
        </button>
      </div>

      {/* Filtres communs d'historique (F-RE-04) sur Récoltes et Gaspillages */}
      {onglet !== "motifs" && (
        <Card padding="sm">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-ink-muted)] uppercase">
              <Filter className="h-3.5 w-3.5" aria-hidden="true" />
              Filtrer l&apos;historique
            </span>
            {hasActiveFilters && (
              <Button
                variant="ghost"
                size="xs"
                onClick={() => {
                  setFiltreCampagneId("");
                  setFiltreVarieteId("");
                  setFiltreTypeRecolte("");
                  setFiltreMotifId("");
                  setFiltreDateDebut("");
                  setFiltreDateFin("");
                }}
              >
                Réinitialiser les filtres
              </Button>
            )}
          </div>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
            <select
              value={filtreCampagneId}
              onChange={(e) => setFiltreCampagneId(e.target.value)}
              aria-label="Filtrer par campagne"
              className="rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm"
            >
              <option value="">Toutes les campagnes</option>
              {campagnes.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nom} ({formatDateFr(c.dateDebut)} –{" "}
                  {formatDateFr(c.dateFin)})
                </option>
              ))}
            </select>

            <select
              value={filtreVarieteId}
              onChange={(e) => setFiltreVarieteId(e.target.value)}
              aria-label="Filtrer par variété"
              className="rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm"
            >
              <option value="">Toutes les variétés</option>
              {varietes.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.cultureNom} — {v.nom}
                </option>
              ))}
            </select>

            {onglet === "recoltes" ? (
              <select
                value={filtreTypeRecolte}
                onChange={(e) => setFiltreTypeRecolte(e.target.value)}
                aria-label="Filtrer par type de récolte"
                className="rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm capitalize"
              >
                <option value="">Tous les types</option>
                {TYPES_RECOLTE.map((t) => (
                  <option key={t} value={t}>
                    Récolte {t}
                  </option>
                ))}
              </select>
            ) : (
              <select
                value={filtreMotifId}
                onChange={(e) => setFiltreMotifId(e.target.value)}
                aria-label="Filtrer par motif de gaspillage"
                className="rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm"
              >
                <option value="">Tous les motifs</option>
                {motifs.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nom}
                  </option>
                ))}
              </select>
            )}

            <input
              type="date"
              value={filtreDateDebut}
              onChange={(e) => setFiltreDateDebut(e.target.value)}
              aria-label="Date de début"
              className="rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm"
            />
            <input
              type="date"
              value={filtreDateFin}
              onChange={(e) => setFiltreDateFin(e.target.value)}
              aria-label="Date de fin"
              className="rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm"
            />
          </div>
        </Card>
      )}

      {/* ONGLET 1 : RÉCOLTES */}
      {onglet === "recoltes" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Saisie rapide Récolte (F-RE-01) */}
          <Card className="lg:col-span-5">
            <CardHeader>
              <div>
                <CardTitle>Saisie rapide d&apos;une récolte</CardTitle>
                <CardDescription>
                  L&apos;unité de récolte (g / kg / pièce) s&apos;adapte
                  automatiquement à la culture choisie.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmitRecolte} className="space-y-4">
                {/* Bascule cible Plant / Groupe */}
                <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-1">
                  <button
                    type="button"
                    onClick={() => setCibleType("plant")}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      cibleType === "plant"
                        ? "bg-[var(--color-foret)] text-white"
                        : "text-[var(--color-ink-muted)]"
                    }`}
                  >
                    Plant individuel ({plantsOrdonnes.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setCibleType("groupe")}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      cibleType === "groupe"
                        ? "bg-[var(--color-foret)] text-white"
                        : "text-[var(--color-ink-muted)]"
                    }`}
                  >
                    Groupe semis direct ({groupesOrdonnes.length})
                  </button>
                </div>

                {cibleType === "plant" ? (
                  <div>
                    <label
                      htmlFor="rec-plant"
                      className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
                    >
                      Plant à récolter *
                    </label>
                    {plantsOrdonnes.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-[var(--color-border)] p-3 text-xs text-[var(--color-ink-muted)]">
                        Aucun plant actif disponible.
                      </p>
                    ) : (
                      <select
                        id="rec-plant"
                        required
                        value={selectedPlant?.id ?? ""}
                        onChange={(e) => setSelectedPlantId(e.target.value)}
                        className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2.5 text-sm"
                      >
                        {plantsOrdonnes.map((p) => (
                          <option key={p.id} value={p.id}>
                            [{p.etat}] {p.varieteNom} ({p.cultureNom}) —{" "}
                            {p.emplacement.libelle} (#{p.id})
                          </option>
                        ))}
                      </select>
                    )}
                    {selectedPlant && (
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                        <BadgeEtat etat={selectedPlant.etat} size="xs" />
                        <span className="text-[var(--color-ink-muted)]">
                          {selectedPlant.emplacement.libelle} · Unité :{" "}
                          <strong className="text-[var(--color-ink)]">
                            {selectedPlant.uniteRecolte}
                          </strong>
                        </span>
                      </div>
                    )}
                  </div>
                ) : (
                  <div>
                    <label
                      htmlFor="rec-groupe"
                      className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
                    >
                      Groupe de plants à récolter *
                    </label>
                    {groupesOrdonnes.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-[var(--color-border)] p-3 text-xs text-[var(--color-ink-muted)]">
                        Aucun groupe de semis direct actif disponible.
                      </p>
                    ) : (
                      <select
                        id="rec-groupe"
                        required
                        value={selectedGroupe?.id ?? ""}
                        onChange={(e) => setSelectedGroupeId(e.target.value)}
                        className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2.5 text-sm"
                      >
                        {groupesOrdonnes.map((g) => (
                          <option key={g.id} value={g.id}>
                            [{g.etat}] {g.varieteNom} ({g.cultureNom}) —{" "}
                            {g.emplacement.libelle} (Groupe #{g.id})
                          </option>
                        ))}
                      </select>
                    )}
                    {selectedGroupe && (
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                        <BadgeEtat etat={selectedGroupe.etat} size="xs" />
                        <span className="text-[var(--color-ink-muted)]">
                          {selectedGroupe.emplacement.libelle} · Unité :{" "}
                          <strong className="text-[var(--color-ink)]">
                            {selectedGroupe.uniteRecolte}
                          </strong>
                        </span>
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="rec-quantite"
                      className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
                    >
                      Quantité *
                    </label>
                    <div className="flex items-center overflow-hidden rounded-xl border border-[var(--color-border)] bg-white focus-within:border-[var(--color-foret)]">
                      <input
                        id="rec-quantite"
                        type="number"
                        step="any"
                        min="0.01"
                        required
                        value={recQuantite}
                        onChange={(e) => setRecQuantite(e.target.value)}
                        placeholder="Ex. : 250"
                        className="min-w-0 flex-1 px-3 py-2 text-sm focus:outline-none"
                      />
                      <span className="border-l border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-xs font-bold text-[var(--color-foret)]">
                        {uniteRecolteActive ?? "—"}
                      </span>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="rec-date"
                      className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
                    >
                      Date *
                    </label>
                    <input
                      id="rec-date"
                      type="date"
                      required
                      value={recDate}
                      onChange={(e) => setRecDate(e.target.value)}
                      className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <span className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase">
                    Type de récolte
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {TYPES_RECOLTE.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setRecType(t)}
                        className={`rounded-xl border px-3 py-2 text-xs font-semibold capitalize transition-colors ${
                          recType === t
                            ? "border-[var(--color-ambre)] bg-[var(--color-ambre-light)] text-[#7C450B]"
                            : "border-[var(--color-border)] bg-white text-[var(--color-ink)]"
                        }`}
                      >
                        {t === "successive"
                          ? "Successive (plusieurs coupes)"
                          : "Unique (récolte complète)"}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="flex items-center gap-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3 text-xs font-medium text-[var(--color-ink)]">
                  <input
                    type="checkbox"
                    checked={recArracherApres}
                    onChange={(e) => setRecArracherApres(e.target.checked)}
                    className="h-4 w-4 accent-[var(--color-foret)]"
                  />
                  <span>
                    Arracher le{" "}
                    {cibleType === "plant" ? "plant" : "groupe"} après cette
                    récolte finale
                  </span>
                </label>

                <Button
                  type="submit"
                  variant="amber"
                  size="lg"
                  loading={recSubmitting}
                  disabled={
                    (cibleType === "plant" && !selectedPlant) ||
                    (cibleType === "groupe" && !selectedGroupe)
                  }
                  icon={<ShoppingBasket className="h-4 w-4" />}
                  className="w-full"
                >
                  Enregistrer la récolte
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Historique des récoltes (F-RE-04) */}
          <Card className="lg:col-span-7">
            <CardHeader>
              <div>
                <CardTitle>Historique des récoltes</CardTitle>
                <CardDescription>
                  {recoltes.length} récolte(s) · Cumul :{" "}
                  {cumulerParUnite(recoltes)}
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              {loading && recoltes.length === 0 ? (
                <div className="space-y-2.5">
                  {[1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className="h-14 animate-pulse rounded-xl bg-[var(--color-surface)]"
                    />
                  ))}
                </div>
              ) : recoltes.length === 0 ? (
                <EmptyState
                  title="Aucune récolte enregistrée"
                  description="Utilise le formulaire de saisie rapide pour enregistrer ta première récolte."
                  icon={<ShoppingBasket className="h-5 w-5" />}
                />
              ) : (
                <div className="space-y-2">
                  {recoltes.map((r) => (
                    <div
                      key={r.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]/60 px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-[var(--color-ink)]">
                            {r.varieteNom}
                          </span>
                          <span className="text-xs text-[var(--color-ink-muted)]">
                            {r.cultureNom}
                          </span>
                          <span className="rounded-full bg-[var(--color-ambre-light)] px-2 py-0.5 text-[11px] font-semibold text-[#8A4F10] capitalize">
                            {r.type}
                          </span>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[var(--color-ink-muted)]">
                          <span>{formatDateFr(r.date)}</span>
                          <span>·</span>
                          {r.cibleType === "plant" && r.plantId ? (
                            <Link
                              href={`/plants/detail?id=${r.plantId}`}
                              className="font-semibold text-[var(--color-foret)] hover:underline"
                            >
                              Plant #{r.plantId}
                            </Link>
                          ) : (
                            <span>Groupe #{r.groupeId}</span>
                          )}
                        </div>
                      </div>

                      <div className="rounded-xl bg-white px-3 py-1.5 text-sm font-bold text-[var(--color-foret)] ring-1 ring-[var(--color-border)]">
                        {r.quantite} {r.uniteRecolte}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* ONGLET 2 : GASPILLAGES */}
      {onglet === "gaspillages" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Formulaire Gaspillage (F-RE-02) */}
          <Card className="lg:col-span-5">
            <CardHeader>
              <div>
                <CardTitle>Enregistrer un gaspillage</CardTitle>
                <CardDescription>
                  Suivi des récoltes perdues ou jetées par variété et motif.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmitGaspillage} className="space-y-4">
                <div>
                  <label
                    htmlFor="gasp-variete"
                    className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
                  >
                    Variété *
                  </label>
                  <select
                    id="gasp-variete"
                    required
                    value={gaspVarieteId}
                    onChange={(e) => setGaspVarieteId(e.target.value)}
                    className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2.5 text-sm"
                  >
                    <option value="">Choisir une variété…</option>
                    {varietes.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.cultureNom} — {v.nom} ({v.uniteRecolte})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="gasp-motif"
                    className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
                  >
                    Motif de gaspillage *
                  </label>
                  {motifs.length === 0 ? (
                    <div className="rounded-xl border border-[var(--color-ambre)]/40 bg-[var(--color-ambre-light)] p-3 text-xs text-[#7C450B]">
                      Aucun motif configuré.{" "}
                      <button
                        type="button"
                        onClick={() => setOnglet("motifs")}
                        className="font-bold underline"
                      >
                        Créer un motif →
                      </button>
                    </div>
                  ) : (
                    <select
                      id="gasp-motif"
                      required
                      value={gaspMotifId}
                      onChange={(e) => setGaspMotifId(e.target.value)}
                      className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2.5 text-sm"
                    >
                      <option value="">Choisir un motif…</option>
                      {motifs.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.nom}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="gasp-qte"
                      className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
                    >
                      Quantité perdue *
                    </label>
                    <div className="flex items-center overflow-hidden rounded-xl border border-[var(--color-border)] bg-white focus-within:border-[var(--color-foret)]">
                      <input
                        id="gasp-qte"
                        type="number"
                        step="any"
                        min="0.01"
                        required
                        value={gaspQuantite}
                        onChange={(e) => setGaspQuantite(e.target.value)}
                        placeholder="Ex. : 100"
                        className="min-w-0 flex-1 px-3 py-2 text-sm focus:outline-none"
                      />
                      <span className="border-l border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-xs font-bold text-[var(--color-ink)]">
                        {selectedGaspVariete?.uniteRecolte ?? "—"}
                      </span>
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="gasp-date"
                      className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
                    >
                      Date *
                    </label>
                    <input
                      id="gasp-date"
                      type="date"
                      required
                      value={gaspDate}
                      onChange={(e) => setGaspDate(e.target.value)}
                      className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="gasp-plant"
                    className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
                  >
                    Plant concerné (optionnel)
                  </label>
                  <select
                    id="gasp-plant"
                    value={gaspPlantId}
                    onChange={(e) => setGaspPlantId(e.target.value)}
                    className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2.5 text-sm"
                  >
                    <option value="">Non rattaché à un plant précis</option>
                    {plantsPourGaspillage.map((p) => (
                      <option key={p.id} value={p.id}>
                        Plant #{p.id} — {p.emplacement.libelle} ({p.etat})
                      </option>
                    ))}
                  </select>
                </div>

                <Button
                  type="submit"
                  variant="danger"
                  size="lg"
                  loading={gaspSubmitting}
                  disabled={!gaspVarieteId || !gaspMotifId}
                  icon={<AlertTriangle className="h-4 w-4" />}
                  className="w-full"
                >
                  Enregistrer le gaspillage
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Historique des gaspillages (F-RE-04) */}
          <Card className="lg:col-span-7">
            <CardHeader>
              <div>
                <CardTitle>Historique des gaspillages</CardTitle>
                <CardDescription>
                  {gaspillages.length} perte(s) enregistrée(s) · Cumul :{" "}
                  {cumulerParUnite(gaspillages)}
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              {gaspillages.length === 0 ? (
                <EmptyState
                  title="Aucun gaspillage sur cette période"
                  description="Aucun gaspillage enregistré correspondant aux filtres courants."
                  icon={<AlertTriangle className="h-5 w-5" />}
                />
              ) : (
                <div className="space-y-2">
                  {gaspillages.map((g) => (
                    <div
                      key={g.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]/60 px-3.5 py-2.5"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-[var(--color-ink)]">
                            {g.varieteNom}
                          </span>
                          <span className="text-xs text-[var(--color-ink-muted)]">
                            {g.cultureNom}
                          </span>
                          <span className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-800">
                            {g.motifNom}
                          </span>
                        </div>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[var(--color-ink-muted)]">
                          <span>{formatDateFr(g.date)}</span>
                          {g.plantId && (
                            <>
                              <span>·</span>
                              <Link
                                href={`/plants/detail?id=${g.plantId}`}
                                className="font-semibold text-[var(--color-foret)] hover:underline"
                              >
                                Plant #{g.plantId}
                              </Link>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="rounded-xl bg-red-50 px-3 py-1.5 text-sm font-bold text-red-700 ring-1 ring-red-200">
                        {g.quantite} {g.uniteRecolte}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* ONGLET 3 : MOTIFS DE GASPILLAGE (F-RE-03) */}
      {onglet === "motifs" && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <Card className="lg:col-span-5">
            <CardHeader>
              <div>
                <CardTitle>Ajouter un motif de gaspillage</CardTitle>
                <CardDescription>
                  Liste contrôlée éditable utilisée lors de la saisie des
                  gaspillages (ex. : surproduction, oubli, abîmé, montée en
                  graines).
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateMotif} className="space-y-3">
                <div>
                  <label
                    htmlFor="new-motif-nom"
                    className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
                  >
                    Nom du motif *
                  </label>
                  <input
                    id="new-motif-nom"
                    type="text"
                    required
                    value={newMotifNom}
                    onChange={(e) => setNewMotifNom(e.target.value)}
                    placeholder="Ex. : Surproduction, Limaces, Gel…"
                    className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2.5 text-sm focus:border-[var(--color-foret)] focus:outline-none"
                  />
                </div>
                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  loading={creatingMotif}
                  icon={<Plus className="h-4 w-4" />}
                  className="w-full"
                >
                  Ajouter ce motif
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-7">
            <CardHeader>
              <div>
                <CardTitle>Motifs configurés ({motifs.length})</CardTitle>
                <CardDescription>
                  Un motif déjà utilisé par un gaspillage ne peut pas être
                  supprimé afin de préserver la traçabilité.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              {motifs.length === 0 ? (
                <EmptyState
                  title="Aucun motif de gaspillage"
                  description="Crée tes premiers motifs ci-contre."
                  icon={<Tag className="h-5 w-5" />}
                />
              ) : (
                <ul className="space-y-2">
                  {motifs.map((m) => {
                    const isEditing = editingMotifId === m.id;
                    return (
                      <li
                        key={m.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]/60 px-3.5 py-2.5"
                      >
                        {isEditing ? (
                          <div className="flex flex-1 items-center gap-2">
                            <input
                              type="text"
                              value={editingMotifNom}
                              onChange={(e) =>
                                setEditingMotifNom(e.target.value)
                              }
                              aria-label="Modifier le nom du motif"
                              className="min-w-0 flex-1 rounded-lg border border-[var(--color-foret)] bg-white px-2.5 py-1.5 text-sm"
                            />
                            <Button
                              variant="primary"
                              size="xs"
                              loading={busyMotifKey === `edit-${m.id}`}
                              onClick={() => void handleSaveMotif(m.id)}
                              icon={<Check className="h-3.5 w-3.5" />}
                            >
                              Enregistrer
                            </Button>
                            <Button
                              variant="ghost"
                              size="xs"
                              onClick={() => setEditingMotifId(null)}
                              icon={<X className="h-3.5 w-3.5" />}
                            >
                              Annuler
                            </Button>
                          </div>
                        ) : (
                          <>
                            <span className="text-sm font-semibold text-[var(--color-ink)]">
                              {m.nom}
                            </span>
                            <div className="flex items-center gap-1">
                              <Button
                                variant="secondary"
                                size="xs"
                                onClick={() => {
                                  setEditingMotifId(m.id);
                                  setEditingMotifNom(m.nom);
                                }}
                                icon={<Edit3 className="h-3.5 w-3.5" />}
                              >
                                Renommer
                              </Button>
                              <Button
                                variant="ghost"
                                size="xs"
                                loading={busyMotifKey === `del-${m.id}`}
                                onClick={() => void handleDeleteMotif(m)}
                                icon={
                                  <Trash2 className="h-3.5 w-3.5 text-red-600" />
                                }
                                className="text-red-700 hover:bg-red-50 hover:text-red-800"
                              >
                                Supprimer
                              </Button>
                            </div>
                          </>
                        )}
                      </li>
                    );
                  })}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}

export default function RecoltesPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-12 w-64 animate-pulse rounded-xl bg-white" />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="h-24 animate-pulse rounded-2xl border border-[var(--color-border)] bg-white"
              />
            ))}
          </div>
        </div>
      }
    >
      <RecoltesPageContent />
    </Suspense>
  );
}
