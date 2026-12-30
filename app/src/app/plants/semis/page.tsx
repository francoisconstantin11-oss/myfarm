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
  ArrowLeft,
  Check,
  CheckCircle2,
  Grid3X3,
  Home,
  Moon,
  Package,
  RefreshCw,
  Sparkles,
  Sprout,
  Sun,
  Warehouse,
} from "lucide-react";
import {
  EXPOSITIONS,
  LIEUX,
  type Exposition,
  type Lieu,
} from "@/db/schema/00-enums";
import type {
  LotGrainesStock,
  VarieteEnrichie,
} from "@/modules/cultures-semences/queries";
import type {
  AlveoleOccupationVue,
  OccupationSerreVue,
  PlateauOccupationVue,
} from "@/modules/emplacements/queries";
import { STYLES_ETATS_PLANT } from "@/shared/domain/constants";
import {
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

type ModeSemisUi = "plateau" | "direct";

const MOIS_SAISON_FROIDE = [11, 12, 1, 2];
const SEUIL_TEMP_MAISON = 18;

function ajouterJoursIso(dateIso: string, jours: number): string {
  const parts = dateIso.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) return "";
  const dt = new Date(Date.UTC(parts[0]!, parts[1]! - 1, parts[2]! + jours));
  return dt.toISOString().slice(0, 10);
}

function abbreviateVariete(name: string): string {
  const words = name.trim().split(/\s+/);
  if (words.length >= 2 && words[0] && words[1]) {
    return `${words[0].slice(0, 3)}. ${words[1].slice(0, 3)}.`;
  }
  return name.slice(0, 8);
}

interface PlacementPreview {
  lieu: Lieu;
  exposition: Exposition;
  motif: string;
}

function calculerApercuPlacement(
  plateau: PlateauOccupationVue | null,
  variete: VarieteEnrichie | null,
  nbSelection: number,
  dateSemis: string,
): PlacementPreview | null {
  if (!plateau) return null;

  const existants = plateau.alveoles
    .map((a) => a.plantActif)
    .filter((p): p is NonNullable<typeof p> => p !== null);

  const nbGermes = existants.filter((p) => p.etat !== "semé").length;
  const eclairageExistant = existants.some(
    (p) => p.eclairageGermination === true,
  );
  const eclairageNouveau =
    nbSelection > 0 && variete?.eclairageGermination === true;

  let tempMinMax: number | null = null;
  for (const p of existants) {
    if (
      p.temperatureGerminationMin !== null &&
      (tempMinMax === null || p.temperatureGerminationMin > tempMinMax)
    ) {
      tempMinMax = p.temperatureGerminationMin;
    }
  }
  if (
    nbSelection > 0 &&
    variete?.temperatureGerminationMin !== null &&
    variete?.temperatureGerminationMin !== undefined
  ) {
    if (tempMinMax === null || variete.temperatureGerminationMin > tempMinMax) {
      tempMinMax = variete.temperatureGerminationMin;
    }
  }

  const mois = Number(dateSemis.slice(5, 7));
  const saisonFroide = MOIS_SAISON_FROIDE.includes(mois);

  let exposition: Exposition;
  let motifExpo: string;
  if (nbGermes > 0) {
    exposition = "lumière";
    motifExpo =
      "Au moins un plant du plateau est déjà germé : exposition à la lumière requise.";
  } else if (eclairageExistant || eclairageNouveau) {
    exposition = "lumière";
    motifExpo =
      "Au moins une variété semée demande de la lumière pour germer.";
  } else {
    exposition = "noir";
    motifExpo =
      "Plants au stade semé sans besoin d'éclairage de germination : exposition au noir.";
  }

  let lieu: Lieu;
  let motifLieu: string;
  if (tempMinMax !== null && tempMinMax > SEUIL_TEMP_MAISON) {
    lieu = "maison";
    motifLieu = `Température minimale de germination (${tempMinMax} °C) > ${SEUIL_TEMP_MAISON} °C : placement en maison conseillé.`;
  } else if (saisonFroide) {
    lieu = "maison";
    motifLieu =
      "Saison froide en serre non chauffée : placement en maison conseillé.";
  } else {
    lieu = "serre";
    motifLieu = "Température et saison compatibles avec la serre.";
  }

  return {
    lieu,
    exposition,
    motif: `${motifExpo} ${motifLieu}`,
  };
}

interface EmplacementDirectOption {
  id: number;
  groupe: "Zone de bac" | "Seau";
  bacId: number | null;
  libelle: string;
  nbOccupants: number;
}

