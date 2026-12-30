"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Droplets,
  Fish,
  FlaskConical,
  Gauge,
  History,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Thermometer,
  Trash2,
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
  formatDateFr,
  todayIsoClient,
  useToast,
} from "@/components/ui";
import {
  PARAMETRES_EAU,
  TYPES_TEST_EAU,
  type ParametreEau,
  type TypeTestEau,
} from "@/db/schema/00-enums";
import { DOSES_INDICATIVES_SELS_MINERAUX } from "@/shared/domain/constants";

type ConformiteMesure = "conforme" | "hors_cible_bas" | "hors_cible_haut";

interface ValeurCibleEauItem {
  id: number;
  parametre: ParametreEau;
  valeurMin: number | null;
  valeurMax: number | null;
  unite: string | null;
}

interface MesureEauItem {
  id: number;
  date: string;
  parametre: ParametreEau;
  valeur: number;
  typeTest: TypeTestEau;
  cible: ValeurCibleEauItem | null;
  conformite: ConformiteMesure | null;
  horsCible: boolean;
}

interface ReglageDistributeurItem {
  id: number;
  date: string;
  valeur: number;
}

interface DistributionAlimentationItem {
  id: number;
  date: string;
  quantiteChargee: number;
  quantiteDistribuee: number | null;
  reglageId: number | null;
  reglage: ReglageDistributeurItem | null;
}

interface ApportSelsItem {
  id: number;
  date: string;
  quantiteK: number;
  quantiteMg: number;
  quantiteFe: number;
}

interface MaintenanceSynthese {
  mesuresEau: MesureEauItem[];
  derniersRelevesParParametre: Record<ParametreEau, MesureEauItem | null>;
  ciblesEau: ValeurCibleEauItem[];
  distributions: DistributionAlimentationItem[];
  reglages: ReglageDistributeurItem[];
  reglageCourant: ReglageDistributeurItem | null;
  apportsSels: ApportSelsItem[];
}

interface CibleFormState {
  valeurMin: string;
  valeurMax: string;
  unite: string;
}

const PARAMETRE_META: Record<
  ParametreEau,
  { label: string; sousTitre: string; uniteDefaut: string; step: string }
> = {
  NO3: {
    label: "NO3",
    sousTitre: "Nitrates",
    uniteDefaut: "mg/L",
    step: "1",
  },
  pH: {
    label: "pH",
    sousTitre: "Acidité",
    uniteDefaut: "",
    step: "0.1",
  },
  température: {
    label: "Température",
    sousTitre: "Bassin 800 L",
    uniteDefaut: "°C",
    step: "0.1",
  },
  KH: {
    label: "KH",
    sousTitre: "Dureté carbonatée",
    uniteDefaut: "°dKH",
    step: "0.5",
  },
  NO2: {
    label: "NO2",
    sousTitre: "Nitrites",
    uniteDefaut: "mg/L",
    step: "0.05",
  },
};

const TYPE_TEST_LABELS: Record<TypeTestEau, string> = {
  bandelette: "Bandelette",
  goutte: "Goutte",
  numérique: "Numérique",
};

function formaterCible(cible: ValeurCibleEauItem | null): string {
  if (!cible) return "Cible non définie";
  const unite = cible.unite ? ` ${cible.unite}` : "";
  if (cible.valeurMin !== null && cible.valeurMax !== null) {
    return `${cible.valeurMin} – ${cible.valeurMax}${unite}`;
  }
  if (cible.valeurMin !== null) {
    return `≥ ${cible.valeurMin}${unite}`;
  }
  if (cible.valeurMax !== null) {
    return `≤ ${cible.valeurMax}${unite}`;
  }
  return "Cible non définie";
}

