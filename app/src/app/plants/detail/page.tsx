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
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  ExternalLink,
  Flower2,
  GitBranch,
  History,
  MapPin,
  RefreshCw,
  Scissors,
  ShoppingBasket,
  Sparkles,
  Sprout,
  Trash2,
} from "lucide-react";
import {
  TYPES_RECOLTE,
  TYPES_SEMENCE,
  UNITES_QUANTITE_GRAINES,
  type TypeRecolte,
  type TypeSemence,
  type UniteQuantiteGraines,
} from "@/db/schema/00-enums";
import type {
  AlveoleOccupationVue,
  EmplacementListeItem,
  PlateauOccupationVue,
} from "@/modules/emplacements/queries";
import type {
  PlantEnrichi,
  SuggestionEmplacementRepiquageResult,
} from "@/modules/plants/queries";
import type { RecolteEnrichie } from "@/modules/recoltes/queries";
import { STYLES_ETATS_PLANT } from "@/shared/domain/constants";
import {
  BadgeEtat,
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

function formaterEmplacementListe(emp: EmplacementListeItem): string {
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

function abbreviateVariete(name: string): string {
  const words = name.trim().split(/\s+/);
  if (words.length >= 2 && words[0] && words[1]) {
    return `${words[0].slice(0, 3)}. ${words[1].slice(0, 3)}.`;
  }
  return name.slice(0, 8);
}

function PlantDetailContent() {
  const searchParams = useSearchParams();
  const toast = useToast();

  const plantIdRaw = searchParams.get("id") ?? "";
  const actionParam = searchParams.get("action");

  const [plant, setPlant] = useState<PlantEnrichi | null>(null);
  const [recoltes, setRecoltes] = useState<RecolteEnrichie[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Modale Germination (F-PL-03)
  const [germModalOpen, setGermModalOpen] = useState(false);
  const [germDate, setGermDate] = useState(todayIsoClient);

  // Modale Scission (F-PL-04)
  const [scinderModalOpen, setScinderModalOpen] = useState(false);
  const [plateaux, setPlateaux] = useState<PlateauOccupationVue[]>([]);
  const [plateauxLoading, setPlateauxLoading] = useState(false);
  const [scinderPlateauId, setScinderPlateauId] = useState<number>(0);
  const [scinderAlveoleIds, setScinderAlveoleIds] = useState<number[]>([]);
  const [scinderDate, setScinderDate] = useState(todayIsoClient);
  const [scinderConsommerPlug, setScinderConsommerPlug] = useState(true);

  // Modale Déplacement entre plateaux (F-PL-11)
  const [deplacerModalOpen, setDeplacerModalOpen] = useState(false);
  const [deplacerPlateauId, setDeplacerPlateauId] = useState<number>(0);
  const [deplacerAlveoleId, setDeplacerAlveoleId] = useState<number | null>(
    null,
  );
  const [deplacerDate, setDeplacerDate] = useState(todayIsoClient);

  // Modale Repiquage (F-PL-05)
  const [repiquerModalOpen, setRepiquerModalOpen] = useState(false);
  const [repiquerLoading, setRepiquerLoading] = useState(false);
  const [suggestionRepiquage, setSuggestionRepiquage] =
    useState<SuggestionEmplacementRepiquageResult | null>(null);
  const [emplacements, setEmplacements] = useState<EmplacementListeItem[]>([]);
  const [repiquerTypeFilter, setRepiquerTypeFilter] = useState<
    "godet" | "seau" | "zone de bac"
  >("godet");
  const [repiquerDestId, setRepiquerDestId] = useState<number | null>(null);
  const [repiquerDate, setRepiquerDate] = useState(todayIsoClient);
  const [autoOpenedRepiquer, setAutoOpenedRepiquer] = useState(false);

  // Modale Production de graines (F-PL-07)
  const [prodGrainesModalOpen, setProdGrainesModalOpen] = useState(false);
  const [prodGrainesDate, setProdGrainesDate] = useState(todayIsoClient);
  const [prodGrainesDateFin, setProdGrainesDateFin] = useState("");

  // Modale Arrachage (F-PL-08)
  const [arracherModalOpen, setArracherModalOpen] = useState(false);
  const [arracherDate, setArracherDate] = useState(todayIsoClient);
  const [arracherMotif, setArracherMotif] = useState("");

  // Modale Récolte (F-RE-01)
  const [recolteModalOpen, setRecolteModalOpen] = useState(false);
  const [recolteDate, setRecolteDate] = useState(todayIsoClient);
  const [recolteQuantite, setRecolteQuantite] = useState("");
  const [recolteType, setRecolteType] = useState<TypeRecolte>("successive");
  const [recolteArracher, setRecolteArracher] = useState(false);

  // Modale Créer lot interne de graines (F-CS-08)
  const [lotInterneModalOpen, setLotInterneModalOpen] = useState(false);
  const [lotInterneQte, setLotInterneQte] = useState("");
  const [lotInterneUnite, setLotInterneUnite] =
    useState<UniteQuantiteGraines>("graines");
  const [lotInterneDate, setLotInterneDate] = useState(todayIsoClient);
  const [lotInterneTypeSemence, setLotInterneTypeSemence] =
    useState<TypeSemence>("fertile");

  const chargerPlant = useCallback(async () => {
    if (!plantIdRaw) {
      setLoading(false);
      setError("Identifiant de plant manquant.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const [plantData, recData] = await Promise.all([
        apiFetch<PlantEnrichi>(`/api/plants/${plantIdRaw}`),
        apiFetch<{ recoltes: RecolteEnrichie[] }>(
          `/api/recoltes?plantId=${plantIdRaw}`,
        ),
      ]);
      setPlant(plantData);
      setRecoltes(recData.recoltes ?? []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Impossible de charger la fiche du plant.",
      );
    } finally {
      setLoading(false);
    }
  }, [plantIdRaw]);

  useEffect(() => {
    void chargerPlant();
  }, [chargerPlant]);

  const ouvrirRepiquerModal = useCallback(
    async (targetPlant: PlantEnrichi) => {
      setRepiquerModalOpen(true);
      setRepiquerDate(todayIsoClient());
      setRepiquerDestId(null);
      setRepiquerLoading(true);
      try {
        const [suggData, empRes] = await Promise.all([
          apiFetch<SuggestionEmplacementRepiquageResult>(
            `/api/plants/${targetPlant.id}/repiquer?dateReference=${todayIsoClient()}`,
          ),
          apiFetch<{ emplacements: EmplacementListeItem[] }>("/api/emplacements"),
        ]);
        setSuggestionRepiquage(suggData);
        setEmplacements(empRes.emplacements ?? []);
        if (suggData.emplacementRecommande) {
          setRepiquerDestId(suggData.emplacementRecommande.emplacement.id);
          const recType = suggData.emplacementRecommande.emplacement.type;
          if (
            recType === "godet" ||
            recType === "seau" ||
            recType === "zone de bac"
          ) {
            setRepiquerTypeFilter(recType);
          }
        }
      } catch (err) {
        toast.error(
          err instanceof Error
            ? err.message
            : "Impossible de charger les emplacements disponibles.",
        );
      } finally {
        setRepiquerLoading(false);
      }
    },
    [toast],
  );

  // Auto-ouvrir la modale repiquage si ?action=repiquer est présent
  useEffect(() => {
    if (
      actionParam === "repiquer" &&
      plant &&
      plant.etat === "germé" &&
      !autoOpenedRepiquer
    ) {
      setAutoOpenedRepiquer(true);
      void ouvrirRepiquerModal(plant);
    }
  }, [actionParam, plant, autoOpenedRepiquer, ouvrirRepiquerModal]);

  const ouvrirScinderModal = async () => {
    if (!plant) return;
    setScinderModalOpen(true);
    setScinderAlveoleIds([]);
    setScinderDate(todayIsoClient());
    setScinderConsommerPlug(true);
    setPlateauxLoading(true);
    try {
      const res = await apiFetch<{ plateaux: PlateauOccupationVue[] }>(
        "/api/plateaux",
      );
      const list = res.plateaux ?? [];
      setPlateaux(list);
      const initialId =
        plant.emplacement.plateauId ?? list[0]?.id ?? 0;
      setScinderPlateauId(initialId);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Impossible de charger les plateaux de semis.",
      );
    } finally {
      setPlateauxLoading(false);
    }
  };

  const activeScinderPlateau = useMemo(
    () =>
      plateaux.find((p) => p.id === scinderPlateauId) ?? plateaux[0] ?? null,
    [plateaux, scinderPlateauId],
  );

  const alveolesScinder = useMemo<AlveoleOccupationVue[]>(() => {
    if (!activeScinderPlateau) return [];
    return [...activeScinderPlateau.alveoles].sort(
      (a, b) => a.position - b.position,
    );
  }, [activeScinderPlateau]);

  const ouvrirDeplacerModal = async () => {
    if (!plant) return;
    setDeplacerModalOpen(true);
    setDeplacerAlveoleId(null);
    setDeplacerDate(todayIsoClient());
    setPlateauxLoading(true);
    try {
      const res = await apiFetch<{ plateaux: PlateauOccupationVue[] }>(
        "/api/plateaux",
      );
      const list = res.plateaux ?? [];
      setPlateaux(list);
      const initialId =
        plant.emplacement.plateauId ?? list[0]?.id ?? 0;
      setDeplacerPlateauId(initialId);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Impossible de charger les plateaux de semis.",
      );
    } finally {
      setPlateauxLoading(false);
    }
  };

  const activeDeplacerPlateau = useMemo(
    () =>
      plateaux.find((p) => p.id === deplacerPlateauId) ??
      plateaux[0] ??
      null,
    [plateaux, deplacerPlateauId],
  );

  const alveolesDeplacer = useMemo<AlveoleOccupationVue[]>(() => {
    if (!activeDeplacerPlateau) return [];
    return [...activeDeplacerPlateau.alveoles].sort(
      (a, b) => a.position - b.position,
    );
  }, [activeDeplacerPlateau]);

  const emplacementsRepiquageDisponibles = useMemo(() => {
    if (!plant) return [];
    return emplacements
      .filter((e) => e.type === repiquerTypeFilter)
      .filter((e) => e.id !== plant.emplacementId)
      .filter((e) => (e.type === "godet" ? e.nbPlantsActifs === 0 : true))
      .sort((a, b) =>
        formaterEmplacementListe(a).localeCompare(
          formaterEmplacementListe(b),
          "fr",
          { numeric: true },
        ),
      );
  }, [emplacements, repiquerTypeFilter, plant]);

  // Actions API
  const handleValiderGermination = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!plant) return;
    setBusyAction("germination");
    try {
      const res = await apiFetch<{
        placementCree?: { exposition: string; lieu: string } | null;
      }>(`/api/plants/${plant.id}/germination`, {
        method: "POST",
        body: JSON.stringify({ date: germDate }),
      });
      const extra = res.placementCree
        ? ` Suggestion plateau : ${res.placementCree.lieu} · ${res.placementCree.exposition}.`
        : "";
      toast.success(`Germination enregistrée pour ${plant.varieteNom}.${extra}`);
      setGermModalOpen(false);
      await chargerPlant();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Impossible d'enregistrer la germination.",
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleValiderScission = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!plant) return;
    if (scinderAlveoleIds.length === 0) {
      toast.warning("Sélectionne au moins une alvéole libre de destination.");
      return;
    }
    setBusyAction("scinder");
    try {
      await apiFetch(`/api/plants/${plant.id}/scinder`, {
        method: "POST",
        body: JSON.stringify({
          alveoleDestinationIds: scinderAlveoleIds,
          date: scinderDate,
          consommerEasyplug: scinderConsommerPlug,
        }),
      });
      toast.success(
        `Scission réussie : ${scinderAlveoleIds.length} nouveau(x) plant(s) créé(s).`,
      );
      setScinderModalOpen(false);
      await chargerPlant();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Impossible de scinder ce plant.",
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleValiderDeplacementPlateau = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!plant || !deplacerAlveoleId) {
      toast.warning("Sélectionne une alvéole libre de destination.");
      return;
    }
    setBusyAction("deplacer-plateau");
    try {
      const res = await apiFetch<{ plateauOrigineLibere?: boolean }>(
        `/api/plants/${plant.id}/deplacer-plateau`,
        {
          method: "POST",
          body: JSON.stringify({
            alveoleDestinationId: deplacerAlveoleId,
            date: deplacerDate,
          }),
        },
      );
      toast.success(
        res.plateauOrigineLibere
          ? `Plant déplacé sur ${activeDeplacerPlateau?.numero ?? "le nouveau plateau"} ! Le plateau d'origine est désormais libre.`
          : `Plant déplacé sur ${activeDeplacerPlateau?.numero ?? "le nouveau plateau"} (état inchangé).`,
      );
      setDeplacerModalOpen(false);
      await chargerPlant();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Impossible de déplacer ce plant vers un autre plateau.",
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleValiderRepiquage = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!plant || !repiquerDestId) {
      toast.warning("Choisis un emplacement de destination.");
      return;
    }
    setBusyAction("repiquer");
    try {
      const res = await apiFetch<{ plateauLibere?: boolean }>(
        `/api/plants/${plant.id}/repiquer`,
        {
          method: "POST",
          body: JSON.stringify({
            emplacementDestinationId: repiquerDestId,
            date: repiquerDate,
          }),
        },
      );
      toast.success(
        res.plateauLibere
          ? `Plant repiqué ! Le plateau d'origine est désormais entièrement libre.`
          : `Plant repiqué avec succès.`,
      );
      setRepiquerModalOpen(false);
      await chargerPlant();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Impossible de repiquer ce plant.",
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handlePasserRecoltable = async () => {
    if (!plant) return;
    setBusyAction("recoltable");
    try {
      await apiFetch(`/api/plants/${plant.id}/etat`, {
        method: "POST",
        body: JSON.stringify({
          nouvelEtat: "récoltable",
          date: todayIsoClient(),
        }),
      });
      toast.success(`${plant.varieteNom} passé à l'état « récoltable ».`);
      await chargerPlant();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Impossible de changer l'état du plant.",
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleValiderProdGraines = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!plant) return;
    setBusyAction("prod-graines");
    try {
      await apiFetch(`/api/plants/${plant.id}/production-graines`, {
        method: "POST",
        body: JSON.stringify({
          date: prodGrainesDate,
          nouvelleDateFin: prodGrainesDateFin || null,
        }),
      });
      toast.success(
        `${plant.varieteNom} sélectionné pour la production de graines.`,
      );
      setProdGrainesModalOpen(false);
      await chargerPlant();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Impossible de passer en production de graines.",
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleValiderArrachage = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!plant) return;
    setBusyAction("arracher");
    try {
      await apiFetch(`/api/plants/${plant.id}/arracher`, {
        method: "POST",
        body: JSON.stringify({
          date: arracherDate,
          motif: arracherMotif.trim() || null,
        }),
      });
      toast.success(`${plant.varieteNom} arraché — emplacement libéré.`);
      setArracherModalOpen(false);
      await chargerPlant();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Impossible d'arracher ce plant.",
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleValiderRecolte = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!plant) return;
    const qte = Number(recolteQuantite.replace(",", "."));
    if (!Number.isFinite(qte) || qte <= 0) {
      toast.warning("Indique une quantité strictement positive.");
      return;
    }
    setBusyAction("recolter");
    try {
      await apiFetch("/api/recoltes", {
        method: "POST",
        body: JSON.stringify({
          plantId: plant.id,
          date: recolteDate,
          quantite: qte,
          type: recolteType,
          arracherApres: recolteArracher,
        }),
      });
      toast.success(
        `Récolte enregistrée : ${qte} ${plant.uniteRecolte}${
          recolteArracher ? " (plant arraché)." : "."
        }`,
      );
      setRecolteModalOpen(false);
      setRecolteQuantite("");
      setRecolteArracher(false);
      await chargerPlant();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Impossible d'enregistrer la récolte.",
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreerLotInterne = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!plant) return;
    const qte = Number(lotInterneQte.replace(",", "."));
    if (!Number.isFinite(qte) || qte <= 0) {
      toast.warning("Indique une quantité initiale strictement positive.");
      return;
    }
    setBusyAction("lot-interne");
    try {
      await apiFetch("/api/lots-graines/production-interne", {
        method: "POST",
        body: JSON.stringify({
          plantId: plant.id,
          quantiteInitiale: qte,
          unite: lotInterneUnite,
          dateRecolteGraines: lotInterneDate,
          typeSemence: lotInterneTypeSemence,
        }),
      });
      toast.success(
        `Lot interne de graines créé (${qte} ${lotInterneUnite}) pour ${plant.varieteNom}.`,
      );
      setLotInterneModalOpen(false);
      setLotInterneQte("");
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Impossible de créer le lot interne de graines.",
      );
    } finally {
      setBusyAction(null);
    }
  };

  const totalRecoltePlant = useMemo(
    () =>
      Math.round(
        recoltes.reduce((sum, r) => sum + r.quantite, 0) * 100,
      ) / 100,
    [recoltes],
  );

  if (loading && !plant) {
    return (
      <div className="space-y-4">
        <div className="h-10 w-48 animate-pulse rounded-xl bg-white" />
        <div className="h-56 animate-pulse rounded-2xl border border-[var(--color-border)] bg-white" />
        <div className="h-64 animate-pulse rounded-2xl border border-[var(--color-border)] bg-white" />
      </div>
    );
  }

  if (error || !plant) {
    return (
      <div className="space-y-4">
        <Link
          href="/plants"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--color-foret)] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Retour à la liste des plants
        </Link>
        <ToastBanner
          type="error"
          message={error ?? "Plant introuvable."}
        />
      </div>
    );
  }

  const peutScinder =
    (plant.etat === "semé" || plant.etat === "germé") &&
    plant.emplacement.type === "alvéole";

  return (
    <div className="space-y-5">
      {/* Navigation haute */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/plants"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-foret)] hover:underline sm:text-sm"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Retour aux plants
        </Link>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void chargerPlant()}
            loading={loading}
            icon={<RefreshCw className="h-4 w-4" />}
          >
            Actualiser
          </Button>
          <Link href="/serre">
            <Button variant="secondary" size="sm">
              Plan de la serre
            </Button>
          </Link>
        </div>
      </div>

      {/* Carte Résumé du plant */}
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-[var(--color-ink)] sm:text-3xl">
                {plant.varieteNom}
              </h1>
              <span className="rounded-lg bg-[var(--color-surface)] px-2 py-0.5 text-sm font-semibold text-[var(--color-ink-muted)] ring-1 ring-[var(--color-border)]">
                Plant #{plant.id}
              </span>
            </div>
            <p className="mt-0.5 text-sm text-[var(--color-ink-muted)]">
              Culture : <strong className="text-[var(--color-ink)]">{plant.cultureNom}</strong> · Unité de récolte :{" "}
              <strong className="text-[var(--color-ink)]">{plant.uniteRecolte}</strong>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <BadgeEtat etat={plant.etat} size="md" />
            {plant.productionGraines && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--color-graine)]/40 bg-[var(--color-graine-light)] px-3 py-1 text-xs font-semibold text-[#5B21B6]">
                <Flower2 className="h-3.5 w-3.5" aria-hidden="true" />
                Plant de production de graines
              </span>
            )}
          </div>
        </div>

        <dl className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3">
            <dt className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-ink-muted)] uppercase">
              <MapPin className="h-3.5 w-3.5 text-[var(--color-foret)]" />
              Emplacement courant
            </dt>
            <dd className="mt-1 text-sm font-bold text-[var(--color-ink)]">
              {plant.emplacement.libelle}
            </dd>
            <dd className="text-xs text-[var(--color-ink-muted)] capitalize">
              {plant.emplacement.type}
            </dd>
          </div>

          <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3">
            <dt className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-ink-muted)] uppercase">
              <Sprout className="h-3.5 w-3.5 text-[var(--color-pousse)]" />
              Origine
            </dt>
            <dd className="mt-1 text-sm font-bold text-[var(--color-ink)] capitalize">
              {plant.origine === "semis" ? "Semis en plateau" : "Plant acheté"}
            </dd>
            <dd className="text-xs text-[var(--color-ink-muted)]">
              {plant.origine === "semis"
                ? `Semé le ${formatDateFr(plant.dateSemis)}${
                    plant.lotGrainesId ? ` · Lot #${plant.lotGrainesId}` : ""
                  }${
                    plant.nombreGraines !== null
                      ? ` · ${plant.nombreGraines} gr.`
                      : ""
                  }`
                : `Acheté le ${formatDateFr(plant.dateAchat)}${
                    plant.fournisseurNom ? ` · ${plant.fournisseurNom}` : ""
                  }${
                    plant.referenceFournisseur
                      ? ` (réf. ${plant.referenceFournisseur})`
                      : ""
                  }`}
            </dd>
          </div>

          <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3">
            <dt className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-ink-muted)] uppercase">
              <Calendar className="h-3.5 w-3.5 text-[var(--color-eau)]" />
              Dates cibles
            </dt>
            <dd className="mt-1 text-xs text-[var(--color-ink)]">
              Germination :{" "}
              <strong>{formatDateFr(plant.dateCibleGermination)}</strong>
            </dd>
            <dd className="text-xs text-[var(--color-ink)]">
              Récolte : <strong>{formatDateFr(plant.dateCibleRecolte)}</strong>
            </dd>
          </div>

          <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3">
            <dt className="flex items-center gap-1.5 text-xs font-semibold text-[var(--color-ink-muted)] uppercase">
              <ShoppingBasket className="h-3.5 w-3.5 text-[var(--color-ambre)]" />
              Récoltes &amp; fin de cycle
            </dt>
            <dd className="mt-1 text-sm font-bold text-[var(--color-ink)]">
              {recoltes.length > 0
                ? `${totalRecoltePlant} ${plant.uniteRecolte} (${recoltes.length})`
                : "Aucune récolte"}
            </dd>
            <dd className="text-xs text-[var(--color-ink-muted)]">
              {plant.dateArrachage
                ? `Arraché le ${formatDateFr(plant.dateArrachage)}`
                : "Plant actif"}
            </dd>
          </div>
        </dl>
      </Card>

      {/* Carte Actions contextuelles selon l'état */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>Actions sur ce plant</CardTitle>
            <CardDescription>
              Transitions autorisées à l&apos;état «{" "}
              {STYLES_ETATS_PLANT[plant.etat].label} ».
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent>
          {plant.etat === "arraché" ? (
            <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3 text-sm text-[var(--color-ink-muted)]">
              Ce plant a été arraché le {formatDateFr(plant.dateArrachage)}.
              Son cycle de vie est terminé (état terminal).
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2.5">
              {plant.etat === "semé" && (
                <Button
                  variant="water"
                  size="md"
                  onClick={() => {
                    setGermDate(todayIsoClient());
                    setGermModalOpen(true);
                  }}
                  icon={<CheckCircle2 className="h-4 w-4" />}
                >
                  Enregistrer la germination
                </Button>
              )}

              {peutScinder && (
                <>
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={() => void ouvrirDeplacerModal()}
                    icon={<ArrowLeftRight className="h-4 w-4" />}
                  >
                    Déplacer (alvéole / plateau)
                  </Button>
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={() => void ouvrirScinderModal()}
                    icon={<GitBranch className="h-4 w-4" />}
                  >
                    Scinder le plant (germination multiple)
                  </Button>
                </>
              )}

              {plant.etat === "germé" && (
                <Button
                  variant="primary"
                  size="md"
                  onClick={() => void ouvrirRepiquerModal(plant)}
                  icon={<Scissors className="h-4 w-4" />}
                >
                  Repiquer le plant
                </Button>
              )}

              {plant.etat === "en croissance" && (
                <>
                  <Button
                    variant="primary"
                    size="md"
                    loading={busyAction === "recoltable"}
                    onClick={() => void handlePasserRecoltable()}
                    icon={<Sprout className="h-4 w-4" />}
                  >
                    Passer récoltable
                  </Button>
                  <Button
                    variant="violet"
                    size="md"
                    onClick={() => {
                      setProdGrainesDate(todayIsoClient());
                      setProdGrainesDateFin("");
                      setProdGrainesModalOpen(true);
                    }}
                    icon={<Flower2 className="h-4 w-4" />}
                  >
                    Sélectionner pour production de graines
                  </Button>
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={() => void ouvrirRepiquerModal(plant)}
                    icon={<ArrowRight className="h-4 w-4" />}
                  >
                    Déplacer / Repiquer
                  </Button>
                </>
              )}

              {plant.etat === "récoltable" && (
                <>
                  <Button
                    variant="amber"
                    size="md"
                    onClick={() => {
                      setRecolteDate(todayIsoClient());
                      setRecolteQuantite("");
                      setRecolteType("successive");
                      setRecolteArracher(false);
                      setRecolteModalOpen(true);
                    }}
                    icon={<ShoppingBasket className="h-4 w-4" />}
                  >
                    Enregistrer une récolte
                  </Button>
                  <Button
                    variant="violet"
                    size="md"
                    onClick={() => {
                      setProdGrainesDate(todayIsoClient());
                      setProdGrainesDateFin("");
                      setProdGrainesModalOpen(true);
                    }}
                    icon={<Flower2 className="h-4 w-4" />}
                  >
                    Production de graines
                  </Button>
                </>
              )}

              {plant.etat === "en production de graines" && (
                <>
                  <Button
                    variant="violet"
                    size="md"
                    onClick={() => {
                      setLotInterneDate(todayIsoClient());
                      setLotInterneQte("");
                      setLotInterneUnite("graines");
                      setLotInterneTypeSemence("fertile");
                      setLotInterneModalOpen(true);
                    }}
                    icon={<Flower2 className="h-4 w-4" />}
                  >
                    Créer un lot interne de graines
                  </Button>
                  <Link href={`/referentiels?plantProductionId=${plant.id}`}>
                    <Button
                      variant="secondary"
                      size="md"
                      icon={<ExternalLink className="h-4 w-4" />}
                    >
                      Voir les lots de graines
                    </Button>
                  </Link>
                </>
              )}

              <Button
                variant="ghost"
                size="md"
                onClick={() => {
                  setArracherDate(todayIsoClient());
                  setArracherMotif("");
                  setArracherModalOpen(true);
                }}
                icon={<Trash2 className="h-4 w-4 text-red-600" />}
                className="text-red-700 hover:bg-red-50 hover:text-red-800"
              >
                Arracher
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Grille Timeline Historique d'états + Mouvements */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Timeline historique_etat */}
        <Card className="lg:col-span-6">
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2">
                <History className="h-4 w-4 text-[var(--color-foret)]" />
                Historique des états
              </CardTitle>
              <CardDescription>
                Chronologie complète des changements d&apos;état du plant.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            {plant.historique.length === 0 ? (
              <EmptyState title="Aucun historique d'état enregistré" />
            ) : (
              <ol className="relative space-y-4 border-l-2 border-[var(--color-border)] pl-5">
                {plant.historique.map((entry, idx) => {
                  const style = STYLES_ETATS_PLANT[entry.etat];
                  const isLast = idx === plant.historique.length - 1;
                  return (
                    <li key={entry.id} className="relative">
                      <span
                        aria-hidden="true"
                        className="absolute top-1 -left-[27px] flex h-3.5 w-3.5 items-center justify-center rounded-full border-2 border-white shadow-xs"
                        style={{ backgroundColor: style.couleur }}
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]/70 px-3 py-2.5">
                        <div className="flex items-center gap-2">
                          <BadgeEtat etat={entry.etat} size="xs" />
                          {isLast && (
                            <span className="text-[11px] font-semibold text-[var(--color-foret)]">
                              État courant
                            </span>
                          )}
                        </div>
                        <span className="text-xs font-medium text-[var(--color-ink-muted)]">
                          {formatDateFr(entry.date)} · Étape #{entry.ordre}
                        </span>
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </CardContent>
        </Card>

        {/* Mouvements (repiquages) + Récoltes */}
        <div className="space-y-5 lg:col-span-6">
          <Card>
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2">
                  <ArrowRight className="h-4 w-4 text-[var(--color-foret)]" />
                  Mouvements &amp; repiquages
                </CardTitle>
                <CardDescription>
                  Transferts entre emplacements (déplacement entre plateaux,
                  repiquage vers godet / seau / zone de bac).
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              {plant.mouvements.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[var(--color-border)] bg-[var(--color-surface)]/60 px-4 py-5 text-center text-xs text-[var(--color-ink-muted)]">
                  Aucun mouvement enregistré pour ce plant.
                </p>
              ) : (
                <ul className="space-y-2.5">
                  {plant.mouvements.map((m) => (
                    <li
                      key={m.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]/70 px-3.5 py-2.5 text-sm"
                    >
                      <div className="flex flex-wrap items-center gap-2 font-medium text-[var(--color-ink)]">
                        <span className="rounded-lg bg-white px-2 py-0.5 text-xs ring-1 ring-[var(--color-border)]">
                          {m.emplacementOrigineLibelle}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 text-[var(--color-foret)]" />
                        <span className="rounded-lg bg-[var(--color-foret-light)] px-2 py-0.5 text-xs font-semibold text-[var(--color-foret)]">
                          {m.emplacementDestinationLibelle}
                        </span>
                      </div>
                      <span className="text-xs text-[var(--color-ink-muted)]">
                        {formatDateFr(m.date)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div>
                <CardTitle className="flex items-center gap-2">
                  <ShoppingBasket className="h-4 w-4 text-[var(--color-ambre)]" />
                  Récoltes sur ce plant ({recoltes.length})
                </CardTitle>
              </div>
              <Link
                href={`/recoltes?plantId=${plant.id}`}
                className="text-xs font-semibold text-[var(--color-foret)] hover:underline"
              >
                Ouvrir l&apos;historique
              </Link>
            </CardHeader>
            <CardContent>
              {recoltes.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[var(--color-border)] bg-[var(--color-surface)]/60 px-4 py-5 text-center text-xs text-[var(--color-ink-muted)]">
                  Aucune récolte enregistrée sur ce plant pour l&apos;instant.
                </p>
              ) : (
                <ul className="space-y-2">
                  {recoltes.map((r) => (
                    <li
                      key={r.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[var(--color-border)] bg-white px-3.5 py-2 text-sm"
                    >
                      <div>
                        <span className="font-bold text-[var(--color-ink)]">
                          {r.quantite} {r.uniteRecolte}
                        </span>
                        <span className="ml-2 rounded-full bg-[var(--color-ambre-light)] px-2 py-0.5 text-[11px] font-semibold text-[#8A4F10] capitalize">
                          {r.type}
                        </span>
                      </div>
                      <span className="text-xs text-[var(--color-ink-muted)]">
                        {formatDateFr(r.date)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      {/* Modale F-PL-03 : Enregistrer la germination */}
      <Modal
        open={germModalOpen}
        onClose={() => setGermModalOpen(false)}
        title="Enregistrer la germination"
        description={`Passage de ${plant.varieteNom} (#${plant.id}) de « semé » à « germé ». Une suggestion de placement à la lumière sera calculée si le plant est en plateau.`}
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setGermModalOpen(false)}
            >
              Annuler
            </Button>
            <Button
              type="submit"
              form="form-germination"
              variant="water"
              size="sm"
              loading={busyAction === "germination"}
              icon={<CheckCircle2 className="h-4 w-4" />}
            >
              Confirmer la germination
            </Button>
          </>
        }
      >
        <form id="form-germination" onSubmit={handleValiderGermination}>
          <label
            htmlFor="germ-date"
            className="mb-1.5 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
          >
            Date de germination
          </label>
          <input
            id="germ-date"
            type="date"
            required
            value={germDate}
            onChange={(e) => setGermDate(e.target.value)}
            className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm focus:border-[var(--color-foret)] focus:outline-none"
          />
        </form>
      </Modal>

      {/* Modale F-PL-04 : Scinder le plant (germination multiple) */}
      <Modal
        open={scinderModalOpen}
        onClose={() => setScinderModalOpen(false)}
        title="Scinder le plant (germination multiple)"
        description="Sélectionne les alvéoles libres où placer les pousses issues de ce même Easyplug."
        size="lg"
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setScinderModalOpen(false)}
            >
              Annuler
            </Button>
            <Button
              type="submit"
              form="form-scinder"
              variant="primary"
              size="sm"
              loading={busyAction === "scinder"}
              disabled={scinderAlveoleIds.length === 0}
              icon={<GitBranch className="h-4 w-4" />}
            >
              Scinder ({scinderAlveoleIds.length} nouveau
              {scinderAlveoleIds.length > 1 ? "x" : ""} plant
              {scinderAlveoleIds.length > 1 ? "s" : ""})
            </Button>
          </>
        }
      >
        <form
          id="form-scinder"
          onSubmit={handleValiderScission}
          className="space-y-4"
        >
          {plateauxLoading ? (
            <div className="h-48 animate-pulse rounded-xl bg-[var(--color-surface)]" />
          ) : (
            <>
              <div>
                <span className="mb-1.5 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase">
                  Plateau de destination
                </span>
                <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-8">
                  {plateaux.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setScinderPlateauId(p.id)}
                      className={`rounded-lg border px-2 py-1.5 text-xs font-bold transition-colors ${
                        activeScinderPlateau?.id === p.id
                          ? "border-[var(--color-foret)] bg-[var(--color-foret)] text-white"
                          : "border-[var(--color-border)] bg-white text-[var(--color-ink)]"
                      }`}
                    >
                      {p.numero}
                    </button>
                  ))}
                </div>
              </div>

              {activeScinderPlateau && (
                <div>
                  <div className="mb-2 flex items-center justify-between text-xs">
                    <span className="font-semibold text-[var(--color-ink)]">
                      Grille 6 × 4 — Plateau {activeScinderPlateau.numero}
                    </span>
                    <span className="text-[var(--color-ink-muted)]">
                      {scinderAlveoleIds.length} alvéole(s) cochée(s)
                    </span>
                  </div>
                  <div className="grid grid-cols-6 gap-1.5">
                    {alveolesScinder.map((alv) => {
                      const occupee = alv.plantActif !== null;
                      const cochee = scinderAlveoleIds.includes(alv.id);
                      const style = occupee
                        ? STYLES_ETATS_PLANT[alv.plantActif!.etat]
                        : STYLES_ETATS_PLANT.libre;
                      return (
                        <button
                          key={alv.id}
                          type="button"
                          disabled={occupee}
                          onClick={() =>
                            setScinderAlveoleIds((prev) =>
                              prev.includes(alv.id)
                                ? prev.filter((id) => id !== alv.id)
                                : [...prev, alv.id],
                            )
                          }
                          className={`flex min-h-[52px] flex-col items-center justify-between rounded-lg border-2 p-1 text-center text-[10px] font-semibold transition-all ${
                            occupee
                              ? "cursor-not-allowed opacity-70"
                              : cochee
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
                              : cochee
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
                    htmlFor="scinder-date"
                    className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
                  >
                    Date de scission
                  </label>
                  <input
                    id="scinder-date"
                    type="date"
                    required
                    value={scinderDate}
                    onChange={(e) => setScinderDate(e.target.value)}
                    className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm"
                  />
                </div>
                <label className="flex items-center gap-2 self-end rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2.5 text-xs font-medium text-[var(--color-ink)]">
                  <input
                    type="checkbox"
                    checked={scinderConsommerPlug}
                    onChange={(e) => setScinderConsommerPlug(e.target.checked)}
                    className="h-4 w-4 accent-[var(--color-foret)]"
                  />
                  Consommer 1 Easyplug par nouveau plant
                </label>
              </div>
            </>
          )}
        </form>
      </Modal>

      {/* Modale F-PL-11 : Déplacer vers une autre alvéole / un autre plateau */}
      <Modal
        open={deplacerModalOpen}
        onClose={() => setDeplacerModalOpen(false)}
        title="Déplacer le plant (alvéole / plateau)"
        description={`Transfère ${plant.varieteNom} (#${plant.id}) avec son Easyplug depuis ${plant.emplacement.libelle} vers une autre alvéole disponible (même plateau ou autre plateau), sans modifier son état.`}
        size="lg"
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setDeplacerModalOpen(false)}
            >
              Annuler
            </Button>
            <Button
              type="submit"
              form="form-deplacer-plateau"
              variant="primary"
              size="sm"
              loading={busyAction === "deplacer-plateau"}
              disabled={!deplacerAlveoleId}
              icon={<ArrowLeftRight className="h-4 w-4" />}
            >
              Confirmer le déplacement
            </Button>
          </>
        }
      >
        <form
          id="form-deplacer-plateau"
          onSubmit={handleValiderDeplacementPlateau}
          className="space-y-4"
        >
          {plateauxLoading ? (
            <div className="h-48 animate-pulse rounded-xl bg-[var(--color-surface)]" />
          ) : plateaux.length === 0 ? (
            <EmptyState
              title="Aucun plateau disponible"
              description="Ajoute un plateau de semis dans les réglages pour déplacer un plant."
            />
          ) : (
            <>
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
                          setDeplacerAlveoleId(null);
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
                      {deplacerAlveoleId
                        ? `Alvéole sélectionnée : A${
                            alveolesDeplacer.find(
                              (a) => a.id === deplacerAlveoleId,
                            )?.position ?? "?"
                          }`
                        : "Clique sur une alvéole libre"}
                    </span>
                  </div>
                  <div className="grid grid-cols-6 gap-1.5">
                    {alveolesDeplacer.map((alv) => {
                      const occupee = alv.plantActif !== null;
                      const selectionnee = deplacerAlveoleId === alv.id;
                      const style = occupee
                        ? STYLES_ETATS_PLANT[alv.plantActif!.etat]
                        : STYLES_ETATS_PLANT.libre;
                      return (
                        <button
                          key={alv.id}
                          type="button"
                          disabled={occupee}
                          onClick={() =>
                            setDeplacerAlveoleId(selectionnee ? null : alv.id)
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
                    htmlFor="deplacer-date"
                    className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
                  >
                    Date du déplacement
                  </label>
                  <input
                    id="deplacer-date"
                    type="date"
                    required
                    value={deplacerDate}
                    onChange={(e) => setDeplacerDate(e.target.value)}
                    className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm"
                  />
                </div>
                <div className="flex items-center rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-xs text-[var(--color-ink-muted)]">
                  L&apos;état du plant (« {STYLES_ETATS_PLANT[plant.etat].label} »)
                  reste inchangé et aucun nouvel Easyplug n&apos;est consommé.
                </div>
              </div>
            </>
          )}
        </form>
      </Modal>

      {/* Modale F-PL-05 : Repiquer (avec suggestion Plan IA validé) */}
      <Modal
        open={repiquerModalOpen}
        onClose={() => setRepiquerModalOpen(false)}
        title="Repiquer le plant"
        description={`Déplace ${plant.varieteNom} depuis ${plant.emplacement.libelle} vers un godet, un seau ou une zone de bac.`}
        size="lg"
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setRepiquerModalOpen(false)}
            >
              Annuler
            </Button>
            <Button
              type="submit"
              form="form-repiquer"
              variant="primary"
              size="sm"
              loading={busyAction === "repiquer"}
              disabled={!repiquerDestId}
              icon={<Check className="h-4 w-4" />}
            >
              Confirmer le repiquage
            </Button>
          </>
        }
      >
        <form
          id="form-repiquer"
          onSubmit={handleValiderRepiquage}
          className="space-y-4"
        >
          {repiquerLoading ? (
            <div className="h-48 animate-pulse rounded-xl bg-[var(--color-surface)]" />
          ) : (
            <>
              {/* Suggestions du Plan d'occupation IA validé */}
              {suggestionRepiquage &&
                suggestionRepiquage.suggestions.length > 0 && (
                  <div className="space-y-2 rounded-xl border border-[var(--color-graine)]/40 bg-[var(--color-graine-light)]/60 p-3">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#5B21B6]">
                      <Sparkles className="h-4 w-4" aria-hidden="true" />
                      <span>
                        Emplacements suggérés par le Plan IA validé (#
                        {suggestionRepiquage.planOccupationId})
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {suggestionRepiquage.suggestions.map((s) => {
                        const isSelected = repiquerDestId === s.emplacement.id;
                        const isRecommended =
                          suggestionRepiquage.emplacementRecommande
                            ?.affectationId === s.affectationId;
                        return (
                          <button
                            key={s.affectationId}
                            type="button"
                            disabled={!s.disponible}
                            onClick={() => setRepiquerDestId(s.emplacement.id)}
                            className={`rounded-xl border p-2.5 text-left text-xs transition-all ${
                              !s.disponible
                                ? "cursor-not-allowed border-[var(--color-border)] bg-white/50 opacity-55"
                                : isSelected
                                  ? "border-[var(--color-foret)] bg-[var(--color-foret)] text-white shadow-xs"
                                  : "border-[var(--color-graine)]/40 bg-white text-[var(--color-ink)] hover:border-[var(--color-foret)]"
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1 font-bold">
                              <span>{s.emplacement.libelle}</span>
                              {isRecommended && (
                                <span
                                  className={`rounded-full px-1.5 py-0.5 text-[10px] ${
                                    isSelected
                                      ? "bg-white/20 text-white"
                                      : "bg-[var(--color-graine-light)] text-[#5B21B6]"
                                  }`}
                                >
                                  Recommandé
                                </span>
                              )}
                            </div>
                            <p
                              className={`mt-0.5 text-[11px] ${
                                isSelected
                                  ? "text-white/85"
                                  : "text-[var(--color-ink-muted)]"
                              }`}
                            >
                              {formatDateFr(s.dateDebut)} →{" "}
                              {formatDateFr(s.dateFin)} ·{" "}
                              {s.disponible ? "Disponible" : "Occupé"}
                            </p>
                            {s.justification && (
                              <p
                                className={`mt-1 line-clamp-2 text-[11px] ${
                                  isSelected
                                    ? "text-white/90"
                                    : "text-[var(--color-ink-muted)]"
                                }`}
                              >
                                {s.justification}
                              </p>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

              {/* Sélecteur libre par type d'emplacement */}
              <div className="space-y-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--color-ink)] uppercase">
                    Ou choisir un emplacement libre
                  </span>
                  <div className="inline-flex rounded-lg border border-[var(--color-border)] bg-white p-0.5 text-xs">
                    {(["godet", "seau", "zone de bac"] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setRepiquerTypeFilter(t)}
                        className={`rounded-md px-2.5 py-1 font-semibold ${
                          repiquerTypeFilter === t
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

                {emplacementsRepiquageDisponibles.length === 0 ? (
                  <p className="py-4 text-center text-xs text-[var(--color-ink-muted)]">
                    Aucun emplacement disponible pour ce type.
                  </p>
                ) : (
                  <div className="grid max-h-52 grid-cols-2 gap-1.5 overflow-y-auto sm:grid-cols-3">
                    {emplacementsRepiquageDisponibles.map((emp) => {
                      const selected = repiquerDestId === emp.id;
                      const nbOcc = emp.nbPlantsActifs + emp.nbGroupesActifs;
                      return (
                        <button
                          key={emp.id}
                          type="button"
                          onClick={() => setRepiquerDestId(emp.id)}
                          className={`flex items-center justify-between gap-1 rounded-lg border px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                            selected
                              ? "border-[var(--color-foret)] bg-[var(--color-foret)] text-white"
                              : "border-[var(--color-border)] bg-white text-[var(--color-ink)] hover:border-[var(--color-foret)]/50"
                          }`}
                        >
                          <span className="truncate">
                            {formaterEmplacementListe(emp)}
                          </span>
                          {selected ? (
                            <Check className="h-3.5 w-3.5 shrink-0" />
                          ) : nbOcc > 0 ? (
                            <span className="shrink-0 text-[10px] opacity-70">
                              ({nbOcc})
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div>
                <label
                  htmlFor="repiquer-date"
                  className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
                >
                  Date de repiquage
                </label>
                <input
                  id="repiquer-date"
                  type="date"
                  required
                  value={repiquerDate}
                  onChange={(e) => setRepiquerDate(e.target.value)}
                  className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm"
                />
              </div>
            </>
          )}
        </form>
      </Modal>

      {/* Modale F-PL-07 : Production de graines */}
      <Modal
        open={prodGrainesModalOpen}
        onClose={() => setProdGrainesModalOpen(false)}
        title="Sélectionner pour la production de graines"
        description="Le plant passe à l'état « en production de graines » et conserve son emplacement plus longtemps."
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setProdGrainesModalOpen(false)}
            >
              Annuler
            </Button>
            <Button
              type="submit"
              form="form-prod-graines"
              variant="violet"
              size="sm"
              loading={busyAction === "prod-graines"}
              icon={<Flower2 className="h-4 w-4" />}
            >
              Valider
            </Button>
          </>
        }
      >
        <form
          id="form-prod-graines"
          onSubmit={handleValiderProdGraines}
          className="space-y-3"
        >
          <div>
            <label
              htmlFor="pg-date"
              className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
            >
              Date de sélection
            </label>
            <input
              id="pg-date"
              type="date"
              required
              value={prodGrainesDate}
              onChange={(e) => setProdGrainesDate(e.target.value)}
              className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label
              htmlFor="pg-date-fin"
              className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
            >
              Prolonger l&apos;occupation jusqu&apos;au (optionnel)
            </label>
            <input
              id="pg-date-fin"
              type="date"
              value={prodGrainesDateFin}
              onChange={(e) => setProdGrainesDateFin(e.target.value)}
              className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm"
            />
            <p className="mt-1 text-xs text-[var(--color-ink-muted)]">
              Met à jour automatiquement la date de fin dans le plan
              d&apos;occupation validé s&apos;il existe une affectation.
            </p>
          </div>
        </form>
      </Modal>

      {/* Modale F-RE-01 : Récolte rapide sur ce plant */}
      <Modal
        open={recolteModalOpen}
        onClose={() => setRecolteModalOpen(false)}
        title={`Enregistrer une récolte — ${plant.varieteNom}`}
        description={`Unité de récolte de la culture (${plant.cultureNom}) : ${plant.uniteRecolte}.`}
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setRecolteModalOpen(false)}
            >
              Annuler
            </Button>
            <Button
              type="submit"
              form="form-plant-recolte"
              variant="amber"
              size="sm"
              loading={busyAction === "recolter"}
              icon={<ShoppingBasket className="h-4 w-4" />}
            >
              Enregistrer la récolte
            </Button>
          </>
        }
      >
        <form
          id="form-plant-recolte"
          onSubmit={handleValiderRecolte}
          className="space-y-3"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="pr-qte"
                className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
              >
                Quantité ({plant.uniteRecolte}) *
              </label>
              <input
                id="pr-qte"
                type="number"
                step="any"
                min="0.01"
                required
                value={recolteQuantite}
                onChange={(e) => setRecolteQuantite(e.target.value)}
                placeholder="Ex. : 180"
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label
                htmlFor="pr-date"
                className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
              >
                Date
              </label>
              <input
                id="pr-date"
                type="date"
                required
                value={recolteDate}
                onChange={(e) => setRecolteDate(e.target.value)}
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="pr-type"
              className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
            >
              Type de récolte
            </label>
            <select
              id="pr-type"
              value={recolteType}
              onChange={(e) => setRecolteType(e.target.value as TypeRecolte)}
              className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm capitalize"
            >
              {TYPES_RECOLTE.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          <label className="flex items-center gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-3 text-xs font-medium text-[var(--color-ink)]">
            <input
              type="checkbox"
              checked={recolteArracher}
              onChange={(e) => setRecolteArracher(e.target.checked)}
              className="h-4 w-4 accent-[var(--color-foret)]"
            />
            Arracher le plant après cette récolte finale
          </label>
        </form>
      </Modal>

      {/* Modale F-CS-08 : Créer un lot interne de graines */}
      <Modal
        open={lotInterneModalOpen}
        onClose={() => setLotInterneModalOpen(false)}
        title="Créer un lot interne de graines"
        description={`Enregistre les graines récoltées sur ${plant.varieteNom} (#${plant.id}) comme nouveau lot de production interne.`}
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setLotInterneModalOpen(false)}
            >
              Annuler
            </Button>
            <Button
              type="submit"
              form="form-lot-interne"
              variant="violet"
              size="sm"
              loading={busyAction === "lot-interne"}
              icon={<Check className="h-4 w-4" />}
            >
              Créer le lot interne
            </Button>
          </>
        }
      >
        <form
          id="form-lot-interne"
          onSubmit={handleCreerLotInterne}
          className="space-y-3"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="li-qte"
                className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
              >
                Quantité *
              </label>
              <input
                id="li-qte"
                type="number"
                step="any"
                min="0.01"
                required
                value={lotInterneQte}
                onChange={(e) => setLotInterneQte(e.target.value)}
                placeholder="Ex. : 100"
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="li-unite"
                className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
              >
                Unité
              </label>
              <select
                id="li-unite"
                value={lotInterneUnite}
                onChange={(e) =>
                  setLotInterneUnite(e.target.value as UniteQuantiteGraines)
                }
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm"
              >
                {UNITES_QUANTITE_GRAINES.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="li-date"
                className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
              >
                Date de récolte
              </label>
              <input
                id="li-date"
                type="date"
                required
                value={lotInterneDate}
                onChange={(e) => setLotInterneDate(e.target.value)}
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label
                htmlFor="li-type"
                className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
              >
                Type de semence
              </label>
              <select
                id="li-type"
                value={lotInterneTypeSemence}
                onChange={(e) =>
                  setLotInterneTypeSemence(e.target.value as TypeSemence)
                }
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm"
              >
                {TYPES_SEMENCE.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </form>
      </Modal>

      {/* Modale F-PL-08 : Arracher le plant */}
      <Modal
        open={arracherModalOpen}
        onClose={() => setArracherModalOpen(false)}
        title="Confirmer l'arrachage du plant"
        description={`Le plant ${plant.varieteNom} (#${plant.id}) passera à l'état terminal « arraché » et libérera ${plant.emplacement.libelle}.`}
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setArracherModalOpen(false)}
            >
              Annuler
            </Button>
            <Button
              type="submit"
              form="form-arracher"
              variant="danger"
              size="sm"
              loading={busyAction === "arracher"}
              icon={<Trash2 className="h-4 w-4" />}
            >
              Confirmer l&apos;arrachage
            </Button>
          </>
        }
      >
        <form
          id="form-arracher"
          onSubmit={handleValiderArrachage}
          className="space-y-3"
        >
          <div>
            <label
              htmlFor="arr-date"
              className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
            >
              Date d&apos;arrachage
            </label>
            <input
              id="arr-date"
              type="date"
              required
              value={arracherDate}
              onChange={(e) => setArracherDate(e.target.value)}
              className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label
              htmlFor="arr-motif"
              className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
            >
              Motif (optionnel)
            </label>
            <input
              id="arr-motif"
              type="text"
              value={arracherMotif}
              onChange={(e) => setArracherMotif(e.target.value)}
              placeholder="Ex. : Fin de récolte, montée en graines, maladie…"
              className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm"
            />
          </div>
        </form>
      </Modal>
    </div>
  );
}

export default function PlantDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-10 w-48 animate-pulse rounded-xl bg-white" />
          <div className="h-56 animate-pulse rounded-2xl border border-[var(--color-border)] bg-white" />
        </div>
      }
    >
      <PlantDetailContent />
    </Suspense>
  );
}