function SemisPageContent() {
  const toast = useToast();
  const searchParams = useSearchParams();

  const initialModeParam = searchParams.get("mode");
  const initialVarieteParam = searchParams.get("varieteId");
  const initialPlateauParam = searchParams.get("plateauId");
  const initialBacParam = searchParams.get("bacId");
  const initialEmpParam = searchParams.get("emplacementId");

  const [mode, setMode] = useState<ModeSemisUi>(
    initialModeParam === "direct" ? "direct" : "plateau",
  );

  const [varietes, setVarietes] = useState<VarieteEnrichie[]>([]);
  const [lots, setLots] = useState<LotGrainesStock[]>([]);
  const [plateaux, setPlateaux] = useState<PlateauOccupationVue[]>([]);
  const [occupation, setOccupation] = useState<OccupationSerreVue | null>(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [initializedFromParams, setInitializedFromParams] = useState(false);

  // Champs communs
  const [varieteId, setVarieteId] = useState<string>("");
  const [lotGrainesId, setLotGrainesId] = useState<string>("");
  const [dateSemis, setDateSemis] = useState<string>(todayIsoClient);
  const [dateCibleGermination, setDateCibleGermination] = useState<string>("");
  const [dateCibleRecolte, setDateCibleRecolte] = useState<string>("");

  // Champs Mode Plateau (F-PL-01)
  const [selectedPlateauId, setSelectedPlateauId] = useState<number>(0);
  const [selectedAlveoleIds, setSelectedAlveoleIds] = useState<number[]>([]);
  const [nbGrainesParPlug, setNbGrainesParPlug] = useState<string>("1");
  const [validerPlacement, setValiderPlacement] = useState<boolean>(false);
  const [overridePlacement, setOverridePlacement] = useState<boolean>(false);
  const [overrideLieu, setOverrideLieu] = useState<Lieu>("serre");
  const [overrideExpo, setOverrideExpo] = useState<Exposition>("noir");

  // Champs Mode Direct (F-PL-02)
  const [directEmplacementId, setDirectEmplacementId] = useState<string>("");
  const [directNbGraines, setDirectNbGraines] = useState<string>("20");

  // Soumission & retour
  const [submitting, setSubmitting] = useState(false);
  const [lastResultMessage, setLastResultMessage] = useState<string | null>(
    null,
  );

  const chargerDonnees = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [varRes, lotsRes, plateauxRes, occRes] = await Promise.all([
        apiFetch<{ items: VarieteEnrichie[] }>("/api/varietes"),
        apiFetch<{ items: LotGrainesStock[] }>("/api/lots-graines"),
        apiFetch<{ plateaux: PlateauOccupationVue[] }>("/api/plateaux"),
        apiFetch<OccupationSerreVue>("/api/occupation"),
      ]);
      setVarietes(varRes.items ?? []);
      setLots(lotsRes.items ?? []);
      setPlateaux(plateauxRes.plateaux ?? []);
      setOccupation(occRes);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Impossible de charger les référentiels de semis.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void chargerDonnees();
  }, [chargerDonnees]);

  // Options d'emplacements pour le semis direct (zones de bac + seaux)
  const directOptions = useMemo<EmplacementDirectOption[]>(() => {
    if (!occupation) return [];
    const options: EmplacementDirectOption[] = [];
    for (const bac of occupation.bacs) {
      for (const zone of bac.zones) {
        options.push({
          id: zone.id,
          groupe: "Zone de bac",
          bacId: bac.id,
          libelle: `${bac.numero} · ${zone.nom}`,
          nbOccupants: zone.nbOccupants,
        });
      }
    }
    for (const tour of occupation.tours) {
      if (tour.seau) {
        const seauNom =
          tour.seau.nom ?? `S${tour.numero.replace(/^T/, "")}`;
        options.push({
          id: tour.seau.id,
          groupe: "Seau",
          bacId: null,
          libelle: `${tour.numero} · Seau ${seauNom}`,
          nbOccupants:
            tour.seau.plantsActifs.length + tour.seau.groupesActifs.length,
        });
      }
    }
    return options;
  }, [occupation]);

  // Pré-initialisation une seule fois à partir des query params et données chargées
  useEffect(() => {
    if (initializedFromParams || loading) return;

    if (initialVarieteParam && /^\d+$/.test(initialVarieteParam)) {
      const exists = varietes.some((v) => v.id === Number(initialVarieteParam));
      if (exists) {
        setVarieteId(initialVarieteParam);
      }
    } else if (!varieteId && varietes.length > 0) {
      // Préférer une variété qui possède au moins un lot de graines en stock
      const varAvecLot = varietes.find((v) =>
        lots.some((l) => l.varieteId === v.id && l.stockRestant > 0),
      );
      setVarieteId(String((varAvecLot ?? varietes[0]!).id));
    }

    if (plateaux.length > 0) {
      if (initialPlateauParam && /^\d+$/.test(initialPlateauParam)) {
        const found = plateaux.find(
          (p) => p.id === Number(initialPlateauParam),
        );
        setSelectedPlateauId(found ? found.id : plateaux[0]!.id);
      } else {
        const dispo = plateaux.find(
          (p) => p.nbAlveolesOccupees < (p.nbAlveolesTotal || 24),
        );
        setSelectedPlateauId((dispo ?? plateaux[0]!).id);
      }
    }

    if (directOptions.length > 0) {
      if (initialEmpParam && /^\d+$/.test(initialEmpParam)) {
        const found = directOptions.find(
          (o) => o.id === Number(initialEmpParam),
        );
        if (found) setDirectEmplacementId(String(found.id));
      } else if (initialBacParam && /^\d+$/.test(initialBacParam)) {
        const foundInBac = directOptions.find(
          (o) => o.bacId === Number(initialBacParam),
        );
        if (foundInBac) setDirectEmplacementId(String(foundInBac.id));
      } else {
        setDirectEmplacementId(String(directOptions[0]!.id));
      }
    }

    setInitializedFromParams(true);
  }, [
    initializedFromParams,
    loading,
    initialVarieteParam,
    initialPlateauParam,
    initialBacParam,
    initialEmpParam,
    varietes,
    lots,
    plateaux,
    directOptions,
    varieteId,
  ]);

  const selectedVariete = useMemo(
    () => varietes.find((v) => v.id === Number(varieteId)) ?? null,
    [varietes, varieteId],
  );

  const lotsDeLaVariete = useMemo(() => {
    if (!varieteId) return [];
    return lots.filter((l) => l.varieteId === Number(varieteId));
  }, [lots, varieteId]);

  // Sélection automatique du meilleur lot de graines quand la variété change
  useEffect(() => {
    if (lotsDeLaVariete.length === 0) {
      setLotGrainesId("");
      return;
    }
    const alreadyValid = lotsDeLaVariete.some(
      (l) => String(l.id) === lotGrainesId,
    );
    if (!alreadyValid) {
      const enStock =
        lotsDeLaVariete.find((l) => l.stockRestant > 0) ?? lotsDeLaVariete[0]!;
      setLotGrainesId(String(enStock.id));
    }
  }, [lotsDeLaVariete, lotGrainesId]);

  // Pré-calcul de la date cible de germination selon la variété et la date de semis
  useEffect(() => {
    if (!selectedVariete || !dateSemis) return;
    const duree =
      selectedVariete.dureeGerminationMax ??
      selectedVariete.dureeGerminationMin;
    if (duree && duree > 0) {
      setDateCibleGermination(ajouterJoursIso(dateSemis, duree));
    } else {
      setDateCibleGermination("");
    }
  }, [selectedVariete, dateSemis]);

  const selectedLot = useMemo(
    () => lotsDeLaVariete.find((l) => String(l.id) === lotGrainesId) ?? null,
    [lotsDeLaVariete, lotGrainesId],
  );

  const activePlateau = useMemo(
    () =>
      plateaux.find((p) => p.id === selectedPlateauId) ?? plateaux[0] ?? null,
    [plateaux, selectedPlateauId],
  );

  const alveolesOrdonnees = useMemo<AlveoleOccupationVue[]>(() => {
    if (!activePlateau) return [];
    return [...activePlateau.alveoles].sort((a, b) => a.position - b.position);
  }, [activePlateau]);

  const alveolesLibres = useMemo(
    () => alveolesOrdonnees.filter((a) => a.plantActif === null),
    [alveolesOrdonnees],
  );

  const placementPreview = useMemo(
    () =>
      calculerApercuPlacement(
        activePlateau,
        selectedVariete,
        selectedAlveoleIds.length,
        dateSemis,
      ),
    [activePlateau, selectedVariete, selectedAlveoleIds.length, dateSemis],
  );

  useEffect(() => {
    if (placementPreview && !overridePlacement) {
      setOverrideLieu(placementPreview.lieu);
      setOverrideExpo(placementPreview.exposition);
    }
  }, [placementPreview, overridePlacement]);

  const toggleAlveole = (alveole: AlveoleOccupationVue) => {
    if (alveole.plantActif !== null) return;
    setSelectedAlveoleIds((prev) =>
      prev.includes(alveole.id)
        ? prev.filter((id) => id !== alveole.id)
        : [...prev, alveole.id],
    );
  };

  const selectionnerRangeeLibre = () => {
    const libres = alveolesLibres
      .filter((a) => !selectedAlveoleIds.includes(a.id))
      .slice(0, 6)
      .map((a) => a.id);
    if (libres.length === 0) {
      toast.info("Toutes les alvéoles libres de ce plateau sont déjà cochées.");
      return;
    }
    setSelectedAlveoleIds((prev) => [...prev, ...libres]);
  };

  const selectionnerToutesLibres = () => {
    setSelectedAlveoleIds(alveolesLibres.map((a) => a.id));
  };

  const nbGrainesPlugNum = Math.max(1, Math.floor(Number(nbGrainesParPlug) || 1));
  const totalGrainesPlateau = selectedAlveoleIds.length * nbGrainesPlugNum;

  const handleSubmitPlateau = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!varieteId || !lotGrainesId) {
      toast.warning("Sélectionne une variété et un lot de graines.");
      return;
    }
    if (selectedAlveoleIds.length === 0) {
      toast.warning("Coche au moins une alvéole libre sur la grille 6 × 4.");
      return;
    }
    if (!Number.isInteger(nbGrainesPlugNum) || nbGrainesPlugNum <= 0) {
      toast.warning("Indique un nombre de graines par Easyplug >= 1.");
      return;
    }

    setSubmitting(true);
    setLastResultMessage(null);
    try {
      const payload: Record<string, unknown> = {
        varieteId: Number(varieteId),
        lotGrainesId: Number(lotGrainesId),
        alveoleIds: selectedAlveoleIds,
        nombreGrainesParPlug: nbGrainesPlugNum,
        dateSemis,
        dateCibleGermination: dateCibleGermination || null,
        dateCibleRecolte: dateCibleRecolte || null,
        placementValide: validerPlacement,
      };

      if (overridePlacement) {
        payload.placementOverride = {
          lieu: overrideLieu,
          exposition: overrideExpo,
          statut: validerPlacement ? "validé" : "suggéré",
        };
      }

      await apiFetch("/api/plants/semis-plateau", {
        method: "POST",
        body: JSON.stringify(payload),
      });

      const msg = `Semis en plateau enregistré : ${selectedAlveoleIds.length} plant(s) de ${selectedVariete?.nom ?? "variété"} sur ${activePlateau?.numero ?? "le plateau"} (${totalGrainesPlateau} graine(s)).`;
      toast.success(msg);
      setLastResultMessage(msg);
      setSelectedAlveoleIds([]);
      await chargerDonnees();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Impossible d'enregistrer ce semis en plateau.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitDirect = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!varieteId || !lotGrainesId) {
      toast.warning("Sélectionne une variété et un lot de graines.");
      return;
    }
    if (!directEmplacementId) {
      toast.warning("Sélectionne une zone de bac ou un seau.");
      return;
    }
    const nb = Math.floor(Number(directNbGraines));
    if (!Number.isFinite(nb) || nb <= 0) {
      toast.warning("Indique un nombre approximatif de graines >= 1.");
      return;
    }

    setSubmitting(true);
    setLastResultMessage(null);
    try {
      await apiFetch("/api/plants/semis-direct", {
        method: "POST",
        body: JSON.stringify({
          varieteId: Number(varieteId),
          lotGrainesId: Number(lotGrainesId),
          emplacementId: Number(directEmplacementId),
          nombreGraines: nb,
          dateSemis,
          dateCibleGermination: dateCibleGermination || null,
          dateCibleRecolte: dateCibleRecolte || null,
        }),
      });

      const empLabel =
        directOptions.find((o) => String(o.id) === directEmplacementId)
          ?.libelle ?? `#${directEmplacementId}`;
      const msg = `Semis direct enregistré : groupe de ${selectedVariete?.nom ?? "variété"} (~${nb} graines) dans ${empLabel}.`;
      toast.success(msg);
      setLastResultMessage(msg);
      await chargerDonnees();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Impossible d'enregistrer ce semis direct.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const bacParamLabel = useMemo(() => {
    if (!initialBacParam || !occupation) return null;
    return (
      occupation.bacs.find((b) => String(b.id) === initialBacParam)?.numero ??
      null
    );
  }, [initialBacParam, occupation]);

  return (
    <div className="space-y-5">
      {/* En-tête */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link
            href="/plants"
            className="mb-1 inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-foret)] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Retour aux plants
          </Link>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--color-ink)] sm:text-3xl">
            Nouveau semis
          </h1>
          <p className="mt-0.5 text-sm text-[var(--color-ink-muted)]">
            Choisis entre un semis en plateau (Easyplug, suivi individuel) ou un
            semis direct en zone de bac / seau (groupe de plants).
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          onClick={() => void chargerDonnees()}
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

      {lastResultMessage && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--color-foret)]/30 bg-[var(--color-foret-light)] px-4 py-3 text-sm text-[var(--color-foret-dark)]">
          <div className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-[var(--color-foret)]" />
            <span>{lastResultMessage}</span>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href={mode === "direct" ? "/plants?tab=groupes" : "/plants"}
            >
              <Button variant="primary" size="xs">
                Voir les {mode === "direct" ? "groupes" : "plants"}
              </Button>
            </Link>
            <Link href="/serre">
              <Button variant="secondary" size="xs">
                Voir le plan de la serre
              </Button>
            </Link>
          </div>
        </div>
      )}

      {/* Bascule Mode Plateau / Mode Direct */}
      <div
        role="tablist"
        aria-label="Mode de semis"
        className="grid grid-cols-1 gap-2.5 sm:grid-cols-2"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === "plateau"}
          onClick={() => setMode("plateau")}
          className={`flex items-start gap-3 rounded-2xl border-2 p-4 text-left transition-all ${
            mode === "plateau"
              ? "border-[var(--color-foret)] bg-[var(--color-foret-light)]/70 shadow-xs"
              : "border-[var(--color-border)] bg-white hover:border-[var(--color-foret)]/40"
          }`}
        >
          <span
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
              mode === "plateau"
                ? "bg-[var(--color-foret)] text-white"
                : "bg-[var(--color-foret-light)] text-[var(--color-foret)]"
            }`}
          >
            <Grid3X3 className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-bold text-[var(--color-ink)]">
              Semis en plateau (Easyplug)
            </p>
            <p className="mt-0.5 text-xs text-[var(--color-ink-muted)]">
              Grille interactive 6 × 4 (24 alvéoles) · 1 plant suivi par plug ·
              placement suggéré automatiquement.
            </p>
          </div>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={mode === "direct"}
          onClick={() => setMode("direct")}
          className={`flex items-start gap-3 rounded-2xl border-2 p-4 text-left transition-all ${
            mode === "direct"
              ? "border-[var(--color-foret)] bg-[var(--color-foret-light)]/70 shadow-xs"
              : "border-[var(--color-border)] bg-white hover:border-[var(--color-foret)]/40"
          }`}
        >
          <span
            className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
              mode === "direct"
                ? "bg-[var(--color-foret)] text-white"
                : "bg-[var(--color-bois-light)] text-[var(--color-bois)]"
            }`}
          >
            <Package className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <p className="text-sm font-bold text-[var(--color-ink)]">
              Semis direct (zone de bac ou seau)
            </p>
            <p className="mt-0.5 text-xs text-[var(--color-ink-muted)]">
              Directement dans l&apos;emplacement de croissance · suivi par
              groupe de plants · sans repiquage.
            </p>
          </div>
        </button>
      </div>

      {loading && varietes.length === 0 ? (
        <div className="h-72 animate-pulse rounded-2xl border border-[var(--color-border)] bg-white" />
      ) : (
        <form
          onSubmit={
            mode === "plateau" ? handleSubmitPlateau : handleSubmitDirect
          }
          className="space-y-5"
        >
          {/* Étape 1 : Variété & Lot de graines */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>1. Variété &amp; lot de graines</CardTitle>
                <CardDescription>
                  Le stock restant du lot est décrémenté automatiquement à
                  partir des semis enregistrés.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label
                    htmlFor="semis-variete"
                    className="mb-1.5 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
                  >
                    Variété *
                  </label>
                  <select
                    id="semis-variete"
                    required
                    value={varieteId}
                    onChange={(e) => setVarieteId(e.target.value)}
                    className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2.5 text-sm focus:border-[var(--color-foret)] focus:outline-none"
                  >
                    <option value="">Choisir une variété…</option>
                    {varietes.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.cultureNom} — {v.nom}
                      </option>
                    ))}
                  </select>

                  {selectedVariete && (
                    <div className="mt-2 flex flex-wrap gap-2 text-xs text-[var(--color-ink-muted)]">
                      {selectedVariete.temperatureGerminationMin !== null && (
                        <span className="rounded-md bg-[var(--color-surface)] px-2 py-0.5 ring-1 ring-[var(--color-border)]">
                          T° germ. : {selectedVariete.temperatureGerminationMin}
                          {selectedVariete.temperatureGerminationMax !== null
                            ? `–${selectedVariete.temperatureGerminationMax}`
                            : ""}{" "}
                          °C
                        </span>
                      )}
                      {selectedVariete.dureeGerminationMin !== null && (
                        <span className="rounded-md bg-[var(--color-surface)] px-2 py-0.5 ring-1 ring-[var(--color-border)]">
                          Durée germ. : {selectedVariete.dureeGerminationMin}
                          {selectedVariete.dureeGerminationMax !== null
                            ? `–${selectedVariete.dureeGerminationMax}`
                            : ""}{" "}
                          j
                        </span>
                      )}
                      {selectedVariete.eclairageGermination !== null && (
                        <span className="rounded-md bg-[var(--color-surface)] px-2 py-0.5 ring-1 ring-[var(--color-border)]">
                          Germination :{" "}
                          {selectedVariete.eclairageGermination
                            ? "lumière requise"
                            : "noir"}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="semis-lot"
                    className="mb-1.5 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
                  >
                    Lot de graines *
                  </label>
                  {lotsDeLaVariete.length === 0 ? (
                    <div className="rounded-xl border border-[var(--color-ambre)]/50 bg-[var(--color-ambre-light)] p-3 text-xs text-[#7C450B]">
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--color-ambre)]" />
                        <div>
                          <p className="font-semibold">
                            Aucun lot de graines enregistré pour cette variété.
                          </p>
                          <Link
                            href="/referentiels"
                            className="mt-1 inline-block font-semibold underline"
                          >
                            Créer un lot de graines dans Référentiels →
                          </Link>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <>
                      <select
                        id="semis-lot"
                        required
                        value={lotGrainesId}
                        onChange={(e) => setLotGrainesId(e.target.value)}
                        className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2.5 text-sm focus:border-[var(--color-foret)] focus:outline-none"
                      >
                        {lotsDeLaVariete.map((lot) => (
                          <option key={lot.id} value={lot.id}>
                            Lot #{lot.id} ·{" "}
                            {lot.origine === "achat"
                              ? lot.fournisseurNom ?? "Achat"
                              : "Production interne"}{" "}
                            ({lot.typeSemence}) — Reste : {lot.stockRestant}{" "}
                            {lot.unite}
                          </option>
                        ))}
                      </select>

                      {selectedLot && (
                        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                          <span
                            className={`rounded-full px-2.5 py-0.5 font-semibold ${
                              selectedLot.stockRestant > 0
                                ? "bg-[var(--color-pousse-light)] text-[var(--color-foret)]"
                                : "bg-red-100 text-red-800"
                            }`}
                          >
                            Stock restant : {selectedLot.stockRestant} /{" "}
                            {selectedLot.quantiteInitiale} {selectedLot.unite}
                          </span>
                          <span className="text-[var(--color-ink-muted)]">
                            {selectedLot.typeSemence}
                            {selectedLot.tauxGermination !== null
                              ? ` · Taux germ. : ${selectedLot.tauxGermination} %`
                              : ""}
                          </span>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Étape 2 : Spécifique Plateau OU Direct */}
          {mode === "plateau" ? (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              {/* Grille 6x4 interactive */}
              <Card className="lg:col-span-7">
                <CardHeader>
                  <div>
                    <CardTitle>
                      2. Choix du plateau &amp; des alvéoles (6 × 4)
                    </CardTitle>
                    <CardDescription>
                      Clique sur les alvéoles libres pour les cocher. Chaque
                      alvéole cochée crée 1 plant et consomme 1 Easyplug.
                    </CardDescription>
                  </div>
                </CardHeader>

                <CardContent className="space-y-4">
                  {/* Sélecteur P1-P8 */}
                  <div className="grid grid-cols-4 gap-2 sm:grid-cols-8">
                    {plateaux.map((plateau) => {
                      const isSelected = activePlateau?.id === plateau.id;
                      const libresCount =
                        (plateau.nbAlveolesTotal || 24) -
                        plateau.nbAlveolesOccupees;
                      return (
                        <button
                          key={plateau.id}
                          type="button"
                          onClick={() => {
                            setSelectedPlateauId(plateau.id);
                            setSelectedAlveoleIds([]);
                            setOverridePlacement(false);
                          }}
                          className={`flex flex-col items-center rounded-xl border px-2 py-2 text-center transition-all ${
                            isSelected
                              ? "border-[var(--color-foret)] bg-[var(--color-foret)] text-white shadow-xs"
                              : "border-[var(--color-border)] bg-white text-[var(--color-ink)] hover:border-[var(--color-foret)]/50"
                          }`}
                        >
                          <span className="text-sm font-bold">
                            {plateau.numero}
                          </span>
                          <span
                            className={`text-[10px] ${
                              isSelected
                                ? "text-white/85"
                                : "text-[var(--color-ink-muted)]"
                            }`}
                          >
                            {libresCount} libre{libresCount > 1 ? "s" : ""}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {activePlateau ? (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-[var(--color-ink)]">
                          Plateau {activePlateau.numero} :{" "}
                          {selectedAlveoleIds.length} alvéole(s) cochée(s) sur{" "}
                          {alveolesLibres.length} libre(s)
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          <Button
                            type="button"
                            variant="secondary"
                            size="xs"
                            onClick={selectionnerRangeeLibre}
                          >
                            + 1 rangée (6)
                          </Button>
                          <Button
                            type="button"
                            variant="secondary"
                            size="xs"
                            onClick={selectionnerToutesLibres}
                          >
                            Toutes les libres
                          </Button>
                          {selectedAlveoleIds.length > 0 && (
                            <Button
                              type="button"
                              variant="ghost"
                              size="xs"
                              onClick={() => setSelectedAlveoleIds([])}
                            >
                              Vider
                            </Button>
                          )}
                        </div>
                      </div>

                      {/* Grille 6 colonnes × 4 rangées = 24 alvéoles */}
                      <div
                        data-testid="semis-grille-plateau"
                        className="grid grid-cols-6 gap-2"
                      >
                        {alveolesOrdonnees.map((alveole) => {
                          const occupee = alveole.plantActif !== null;
                          const cochee = selectedAlveoleIds.includes(
                            alveole.id,
                          );
                          const style = occupee
                            ? STYLES_ETATS_PLANT[alveole.plantActif!.etat]
                            : STYLES_ETATS_PLANT.libre;

                          return (
                            <button
                              key={alveole.id}
                              type="button"
                              disabled={occupee}
                              aria-pressed={cochee}
                              aria-label={`Alvéole A${alveole.position} — ${
                                occupee
                                  ? `Occupée par ${alveole.plantActif!.varieteNom}`
                                  : cochee
                                    ? "Sélectionnée pour semis"
                                    : "Libre"
                              }`}
                              onClick={() => toggleAlveole(alveole)}
                              className={`relative flex min-h-[60px] flex-col items-center justify-between rounded-xl border-2 p-1.5 text-center transition-all sm:min-h-[68px] ${
                                occupee
                                  ? "cursor-not-allowed opacity-70"
                                  : cochee
                                    ? "scale-[1.02] border-[var(--color-foret)] bg-[var(--color-foret)] text-white shadow-xs"
                                    : "border-dashed border-[var(--color-border)] bg-[var(--color-surface)] text-[var(--color-ink-muted)] hover:border-[var(--color-foret)] hover:bg-[var(--color-foret-light)]/60"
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
                              <span className="flex w-full items-center justify-between text-[10px] font-bold">
                                <span>A{alveole.position}</span>
                                {cochee && (
                                  <Check
                                    className="h-3 w-3"
                                    aria-hidden="true"
                                  />
                                )}
                              </span>
                              <span className="line-clamp-2 text-[11px] font-semibold leading-tight">
                                {occupee
                                  ? abbreviateVariete(
                                      alveole.plantActif!.varieteNom,
                                    )
                                  : cochee
                                    ? "Semer"
                                    : "Libre"}
                              </span>
                              <span
                                className="h-1 w-5 rounded-full"
                                style={{
                                  backgroundColor: occupee
                                    ? style.couleur
                                    : cochee
                                      ? "#FFFFFF"
                                      : "#C9D6CE",
                                }}
                              />
                            </button>
                          );
                        })}
                      </div>
                    </>
                  ) : (
                    <EmptyState title="Aucun plateau disponible" />
                  )}
                </CardContent>
              </Card>

              {/* Paramètres du semis + Aperçu placement */}
              <div className="space-y-4 lg:col-span-5">
                <Card>
                  <CardHeader>
                    <CardTitle>3. Paramètres du semis</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="nb-graines-plug"
                          className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
                        >
                          Graines / Easyplug *
                        </label>
                        <input
                          id="nb-graines-plug"
                          type="number"
                          min={1}
                          step={1}
                          required
                          value={nbGrainesParPlug}
                          onChange={(e) => setNbGrainesParPlug(e.target.value)}
                          className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm focus:border-[var(--color-foret)] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="date-semis-plateau"
                          className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
                        >
                          Date de semis *
                        </label>
                        <input
                          id="date-semis-plateau"
                          type="date"
                          required
                          value={dateSemis}
                          onChange={(e) => setDateSemis(e.target.value)}
                          className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm focus:border-[var(--color-foret)] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label
                          htmlFor="date-cible-germ-plateau"
                          className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
                        >
                          Date cible germination
                        </label>
                        <input
                          id="date-cible-germ-plateau"
                          type="date"
                          value={dateCibleGermination}
                          onChange={(e) =>
                            setDateCibleGermination(e.target.value)
                          }
                          className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm focus:border-[var(--color-foret)] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="date-cible-rec-plateau"
                          className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
                        >
                          Date cible récolte
                        </label>
                        <input
                          id="date-cible-rec-plateau"
                          type="date"
                          value={dateCibleRecolte}
                          onChange={(e) => setDateCibleRecolte(e.target.value)}
                          className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm focus:border-[var(--color-foret)] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="rounded-xl bg-[var(--color-surface)] p-3 text-xs text-[var(--color-ink)]">
                      <p className="font-semibold">Récapitulatif consommation</p>
                      <p className="mt-1 text-[var(--color-ink-muted)]">
                        {selectedAlveoleIds.length} Easyplug(s) ·{" "}
                        {totalGrainesPlateau} graine(s) déduite(s) du lot
                        {selectedLot ? ` #${selectedLot.id}` : ""}
                      </p>
                      {selectedLot &&
                        selectedLot.unite === "graines" &&
                        totalGrainesPlateau > selectedLot.stockRestant && (
                          <p className="mt-1 font-semibold text-[#8A4F10]">
                            Attention : dépasse le stock restant estimé (
                            {selectedLot.stockRestant} graines).
                          </p>
                        )}
                    </div>
                  </CardContent>
                </Card>

                {/* Aperçu du placement suggéré */}
                {placementPreview && activePlateau && (
                  <Card>
                    <CardHeader>
                      <div>
                        <CardTitle className="flex items-center gap-1.5 text-base">
                          <Sparkles className="h-4 w-4 text-[var(--color-eau)]" />
                          Placement suggéré ({activePlateau.numero})
                        </CardTitle>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <div className="rounded-xl border border-[var(--color-eau)]/30 bg-[var(--color-eau-light)]/70 p-3 text-xs text-[#145D73]">
                        <div className="flex flex-wrap items-center gap-2 font-bold">
                          <span className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-0.5 ring-1 ring-[var(--color-eau)]/30">
                            {placementPreview.lieu === "maison" ? (
                              <Home className="h-3.5 w-3.5 text-[var(--color-bois)]" />
                            ) : (
                              <Warehouse className="h-3.5 w-3.5 text-[var(--color-foret)]" />
                            )}
                            {placementPreview.lieu === "maison"
                              ? "Maison"
                              : "Serre"}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-md bg-white px-2 py-0.5 ring-1 ring-[var(--color-eau)]/30">
                            {placementPreview.exposition === "lumière" ? (
                              <Sun className="h-3.5 w-3.5 text-[var(--color-ambre)]" />
                            ) : (
                              <Moon className="h-3.5 w-3.5 text-slate-600" />
                            )}
                            {placementPreview.exposition === "lumière"
                              ? "Lumière"
                              : "Noir"}
                          </span>
                        </div>
                        <p className="mt-1.5 leading-relaxed">
                          {placementPreview.motif}
                        </p>
                      </div>

                      <div className="space-y-2 text-xs">
                        <label className="flex items-center gap-2 font-medium text-[var(--color-ink)]">
                          <input
                            type="checkbox"
                            checked={validerPlacement}
                            onChange={(e) =>
                              setValiderPlacement(e.target.checked)
                            }
                            className="h-4 w-4 accent-[var(--color-foret)]"
                          />
                          Valider immédiatement ce placement
                        </label>

                        <label className="flex items-center gap-2 font-medium text-[var(--color-ink-muted)]">
                          <input
                            type="checkbox"
                            checked={overridePlacement}
                            onChange={(e) =>
                              setOverridePlacement(e.target.checked)
                            }
                            className="h-4 w-4 accent-[var(--color-foret)]"
                          />
                          Modifier manuellement le lieu ou l&apos;exposition
                        </label>
                      </div>

                      {overridePlacement && (
                        <div className="grid grid-cols-2 gap-2 pt-1">
                          <div>
                            <span className="mb-1 block text-[11px] font-semibold text-[var(--color-ink-muted)] uppercase">
                              Lieu
                            </span>
                            <div className="grid grid-cols-2 gap-1">
                              {LIEUX.map((l) => (
                                <button
                                  key={l}
                                  type="button"
                                  onClick={() => setOverrideLieu(l)}
                                  className={`rounded-lg border px-2 py-1.5 text-xs font-semibold capitalize ${
                                    overrideLieu === l
                                      ? "border-[var(--color-foret)] bg-[var(--color-foret)] text-white"
                                      : "border-[var(--color-border)] bg-white text-[var(--color-ink)]"
                                  }`}
                                >
                                  {l}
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
                                  onClick={() => setOverrideExpo(e)}
                                  className={`rounded-lg border px-2 py-1.5 text-xs font-semibold capitalize ${
                                    overrideExpo === e
                                      ? "border-[var(--color-foret)] bg-[var(--color-foret)] text-white"
                                      : "border-[var(--color-border)] bg-white text-[var(--color-ink)]"
                                  }`}
                                >
                                  {e}
                                </button>
                              ))}
                            </div>
                          </div>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                )}

                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  loading={submitting}
                  disabled={
                    selectedAlveoleIds.length === 0 || !varieteId || !lotGrainesId
                  }
                  icon={<Sprout className="h-5 w-5" />}
                  className="w-full"
                >
                  Enregistrer le semis en plateau ({selectedAlveoleIds.length}{" "}
                  alvéole{selectedAlveoleIds.length > 1 ? "s" : ""})
                </Button>
              </div>
            </div>
          ) : (
            /* Mode Direct (F-PL-02) */
            <Card>
              <CardHeader>
                <div>
                  <CardTitle>
                    2. Emplacement &amp; paramètres du semis direct
                  </CardTitle>
                  <CardDescription>
                    Le semis direct crée un groupe de plants dans une zone de
                    bac ou un seau.
                    {bacParamLabel
                      ? ` Pré-sélectionné sur le bac ${bacParamLabel}.`
                      : ""}
                  </CardDescription>
                </div>
              </CardHeader>
              <CardContent className="space-y-4">
                {directOptions.length === 0 ? (
                  <EmptyState
                    title="Aucune zone de bac ni seau disponible"
                    description="Crée d'abord une zone dans un bac sur le plan de la serre."
                    action={
                      <Link href="/serre">
                        <Button variant="secondary" size="sm">
                          Ouvrir le plan de la serre
                        </Button>
                      </Link>
                    }
                  />
                ) : (
                  <>
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      <div>
                        <label
                          htmlFor="direct-emplacement"
                          className="mb-1.5 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
                        >
                          Zone de bac ou seau *
                        </label>
                        <select
                          id="direct-emplacement"
                          required
                          value={directEmplacementId}
                          onChange={(e) =>
                            setDirectEmplacementId(e.target.value)
                          }
                          className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2.5 text-sm focus:border-[var(--color-foret)] focus:outline-none"
                        >
                          <option value="">Choisir un emplacement…</option>
                          <optgroup label="Zones de bac">
                            {directOptions
                              .filter((o) => o.groupe === "Zone de bac")
                              .map((o) => (
                                <option key={o.id} value={o.id}>
                                  {o.libelle}
                                  {o.nbOccupants > 0
                                    ? ` (${o.nbOccupants} occupant(s))`
                                    : " (libre)"}
                                </option>
                              ))}
                          </optgroup>
                          <optgroup label="Seaux (base des tours)">
                            {directOptions
                              .filter((o) => o.groupe === "Seau")
                              .map((o) => (
                                <option key={o.id} value={o.id}>
                                  {o.libelle}
                                  {o.nbOccupants > 0
                                    ? ` (${o.nbOccupants} occupant(s))`
                                    : " (libre)"}
                                </option>
                              ))}
                          </optgroup>
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="direct-nb-graines"
                          className="mb-1.5 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
                        >
                          Nombre approximatif de graines *
                        </label>
                        <input
                          id="direct-nb-graines"
                          type="number"
                          min={1}
                          step={1}
                          required
                          value={directNbGraines}
                          onChange={(e) => setDirectNbGraines(e.target.value)}
                          className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2.5 text-sm focus:border-[var(--color-foret)] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                      <div>
                        <label
                          htmlFor="date-semis-direct"
                          className="mb-1.5 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
                        >
                          Date de semis *
                        </label>
                        <input
                          id="date-semis-direct"
                          type="date"
                          required
                          value={dateSemis}
                          onChange={(e) => setDateSemis(e.target.value)}
                          className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2.5 text-sm focus:border-[var(--color-foret)] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="date-cible-germ-direct"
                          className="mb-1.5 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
                        >
                          Date cible germination
                        </label>
                        <input
                          id="date-cible-germ-direct"
                          type="date"
                          value={dateCibleGermination}
                          onChange={(e) =>
                            setDateCibleGermination(e.target.value)
                          }
                          className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2.5 text-sm focus:border-[var(--color-foret)] focus:outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="date-cible-rec-direct"
                          className="mb-1.5 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
                        >
                          Date cible récolte
                        </label>
                        <input
                          id="date-cible-rec-direct"
                          type="date"
                          value={dateCibleRecolte}
                          onChange={(e) => setDateCibleRecolte(e.target.value)}
                          className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2.5 text-sm focus:border-[var(--color-foret)] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--color-border)] pt-4">
                      <p className="text-xs text-[var(--color-ink-muted)]">
                        Date cible calculée :{" "}
                        {dateCibleGermination
                          ? formatDateFr(dateCibleGermination)
                          : "non renseignée"}
                      </p>
                      <Button
                        type="submit"
                        variant="primary"
                        size="lg"
                        loading={submitting}
                        disabled={
                          !varieteId || !lotGrainesId || !directEmplacementId
                        }
                        icon={<Sprout className="h-5 w-5" />}
                      >
                        Enregistrer le semis direct
                      </Button>
                    </div>
                  </>
                )}
              </CardContent>
            </Card>
          )}
        </form>
      )}
    </div>
  );
}

export default function SemisPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-4">
          <div className="h-12 w-56 animate-pulse rounded-xl bg-white" />
          <div className="h-72 animate-pulse rounded-2xl border border-[var(--color-border)] bg-white" />
        </div>
      }
    >
      <SemisPageContent />
    </Suspense>
  );
}