function WaterSparkline({
  mesures,
  cible,
  parametre,
}: {
  mesures: MesureEauItem[];
  cible: ValeurCibleEauItem | null;
  parametre: ParametreEau;
}) {
  // Ordre chronologique croissant (max 12 derniers points)
  const serie = useMemo(
    () => [...mesures].slice(0, 12).reverse(),
    [mesures],
  );

  if (serie.length === 0) {
    return (
      <div className="flex h-16 items-center justify-center rounded-xl border border-dashed border-[var(--color-border)] bg-[var(--color-surface)]/70 text-[11px] text-[var(--color-ink-muted)]">
        Pas encore d&apos;historique
      </div>
    );
  }

  const width = 200;
  const height = 60;
  const padX = 10;
  const padY = 8;

  const valeurs: number[] = serie.map((m) => m.valeur);
  if (cible?.valeurMin !== null && cible?.valeurMin !== undefined) {
    valeurs.push(cible.valeurMin);
  }
  if (cible?.valeurMax !== null && cible?.valeurMax !== undefined) {
    valeurs.push(cible.valeurMax);
  }

  const minVal = Math.min(...valeurs);
  const maxVal = Math.max(...valeurs);
  const span = maxVal - minVal === 0 ? Math.max(Math.abs(maxVal) * 0.2, 1) : maxVal - minVal;
  const yMin = minVal - span * 0.15;
  const yMax = maxVal + span * 0.15;

  const mapX = (index: number) => {
    if (serie.length === 1) return width / 2;
    return padX + (index / (serie.length - 1)) * (width - padX * 2);
  };
  const mapY = (val: number) =>
    height - padY - ((val - yMin) / (yMax - yMin)) * (height - padY * 2);

  const pointsAttr = serie
    .map((m, idx) => `${mapX(idx).toFixed(1)},${mapY(m.valeur).toFixed(1)}`)
    .join(" ");

  const hasBand =
    cible !== null && (cible.valeurMin !== null || cible.valeurMax !== null);
  const bandTopVal = cible?.valeurMax ?? yMax;
  const bandBottomVal = cible?.valeurMin ?? yMin;
  const bandY = Math.max(padY, mapY(bandTopVal));
  const bandBottomY = Math.min(height - padY, mapY(bandBottomVal));
  const bandHeight = Math.max(0, bandBottomY - bandY);

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      className="h-16 w-full overflow-visible rounded-xl bg-[var(--color-surface)]/80"
      role="img"
      aria-label={`Évolution des mesures de ${parametre}`}
    >
      {hasBand && bandHeight > 0 && (
        <rect
          x={padX / 2}
          y={bandY}
          width={width - padX}
          height={bandHeight}
          rx={4}
          fill="#52A447"
          fillOpacity={0.14}
        />
      )}
      {serie.length > 1 && (
        <polyline
          fill="none"
          stroke="#1E88A8"
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
          points={pointsAttr}
        />
      )}
      {serie.map((m, idx) => {
        const cx = mapX(idx);
        const cy = mapY(m.valeur);
        const fill = m.horsCible
          ? "#DC2626"
          : m.conformite === "conforme"
            ? "#1F5E3B"
            : "#1E88A8";
        return (
          <circle
            key={m.id}
            cx={cx}
            cy={cy}
            r={idx === serie.length - 1 ? 3.8 : 2.6}
            fill={fill}
            stroke="#FFFFFF"
            strokeWidth={1.2}
          >
            <title>
              {`${formatDateFr(m.date)} : ${m.valeur}${cible?.unite ? ` ${cible.unite}` : ""} (${TYPE_TEST_LABELS[m.typeTest]})`}
            </title>
          </circle>
        );
      })}
    </svg>
  );
}

export default function MaintenanceAquaponiquePage() {
  const toast = useToast();

  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [data, setData] = useState<MaintenanceSynthese | null>(null);

  // Formulaire Mesure d'eau (F-TA-08)
  const [eauDate, setEauDate] = useState(todayIsoClient());
  const [eauParametre, setEauParametre] = useState<ParametreEau>("pH");
  const [eauValeur, setEauValeur] = useState("");
  const [eauTypeTest, setEauTypeTest] = useState<TypeTestEau>("goutte");
  const [eauSaving, setEauSaving] = useState(false);
  const [filtreHistoriqueEau, setFiltreHistoriqueEau] = useState<
    ParametreEau | "tous"
  >("tous");

  // Formulaire Apport sels minéraux (F-TA-07)
  const [selsDate, setSelsDate] = useState(todayIsoClient());
  const [selsK, setSelsK] = useState(
    String(DOSES_INDICATIVES_SELS_MINERAUX.quantite_k),
  );
  const [selsMg, setSelsMg] = useState(
    String(DOSES_INDICATIVES_SELS_MINERAUX.quantite_mg),
  );
  const [selsFe, setSelsFe] = useState(
    String(DOSES_INDICATIVES_SELS_MINERAUX.quantite_fe),
  );
  const [selsSaving, setSelsSaving] = useState(false);

  // Formulaire Réglage distributeur (F-TA-06)
  const [reglageDate, setReglageDate] = useState(todayIsoClient());
  const [reglageValeur, setReglageValeur] = useState("");
  const [reglageSaving, setReglageSaving] = useState(false);

  // Formulaire Distribution alimentation (F-TA-05)
  const [distDate, setDistDate] = useState(todayIsoClient());
  const [distChargee, setDistChargee] = useState("");
  const [distDistribuee, setDistDistribuee] = useState("");
  const [distSaving, setDistSaving] = useState(false);

  // Édition des cibles d'eau (F-TA-10)
  const [ciblesForms, setCiblesForms] = useState<
    Record<ParametreEau, CibleFormState>
  >({
    NO3: { valeurMin: "", valeurMax: "", unite: "mg/L" },
    pH: { valeurMin: "", valeurMax: "", unite: "" },
    température: { valeurMin: "", valeurMax: "", unite: "°C" },
    KH: { valeurMin: "", valeurMax: "", unite: "°dKH" },
    NO2: { valeurMin: "", valeurMax: "", unite: "mg/L" },
  });
  const [savingCibleParam, setSavingCibleParam] = useState<ParametreEau | null>(
    null,
  );

  const chargerMaintenance = useCallback(async () => {
    setLoading(true);
    setErrorMessage(null);
    try {
      const synthese = await apiFetch<MaintenanceSynthese>(
        "/api/maintenance?limit=120",
      );
      setData(synthese);

      const cibleMap = new Map(
        synthese.ciblesEau.map((c) => [c.parametre, c]),
      );
      const nextForms = {} as Record<ParametreEau, CibleFormState>;
      for (const param of PARAMETRES_EAU) {
        const c = cibleMap.get(param);
        nextForms[param] = {
          valeurMin: c?.valeurMin !== null && c?.valeurMin !== undefined ? String(c.valeurMin) : "",
          valeurMax: c?.valeurMax !== null && c?.valeurMax !== undefined ? String(c.valeurMax) : "",
          unite: c?.unite ?? PARAMETRE_META[param].uniteDefaut,
        };
      }
      setCiblesForms(nextForms);
    } catch (err) {
      setErrorMessage(
        err instanceof ApiError
          ? err.message
          : "Impossible de charger le carnet aquaponique.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void chargerMaintenance();
  }, [chargerMaintenance]);

  const cibleByParam = useMemo(() => {
    const map = new Map<ParametreEau, ValeurCibleEauItem>();
    for (const c of data?.ciblesEau ?? []) {
      map.set(c.parametre, c);
    }
    return map;
  }, [data]);

  const mesuresParParam = useMemo(() => {
    const grouped: Record<ParametreEau, MesureEauItem[]> = {
      NO3: [],
      pH: [],
      température: [],
      KH: [],
      NO2: [],
    };
    for (const m of data?.mesuresEau ?? []) {
      grouped[m.parametre].push(m);
    }
    return grouped;
  }, [data]);

  const mesuresHistorique = useMemo(() => {
    const all = data?.mesuresEau ?? [];
    if (filtreHistoriqueEau === "tous") return all.slice(0, 25);
    return all
      .filter((m) => m.parametre === filtreHistoriqueEau)
      .slice(0, 25);
  }, [data, filtreHistoriqueEau]);

  const handleEnregistrerMesure = async (event: React.FormEvent) => {
    event.preventDefault();
    if (eauValeur.trim() === "") return;

    setEauSaving(true);
    try {
      const created = await apiFetch<MesureEauItem>("/api/maintenance/eau", {
        method: "POST",
        body: JSON.stringify({
          date: eauDate,
          parametre: eauParametre,
          valeur: Number(eauValeur),
          typeTest: eauTypeTest,
        }),
      });
      setEauValeur("");
      if (created.horsCible) {
        toast.warning(
          `Mesure ${created.parametre} enregistrée (${created.valeur}) : valeur hors cible !`,
        );
      } else {
        toast.success(
          `Mesure ${created.parametre} enregistrée (${created.valeur}).`,
        );
      }
      await chargerMaintenance();
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Impossible d'enregistrer la mesure d'eau.",
      );
    } finally {
      setEauSaving(false);
    }
  };

  const handleEnregistrerSels = async (event: React.FormEvent) => {
    event.preventDefault();
    setSelsSaving(true);
    try {
      await apiFetch<ApportSelsItem>("/api/maintenance/sels", {
        method: "POST",
        body: JSON.stringify({
          date: selsDate,
          quantiteK: Number(selsK),
          quantiteMg: Number(selsMg),
          quantiteFe: Number(selsFe),
        }),
      });
      toast.success(
        `Apport de sels enregistré (K ${selsK} g · Mg ${selsMg} g · Fe ${selsFe} g).`,
      );
      await chargerMaintenance();
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Impossible d'enregistrer l'apport de sels minéraux.",
      );
    } finally {
      setSelsSaving(false);
    }
  };

  const handleEnregistrerReglage = async (event: React.FormEvent) => {
    event.preventDefault();
    if (reglageValeur.trim() === "") return;
    setReglageSaving(true);
    try {
      const created = await apiFetch<ReglageDistributeurItem>(
        "/api/maintenance/reglages",
        {
          method: "POST",
          body: JSON.stringify({
            date: reglageDate,
            valeur: Number(reglageValeur),
          }),
        },
      );
      setReglageValeur("");
      toast.success(
        `Nouveau réglage du distributeur enregistré : ${created.valeur} g.`,
      );
      await chargerMaintenance();
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Impossible d'enregistrer ce réglage.",
      );
    } finally {
      setReglageSaving(false);
    }
  };

  const handleEnregistrerDistribution = async (event: React.FormEvent) => {
    event.preventDefault();
    if (distChargee.trim() === "") return;
    setDistSaving(true);
    try {
      await apiFetch<DistributionAlimentationItem>(
        "/api/maintenance/alimentation",
        {
          method: "POST",
          body: JSON.stringify({
            date: distDate,
            quantiteChargee: Number(distChargee),
            quantiteDistribuee:
              distDistribuee.trim() !== "" ? Number(distDistribuee) : null,
          }),
        },
      );
      setDistChargee("");
      setDistDistribuee("");
      toast.success("Distribution d'alimentation enregistrée.");
      await chargerMaintenance();
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Impossible d'enregistrer la distribution.",
      );
    } finally {
      setDistSaving(false);
    }
  };

  const handleSauvegarderCible = async (param: ParametreEau) => {
    const form = ciblesForms[param];
    const minVal = form.valeurMin.trim() !== "" ? Number(form.valeurMin) : null;
    const maxVal = form.valeurMax.trim() !== "" ? Number(form.valeurMax) : null;
    if (minVal === null && maxVal === null) {
      toast.error("Indiquez au moins une borne (minimum ou maximum).");
      return;
    }
    setSavingCibleParam(param);
    try {
      await apiFetch<ValeurCibleEauItem>("/api/maintenance/cibles-eau", {
        method: "PUT",
        body: JSON.stringify({
          parametre: param,
          valeurMin: minVal,
          valeurMax: maxVal,
          unite: form.unite.trim() || null,
        }),
      });
      toast.success(`Valeur cible mise à jour pour ${PARAMETRE_META[param].label}.`);
      await chargerMaintenance();
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Impossible de mettre à jour cette valeur cible.",
      );
    } finally {
      setSavingCibleParam(null);
    }
  };

  const handleSupprimerCible = async (param: ParametreEau) => {
    if (
      !window.confirm(
        `Supprimer la valeur cible configurée pour ${PARAMETRE_META[param].label} ?`,
      )
    ) {
      return;
    }
    setSavingCibleParam(param);
    try {
      await apiFetch(
        `/api/maintenance/cibles-eau?parametre=${encodeURIComponent(param)}`,
        { method: "DELETE" },
      );
      toast.info(`Valeur cible supprimée pour ${PARAMETRE_META[param].label}.`);
      await chargerMaintenance();
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Impossible de supprimer cette valeur cible.",
      );
    } finally {
      setSavingCibleParam(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* En-tête */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Link
            href="/taches"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--color-foret)] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Retour aux tâches &amp; rappels</span>
          </Link>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-[var(--color-ink)] sm:text-3xl">
            Carnet Aquaponique
          </h1>
          <p className="mt-0.5 text-sm text-[var(--color-ink-muted)]">
            Bassin 800 L · Qualité de l&apos;eau, apports de sels minéraux et
            distributeur automatique.
          </p>
        </div>

        <Button
          variant="secondary"
          size="sm"
          icon={<RefreshCw className="h-4 w-4" />}
          onClick={() => void chargerMaintenance()}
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

      {/* SECTION 1 : Les 5 paramètres d'eau + Formulaire rapide Mesure d'eau */}
      <section aria-labelledby="section-eau" className="space-y-4">
        <div className="flex items-center gap-2">
          <Droplets className="h-5 w-5 text-[var(--color-eau)]" />
          <h2
            id="section-eau"
            className="text-lg font-bold text-[var(--color-ink)]"
          >
            Paramètres d&apos;eau du bassin (5 indicateurs)
          </h2>
        </div>

        {/* 5 cartes des paramètres */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {PARAMETRES_EAU.map((param) => {
            const meta = PARAMETRE_META[param];
            const dernier = data?.derniersRelevesParParametre[param] ?? null;
            const cible = cibleByParam.get(param) ?? null;
            const serie = mesuresParParam[param];
            const unite = cible?.unite ?? meta.uniteDefaut;
            const selected = eauParametre === param;

            return (
              <Card
                key={param}
                padding="sm"
                className={`flex flex-col justify-between transition-all ${
                  dernier?.horsCible
                    ? "border-red-300 bg-red-50/35"
                    : selected
                      ? "border-[var(--color-eau)] ring-2 ring-[var(--color-eau)]/20"
                      : ""
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setEauParametre(param)}
                      className="text-left group"
                      title={`Sélectionner ${meta.label} dans le formulaire de mesure`}
                    >
                      <span className="flex items-center gap-1.5 text-sm font-bold text-[var(--color-ink)] group-hover:text-[var(--color-eau)]">
                        {param === "température" ? (
                          <Thermometer className="h-4 w-4 text-[var(--color-eau)]" />
                        ) : (
                          <Droplets className="h-4 w-4 text-[var(--color-eau)]" />
                        )}
                        {meta.label}
                      </span>
                      <span className="block text-[11px] text-[var(--color-ink-muted)]">
                        {meta.sousTitre}
                      </span>
                    </button>

                    {/* Badge vert / rouge */}
                    {dernier ? (
                      dernier.horsCible ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-700">
                          <AlertTriangle className="h-3 w-3" />
                          {dernier.conformite === "hors_cible_bas"
                            ? "Bas"
                            : "Haut"}
                        </span>
                      ) : dernier.conformite === "conforme" ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-pousse-light)] px-2 py-0.5 text-[11px] font-bold text-[var(--color-foret)]">
                          <CheckCircle2 className="h-3 w-3" />
                          OK
                        </span>
                      ) : (
                        <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-medium text-gray-600">
                          Mesuré
                        </span>
                      )
                    ) : (
                      <span className="rounded-full bg-[var(--color-surface)] px-2 py-0.5 text-[11px] font-medium text-[var(--color-ink-muted)]">
                        —
                      </span>
                    )}
                  </div>

                  {/* Valeur actuelle */}
                  <div>
                    <p className="text-2xl font-bold tracking-tight text-[var(--color-ink)]">
                      {dernier ? (
                        <>
                          {dernier.valeur}
                          {unite && (
                            <span className="ml-1 text-xs font-semibold text-[var(--color-ink-muted)]">
                              {unite}
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="text-base font-medium text-[var(--color-ink-muted)]">
                          Aucune mesure
                        </span>
                      )}
                    </p>
                    <p className="text-[11px] text-[var(--color-ink-muted)]">
                      Cible : <strong className="text-[var(--color-ink)]">{formaterCible(cible)}</strong>
                    </p>
                    {dernier && (
                      <p className="text-[11px] text-[var(--color-ink-muted)]">
                        {formatDateFr(dernier.date)} ·{" "}
                        {TYPE_TEST_LABELS[dernier.typeTest]}
                      </p>
                    )}
                  </div>
                </div>

                {/* Mini-courbe SVG */}
                <div className="mt-3">
                  <WaterSparkline
                    mesures={serie}
                    cible={cible}
                    parametre={param}
                  />
                </div>
              </Card>
            );
          })}
        </div>

        {/* Formulaire rapide Mesure d'eau (F-TA-08) + Historique */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <Card className="lg:col-span-5">
            <CardHeader>
              <div>
                <CardTitle>Enregistrer une mesure d&apos;eau</CardTitle>
                <CardDescription>
                  Saisie terrain rapide avec contrôle automatique par rapport à
                  la cible.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={(e) => void handleEnregistrerMesure(e)}
                className="space-y-3.5"
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                      Date *
                    </label>
                    <input
                      type="date"
                      value={eauDate}
                      onChange={(e) => setEauDate(e.target.value)}
                      required
                      className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-eau)] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                      Paramètre *
                    </label>
                    <select
                      value={eauParametre}
                      onChange={(e) =>
                        setEauParametre(e.target.value as ParametreEau)
                      }
                      className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-eau)] focus:outline-none"
                    >
                      {PARAMETRES_EAU.map((p) => (
                        <option key={p} value={p}>
                          {PARAMETRE_META[p].label} ({PARAMETRE_META[p].sousTitre})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                    Valeur mesurée *{" "}
                    <span className="font-normal text-[var(--color-ink-muted)]">
                      (
                      {cibleByParam.get(eauParametre)?.unite ??
                        (PARAMETRE_META[eauParametre].uniteDefaut || "sans unité")}
                      )
                    </span>
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={eauValeur}
                    onChange={(e) => setEauValeur(e.target.value)}
                    placeholder={`Cible : ${formaterCible(cibleByParam.get(eauParametre) ?? null)}`}
                    required
                    className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2.5 text-sm text-[var(--color-ink)] focus:border-[var(--color-eau)] focus:outline-none"
                  />
                </div>

                <div>
                  <span className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                    Type de test *
                  </span>
                  <div className="grid grid-cols-3 gap-2">
                    {TYPES_TEST_EAU.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setEauTypeTest(t)}
                        className={`rounded-xl border px-2.5 py-2 text-xs font-semibold transition-colors ${
                          eauTypeTest === t
                            ? "border-[var(--color-eau)] bg-[var(--color-eau-light)] text-[#145D73]"
                            : "border-[var(--color-border)] bg-white text-[var(--color-ink-muted)] hover:bg-[var(--color-surface)]"
                        }`}
                      >
                        {TYPE_TEST_LABELS[t]}
                      </button>
                    ))}
                  </div>
                </div>

                <Button
                  type="submit"
                  variant="water"
                  className="w-full"
                  icon={<Plus className="h-4 w-4" />}
                  loading={eauSaving}
                >
                  Enregistrer la mesure
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-7">
            <CardHeader>
              <div>
                <CardTitle>Dernières mesures d&apos;eau</CardTitle>
                <CardDescription>
                  Historique récent avec évaluation par rapport aux cibles.
                </CardDescription>
              </div>
              <select
                aria-label="Filtrer l'historique des mesures par paramètre"
                value={filtreHistoriqueEau}
                onChange={(e) =>
                  setFiltreHistoriqueEau(
                    e.target.value as ParametreEau | "tous",
                  )
                }
                className="rounded-xl border border-[var(--color-border)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--color-ink)] focus:border-[var(--color-eau)] focus:outline-none"
              >
                <option value="tous">Tous les paramètres</option>
                {PARAMETRES_EAU.map((p) => (
                  <option key={p} value={p}>
                    {PARAMETRE_META[p].label}
                  </option>
                ))}
              </select>
            </CardHeader>
            <CardContent>
              {mesuresHistorique.length === 0 ? (
                <EmptyState
                  title="Aucune mesure enregistrée"
                  description="Saisissez votre premier relevé d'eau dans le formulaire ci-contre."
                  icon={<Droplets className="h-5 w-5" />}
                />
              ) : (
                <div className="max-h-72 overflow-y-auto rounded-xl border border-[var(--color-border)]">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead className="sticky top-0 bg-[var(--color-surface)] text-[11px] uppercase tracking-wide text-[var(--color-ink-muted)]">
                      <tr>
                        <th className="px-3 py-2 font-semibold">Date</th>
                        <th className="px-3 py-2 font-semibold">Paramètre</th>
                        <th className="px-3 py-2 font-semibold">Valeur</th>
                        <th className="px-3 py-2 font-semibold">Test</th>
                        <th className="px-3 py-2 font-semibold">État</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--color-border)] bg-white">
                      {mesuresHistorique.map((m) => (
                        <tr key={m.id}>
                          <td className="whitespace-nowrap px-3 py-2 text-[var(--color-ink-muted)]">
                            {formatDateFr(m.date)}
                          </td>
                          <td className="px-3 py-2 font-semibold text-[var(--color-ink)]">
                            {PARAMETRE_META[m.parametre].label}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 font-semibold text-[var(--color-ink)]">
                            {m.valeur}
                            {m.cible?.unite ? ` ${m.cible.unite}` : ""}
                          </td>
                          <td className="px-3 py-2 text-[var(--color-ink-muted)]">
                            {TYPE_TEST_LABELS[m.typeTest]}
                          </td>
                          <td className="px-3 py-2">
                            {m.horsCible ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-700">
                                {m.conformite === "hors_cible_bas"
                                  ? "Trop bas"
                                  : "Trop haut"}
                              </span>
                            ) : m.conformite === "conforme" ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-pousse-light)] px-2 py-0.5 text-[11px] font-semibold text-[var(--color-foret)]">
                                Conforme
                              </span>
                            ) : (
                              <span className="text-[11px] text-[var(--color-ink-muted)]">
                                —
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </section>

      {/* SECTION 2 : Sels minéraux (F-TA-07) */}
      <section aria-labelledby="section-sels" className="space-y-4">
        <div className="flex items-center gap-2">
          <FlaskConical className="h-5 w-5 text-[var(--color-eau)]" />
          <h2
            id="section-sels"
            className="text-lg font-bold text-[var(--color-ink)]"
          >
            Apports de sels minéraux (K · Mg · Fe)
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <Card className="lg:col-span-5">
            <CardHeader>
              <div>
                <CardTitle>Enregistrer un apport de sels</CardTitle>
                <CardDescription>
                  Doses indicatives bassin 800 L : K 50 g · Mg 50 g · Fe 2 g
                  (toutes les 2 sem. de mars à oct., toutes les 4 sem. d&apos;oct.
                  à mars).
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              <form
                onSubmit={(e) => void handleEnregistrerSels(e)}
                className="space-y-3.5"
              >
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                    Date de l&apos;apport *
                  </label>
                  <input
                    type="date"
                    value={selsDate}
                    onChange={(e) => setSelsDate(e.target.value)}
                    required
                    className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-eau)] focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                      Potassium K (g)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={selsK}
                      onChange={(e) => setSelsK(e.target.value)}
                      required
                      className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm font-semibold text-[var(--color-ink)] focus:border-[var(--color-eau)] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                      Magnésium Mg (g)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={selsMg}
                      onChange={(e) => setSelsMg(e.target.value)}
                      required
                      className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm font-semibold text-[var(--color-ink)] focus:border-[var(--color-eau)] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                      Fer Fe (g)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={selsFe}
                      onChange={(e) => setSelsFe(e.target.value)}
                      required
                      className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm font-semibold text-[var(--color-ink)] focus:border-[var(--color-eau)] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    icon={<RotateCcw className="h-3.5 w-3.5" />}
                    onClick={() => {
                      setSelsK(
                        String(DOSES_INDICATIVES_SELS_MINERAUX.quantite_k),
                      );
                      setSelsMg(
                        String(DOSES_INDICATIVES_SELS_MINERAUX.quantite_mg),
                      );
                      setSelsFe(
                        String(DOSES_INDICATIVES_SELS_MINERAUX.quantite_fe),
                      );
                    }}
                  >
                    Doses indicatives 800 L
                  </Button>
                  <Button
                    type="submit"
                    variant="water"
                    icon={<Plus className="h-4 w-4" />}
                    loading={selsSaving}
                  >
                    Enregistrer l&apos;apport
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-7">
            <CardHeader>
              <div>
                <CardTitle>Historique des apports de sels minéraux</CardTitle>
                <CardDescription>
                  Suivi chronologique des compléments K, Mg et Fe.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent>
              {(data?.apportsSels ?? []).length === 0 ? (
                <EmptyState
                  title="Aucun apport de sels enregistré"
                  description="Les apports de sulfate de potassium, magnésium et chélate de fer apparaîtront ici."
                  icon={<FlaskConical className="h-5 w-5" />}
                />
              ) : (
                <div className="max-h-64 overflow-y-auto rounded-xl border border-[var(--color-border)]">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead className="sticky top-0 bg-[var(--color-surface)] text-[11px] uppercase tracking-wide text-[var(--color-ink-muted)]">
                      <tr>
                        <th className="px-3 py-2 font-semibold">Date</th>
                        <th className="px-3 py-2 font-semibold">Potassium (K)</th>
                        <th className="px-3 py-2 font-semibold">Magnésium (Mg)</th>
                        <th className="px-3 py-2 font-semibold">Fer (Fe)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--color-border)] bg-white">
                      {(data?.apportsSels ?? []).map((apport) => (
                        <tr key={apport.id}>
                          <td className="px-3 py-2 text-[var(--color-ink-muted)]">
                            {formatDateFr(apport.date)}
                          </td>
                          <td className="px-3 py-2 font-semibold text-[var(--color-ink)]">
                            {apport.quantiteK} g
                          </td>
                          <td className="px-3 py-2 font-semibold text-[var(--color-ink)]">
                            {apport.quantiteMg} g
                          </td>
                          <td className="px-3 py-2 font-semibold text-[var(--color-ink)]">
                            {apport.quantiteFe} g
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </section>

      {/* SECTION 3 : Distributeur automatique (F-TA-05 & F-TA-06) */}
      <section aria-labelledby="section-distributeur" className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Fish className="h-5 w-5 text-[var(--color-bois)]" />
            <h2
              id="section-distributeur"
              className="text-lg font-bold text-[var(--color-ink)]"
            >
              Distributeur automatique d&apos;alimentation
            </h2>
          </div>

          {/* Réglage courant en exergue */}
          <div className="inline-flex items-center gap-2.5 rounded-xl border border-[var(--color-bois)]/45 bg-[var(--color-bois-light)] px-3.5 py-2 text-xs sm:text-sm">
            <Gauge className="h-4 w-4 text-[#8B5E34]" />
            <span className="font-medium text-[#6B4423]">Réglage courant :</span>
            {data?.reglageCourant ? (
              <span className="font-bold text-[var(--color-ink)]">
                {data.reglageCourant.valeur} g{" "}
                <span className="font-normal text-[var(--color-ink-muted)]">
                  (depuis le {formatDateFr(data.reglageCourant.date)})
                </span>
              </span>
            ) : (
              <span className="font-semibold text-[var(--color-ink-muted)]">
                Aucun réglage enregistré
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Formulaire Nouveau réglage (F-TA-06) */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Nouveau réglage du distributeur</CardTitle>
                <CardDescription>
                  Enregistrez chaque modification de la dose réglée sur le
                  distributeur automatique.
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <form
                onSubmit={(e) => void handleEnregistrerReglage(e)}
                className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:items-end"
              >
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                    Date *
                  </label>
                  <input
                    type="date"
                    value={reglageDate}
                    onChange={(e) => setReglageDate(e.target.value)}
                    required
                    className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                    Dose réglée (g) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={reglageValeur}
                    onChange={(e) => setReglageValeur(e.target.value)}
                    placeholder="Ex. 35"
                    required
                    className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
                  />
                </div>
                <Button
                  type="submit"
                  variant="primary"
                  loading={reglageSaving}
                  icon={<Save className="h-4 w-4" />}
                >
                  Enregistrer
                </Button>
              </form>

              <div className="space-y-2">
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--color-ink-muted)]">
                  <History className="h-3.5 w-3.5" />
                  Historique des réglages
                </p>
                {(data?.reglages ?? []).length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[var(--color-border)] px-3 py-4 text-center text-xs text-[var(--color-ink-muted)]">
                    Aucun réglage enregistré.
                  </p>
                ) : (
                  <ul className="max-h-44 divide-y divide-[var(--color-border)] overflow-y-auto rounded-xl border border-[var(--color-border)] bg-white">
                    {(data?.reglages ?? []).map((reg, idx) => (
                      <li
                        key={reg.id}
                        className="flex items-center justify-between px-3 py-2 text-xs sm:text-sm"
                      >
                        <span className="text-[var(--color-ink-muted)]">
                          {formatDateFr(reg.date)}
                        </span>
                        <span className="flex items-center gap-2 font-semibold text-[var(--color-ink)]">
                          {reg.valeur} g
                          {idx === 0 && (
                            <span className="rounded-full bg-[var(--color-foret-light)] px-2 py-0.5 text-[10px] font-bold text-[var(--color-foret)]">
                              Actuel
                            </span>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Formulaire Chargement / Distribution (F-TA-05) */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Chargement &amp; distribution d&apos;alimentation</CardTitle>
                <CardDescription>
                  Suivez les quantités chargées et distribuées (rattachées
                  automatiquement au réglage courant).
                </CardDescription>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <form
                onSubmit={(e) => void handleEnregistrerDistribution(e)}
                className="space-y-3"
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                      Date *
                    </label>
                    <input
                      type="date"
                      value={distDate}
                      onChange={(e) => setDistDate(e.target.value)}
                      required
                      className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                      Chargée (g) *
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={distChargee}
                      onChange={(e) => setDistChargee(e.target.value)}
                      placeholder="Ex. 500"
                      required
                      className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-[var(--color-ink)]">
                      Distribuée (g)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={distDistribuee}
                      onChange={(e) => setDistDistribuee(e.target.value)}
                      placeholder="Optionnel"
                      className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
                    />
                  </div>
                </div>

                <Button
                  type="submit"
                  variant="amber"
                  className="w-full sm:w-auto"
                  loading={distSaving}
                  icon={<Plus className="h-4 w-4" />}
                >
                  Enregistrer le chargement
                </Button>
              </form>

              <div className="space-y-2">
                <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--color-ink-muted)]">
                  <History className="h-3.5 w-3.5" />
                  Historique des distributions
                </p>
                {(data?.distributions ?? []).length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[var(--color-border)] px-3 py-4 text-center text-xs text-[var(--color-ink-muted)]">
                    Aucune distribution enregistrée.
                  </p>
                ) : (
                  <div className="max-h-44 overflow-y-auto rounded-xl border border-[var(--color-border)]">
                    <table className="w-full text-left text-xs sm:text-sm">
                      <thead className="sticky top-0 bg-[var(--color-surface)] text-[11px] uppercase tracking-wide text-[var(--color-ink-muted)]">
                        <tr>
                          <th className="px-3 py-2 font-semibold">Date</th>
                          <th className="px-3 py-2 font-semibold">Chargée</th>
                          <th className="px-3 py-2 font-semibold">Distribuée</th>
                          <th className="px-3 py-2 font-semibold">Réglage</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--color-border)] bg-white">
                        {(data?.distributions ?? []).map((d) => (
                          <tr key={d.id}>
                            <td className="px-3 py-2 text-[var(--color-ink-muted)]">
                              {formatDateFr(d.date)}
                            </td>
                            <td className="px-3 py-2 font-semibold text-[var(--color-ink)]">
                              {d.quantiteChargee} g
                            </td>
                            <td className="px-3 py-2 text-[var(--color-ink)]">
                              {d.quantiteDistribuee !== null
                                ? `${d.quantiteDistribuee} g`
                                : "—"}
                            </td>
                            <td className="px-3 py-2 text-[var(--color-ink-muted)]">
                              {d.reglage ? `${d.reglage.valeur} g` : "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </section>

      {/* SECTION 4 : Valeurs cibles d'eau éditables (F-TA-10) */}
      <section
        id="cibles-eau"
        aria-labelledby="section-cibles"
        className="scroll-mt-20 space-y-3"
      >
        <Card>
          <CardHeader>
            <div>
              <CardTitle className="flex items-center gap-2">
                <SlidersHorizontal className="h-5 w-5 text-[var(--color-foret)]" />
                <span id="section-cibles">
                  Valeurs cibles des paramètres d&apos;eau
                </span>
              </CardTitle>
              <CardDescription>
                Définissez les bornes minimale et maximale de conformité pour
                chaque paramètre du bassin.
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {PARAMETRES_EAU.map((param) => {
                const meta = PARAMETRE_META[param];
                const form = ciblesForms[param];
                const hasExisting = cibleByParam.has(param);
                const isSaving = savingCibleParam === param;

                return (
                  <div
                    key={param}
                    className="grid grid-cols-1 gap-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)]/50 p-3.5 sm:grid-cols-12 sm:items-end"
                  >
                    <div className="sm:col-span-3">
                      <p className="text-sm font-bold text-[var(--color-ink)]">
                        {meta.label}
                      </p>
                      <p className="text-xs text-[var(--color-ink-muted)]">
                        {meta.sousTitre}
                      </p>
                    </div>

                    <div className="grid grid-cols-3 gap-2 sm:col-span-6">
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-[var(--color-ink-muted)]">
                          Min
                        </label>
                        <input
                          type="number"
                          step="any"
                          value={form.valeurMin}
                          onChange={(e) =>
                            setCiblesForms((prev) => ({
                              ...prev,
                              [param]: {
                                ...prev[param],
                                valeurMin: e.target.value,
                              },
                            }))
                          }
                          placeholder="—"
                          className="w-full rounded-xl border border-[var(--color-border)] bg-white px-2.5 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-[var(--color-ink-muted)]">
                          Max
                        </label>
                        <input
                          type="number"
                          step="any"
                          value={form.valeurMax}
                          onChange={(e) =>
                            setCiblesForms((prev) => ({
                              ...prev,
                              [param]: {
                                ...prev[param],
                                valeurMax: e.target.value,
                              },
                            }))
                          }
                          placeholder="—"
                          className="w-full rounded-xl border border-[var(--color-border)] bg-white px-2.5 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[11px] font-semibold text-[var(--color-ink-muted)]">
                          Unité
                        </label>
                        <input
                          type="text"
                          value={form.unite}
                          onChange={(e) =>
                            setCiblesForms((prev) => ({
                              ...prev,
                              [param]: {
                                ...prev[param],
                                unite: e.target.value,
                              },
                            }))
                          }
                          placeholder={meta.uniteDefaut || "—"}
                          className="w-full rounded-xl border border-[var(--color-border)] bg-white px-2.5 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-1.5 sm:col-span-3">
                      <Button
                        size="sm"
                        variant="primary"
                        icon={<Save className="h-3.5 w-3.5" />}
                        loading={isSaving}
                        onClick={() => void handleSauvegarderCible(param)}
                      >
                        Enregistrer
                      </Button>
                      {hasExisting && (
                        <Button
                          size="sm"
                          variant="ghost"
                          icon={<Trash2 className="h-3.5 w-3.5 text-red-600" />}
                          aria-label={`Supprimer la cible ${meta.label}`}
                          disabled={isSaving}
                          onClick={() => void handleSupprimerCible(param)}
                        />
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
