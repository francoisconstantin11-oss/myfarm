"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Check,
  CheckCircle2,
  Droplets,
  LayoutGrid,
  NotebookPen,
  RefreshCw,
  ShoppingBasket,
  Sprout,
  Thermometer,
} from "lucide-react";
import type { StocksSynthese } from "@/modules/cultures-semences/queries";
import type {
  OccupationSerreVue,
  PlantActifVue,
} from "@/modules/emplacements/queries";
import type { RappelItem } from "@/modules/taches/queries";
import {
  PARAMETRES_EAU,
  TYPES_RECOLTE,
  TYPES_TEST_EAU,
  type ParametreEau,
  type TypeRecolte,
  type TypeTestEau,
} from "@/db/schema/00-enums";
import {
  ApiError,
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

interface RappelsResponse {
  dateRef: string;
  items: RappelItem[];
}

interface RecoltableItem {
  kind: "plant" | "groupe";
  id: number;
  label: string;
  emplacementLabel: string;
  unite: string;
  etat: PlantActifVue["etat"];
}

export default function ModeSerreHomePage() {
  const toast = useToast();

  const [occupation, setOccupation] = useState<OccupationSerreVue | null>(null);
  const [rappels, setRappels] = useState<RappelItem[]>([]);
  const [stocks, setStocks] = useState<StocksSynthese | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [completingId, setCompletingId] = useState<number | null>(null);

  // Modales terrain 1-clic
  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [eauModalOpen, setEauModalOpen] = useState(false);
  const [recolteModalOpen, setRecolteModalOpen] = useState(false);

  // Formulaire Note libre
  const [noteDate, setNoteDate] = useState(todayIsoClient);
  const [noteDetails, setNoteDetails] = useState("");
  const [noteResultat, setNoteResultat] = useState("");
  const [noteSubmitting, setNoteSubmitting] = useState(false);

  // Formulaire Mesure d'eau
  const [eauDate, setEauDate] = useState(todayIsoClient);
  const [eauParametre, setEauParametre] = useState<ParametreEau>("pH");
  const [eauValeur, setEauValeur] = useState("");
  const [eauTypeTest, setEauTypeTest] = useState<TypeTestEau>("numérique");
  const [eauSubmitting, setEauSubmitting] = useState(false);

  // Formulaire Récolte rapide
  const [recolteCibleKey, setRecolteCibleKey] = useState("");
  const [recolteDate, setRecolteDate] = useState(todayIsoClient);
  const [recolteQuantite, setRecolteQuantite] = useState("");
  const [recolteType, setRecolteType] = useState<TypeRecolte>("successive");
  const [recolteArracher, setRecolteArracher] = useState(false);
  const [recolteSubmitting, setRecolteSubmitting] = useState(false);

  const chargerDonnees = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [occData, rappelsData, stocksData] = await Promise.all([
        apiFetch<OccupationSerreVue>("/api/occupation"),
        apiFetch<RappelsResponse>("/api/rappels"),
        apiFetch<StocksSynthese>("/api/stocks"),
      ]);
      setOccupation(occData);
      setRappels(rappelsData.items ?? []);
      setStocks(stocksData);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Impossible de charger le tableau de bord.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void chargerDonnees();
  }, [chargerDonnees]);

  // Liste des plants & groupes disponibles pour la récolte rapide
  const candidatsRecolte = useMemo<RecoltableItem[]>(() => {
    if (!occupation) return [];
    const items: RecoltableItem[] = [];

    for (const tour of occupation.tours) {
      for (const godet of tour.godets) {
        if (
          godet.plantActif &&
          (godet.plantActif.etat === "récoltable" ||
            godet.plantActif.etat === "en croissance")
        ) {
          items.push({
            kind: "plant",
            id: godet.plantActif.id,
            label: `${godet.plantActif.varieteNom} (${godet.plantActif.cultureNom})`,
            emplacementLabel: `${tour.numero} · G${godet.position}`,
            unite: godet.plantActif.uniteRecolte,
            etat: godet.plantActif.etat,
          });
        }
      }
      if (tour.seau) {
        const seauNom = tour.seau.nom ?? `S${tour.numero.replace(/^T/, "")}`;
        for (const p of tour.seau.plantsActifs) {
          if (p.etat === "récoltable" || p.etat === "en croissance") {
            items.push({
              kind: "plant",
              id: p.id,
              label: `${p.varieteNom} (${p.cultureNom})`,
              emplacementLabel: `${tour.numero} · Seau ${seauNom}`,
              unite: p.uniteRecolte,
              etat: p.etat,
            });
          }
        }
        for (const g of tour.seau.groupesActifs) {
          if (g.etat === "récoltable" || g.etat === "en croissance") {
            items.push({
              kind: "groupe",
              id: g.id,
              label: `${g.varieteNom} (groupe)`,
              emplacementLabel: `${tour.numero} · Seau ${seauNom}`,
              unite: g.uniteRecolte,
              etat: g.etat,
            });
          }
        }
      }
    }

    for (const bac of occupation.bacs) {
      for (const zone of bac.zones) {
        for (const p of zone.plantsActifs) {
          if (p.etat === "récoltable" || p.etat === "en croissance") {
            items.push({
              kind: "plant",
              id: p.id,
              label: `${p.varieteNom} (${p.cultureNom})`,
              emplacementLabel: `${bac.numero} · ${zone.nom}`,
              unite: p.uniteRecolte,
              etat: p.etat,
            });
          }
        }
        for (const g of zone.groupesActifs) {
          if (g.etat === "récoltable" || g.etat === "en croissance") {
            items.push({
              kind: "groupe",
              id: g.id,
              label: `${g.varieteNom} (groupe)`,
              emplacementLabel: `${bac.numero} · ${zone.nom}`,
              unite: g.uniteRecolte,
              etat: g.etat,
            });
          }
        }
      }
    }

    // Priorité aux plants déjà en état "récoltable"
    return items.sort((a, b) => {
      if (a.etat === "récoltable" && b.etat !== "récoltable") return -1;
      if (a.etat !== "récoltable" && b.etat === "récoltable") return 1;
      return a.label.localeCompare(b.label, "fr");
    });
  }, [occupation]);

  const selectedRecolteItem = useMemo(
    () =>
      candidatsRecolte.find(
        (item) => `${item.kind}:${item.id}` === recolteCibleKey,
      ) ?? candidatsRecolte[0],
    [candidatsRecolte, recolteCibleKey],
  );

  const openRecolteModal = () => {
    const first = candidatsRecolte[0];
    setRecolteCibleKey(first ? `${first.kind}:${first.id}` : "");
    setRecolteDate(todayIsoClient());
    setRecolteQuantite("");
    setRecolteType("successive");
    setRecolteArracher(false);
    setRecolteModalOpen(true);
  };

  const handleRealiserRappel = async (item: RappelItem) => {
    setCompletingId(item.tache.id);
    try {
      await apiFetch(`/api/taches/${item.tache.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          action: "realiser",
          dateRealisation: todayIsoClient(),
        }),
      });
      toast.success(`Tâche « ${item.tache.typeNom} » marquée comme faite.`);
      await chargerDonnees();
    } catch (err) {
      toast.error(
        err instanceof ApiError
          ? err.message
          : "Impossible de valider cette tâche.",
      );
    } finally {
      setCompletingId(null);
    }
  };

  const handleSoumettreNote = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!noteDetails.trim()) {
      toast.warning("Saisis le contenu de la note avant d'enregistrer.");
      return;
    }
    setNoteSubmitting(true);
    try {
      await apiFetch("/api/journal", {
        method: "POST",
        body: JSON.stringify({
          date: noteDate,
          details: noteDetails.trim(),
          ...(noteResultat.trim() ? { resultat: noteResultat.trim() } : {}),
        }),
      });
      toast.success("Note libre enregistrée dans le journal des opérations.");
      setNoteDetails("");
      setNoteResultat("");
      setNoteModalOpen(false);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Erreur lors de l'enregistrement de la note.",
      );
    } finally {
      setNoteSubmitting(false);
    }
  };

  const handleSoumettreEau = async (event: React.FormEvent) => {
    event.preventDefault();
    const numericVal = Number(eauValeur.replace(",", "."));
    if (!Number.isFinite(numericVal) || eauValeur.trim() === "") {
      toast.warning("Indique une valeur numérique valide.");
      return;
    }
    setEauSubmitting(true);
    try {
      await apiFetch("/api/maintenance/eau", {
        method: "POST",
        body: JSON.stringify({
          date: eauDate,
          parametre: eauParametre,
          valeur: numericVal,
          typeTest: eauTypeTest,
        }),
      });
      toast.success(`Mesure ${eauParametre} (${numericVal}) enregistrée.`);
      setEauValeur("");
      setEauModalOpen(false);
      await chargerDonnees();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Erreur lors de l'enregistrement de la mesure d'eau.",
      );
    } finally {
      setEauSubmitting(false);
    }
  };

  const handleSoumettreRecolte = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedRecolteItem) {
      toast.warning("Sélectionne un plant ou un groupe à récolter.");
      return;
    }
    const qte = Number(recolteQuantite.replace(",", "."));
    if (!Number.isFinite(qte) || qte <= 0) {
      toast.warning("La quantité récoltée doit être strictement positive.");
      return;
    }
    setRecolteSubmitting(true);
    try {
      await apiFetch("/api/recoltes", {
        method: "POST",
        body: JSON.stringify({
          ...(selectedRecolteItem.kind === "plant"
            ? { plantId: selectedRecolteItem.id }
            : { groupeId: selectedRecolteItem.id }),
          date: recolteDate,
          quantite: qte,
          type: recolteType,
          arracherApres: recolteArracher,
        }),
      });
      toast.success(
        `Récolte enregistrée (${qte} ${selectedRecolteItem.unite}).`,
      );
      setRecolteModalOpen(false);
      await chargerDonnees();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Impossible d'enregistrer la récolte.",
      );
    } finally {
      setRecolteSubmitting(false);
    }
  };

  const stats = occupation?.stats;
  const totalGodets = stats?.totalGodets || 108;
  const godetsOccupes = stats?.godetsOccupes ?? 0;
  const pctOccupation =
    totalGodets > 0 ? Math.round((godetsOccupes / totalGodets) * 100) : 0;

  const phMesure = occupation?.bassin.mesures.find((m) => m.parametre === "pH");
  const tempMesure = occupation?.bassin.mesures.find(
    (m) => m.parametre === "température",
  );
  const no3Mesure = occupation?.bassin.mesures.find(
    (m) => m.parametre === "NO3",
  );
  const conformeGlobal = occupation?.bassin.conformeGlobal ?? null;

  const rappelsEnRetard = rappels.filter((r) => r.enRetard).length;
  const consommablesAlerte =
    stocks?.consommables.filter((c) => c.reapprovisionnement) ?? [];

  return (
    <div className="space-y-6">
      {/* En-tête Mode Serre */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-[var(--color-foret-light)] px-3 py-1 text-xs font-semibold text-[var(--color-foret)]">
            <Sprout className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Mode Serre · MyFarm Passion</span>
          </div>
          <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-[var(--color-ink)] sm:text-3xl">
            Tableau de bord
          </h1>
          <p className="text-sm text-[var(--color-ink-muted)]">
            Suivi terrain en temps réel des 12 tours, 3 bacs, 8 plateaux et du
            bassin 800 L.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void chargerDonnees()}
            loading={loading}
            icon={<RefreshCw className="h-4 w-4" />}
          >
            Actualiser
          </Button>
          <Link href="/serre">
            <Button
              variant="primary"
              size="sm"
              icon={<LayoutGrid className="h-4 w-4" />}
            >
              Plan de la serre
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

      {/* Alerte stock bas consommables (Easyplug / Plateaux) */}
      {consommablesAlerte.length > 0 && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--color-ambre)]/50 bg-[var(--color-ambre-light)] px-4 py-3 text-[#7C450B]"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle
              className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-ambre)]"
              aria-hidden="true"
            />
            <div>
              <p className="text-sm font-semibold">
                Réapprovisionnement consommables de semis recommandé
              </p>
              <p className="mt-0.5 text-xs sm:text-sm">
                {consommablesAlerte
                  .map(
                    (c) =>
                      `${c.type === "easyplug" ? "Easyplug" : "Plateaux de semis"} : ${c.stock} disponible(s) (seuil d'alerte : ${c.seuilAlerte})`,
                  )
                  .join(" · ")}
              </p>
            </div>
          </div>
          <Link href="/referentiels">
            <Button variant="amber" size="sm">
              Voir les stocks
            </Button>
          </Link>
        </div>
      )}

      {/* Bandeau KPI (4 cartes haute lisibilité) */}
      <section
        aria-label="Indicateurs clés de la serre"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4"
      >
        {/* KPI 1 : Occupation godets */}
        <Card className="border-l-4 border-l-[var(--color-pousse)]">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold tracking-wide text-[var(--color-ink-muted)] uppercase">
                Occupation godets
              </p>
              <p className="mt-1 text-2xl font-bold text-[var(--color-ink)]">
                {loading && !stats ? "—" : `${godetsOccupes} / ${totalGodets}`}
              </p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-pousse-light)] text-[var(--color-pousse)]">
              <LayoutGrid className="h-5 w-5" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-[var(--color-etat-libre)]">
            <div
              className="h-full rounded-full bg-[var(--color-pousse)] transition-all"
              style={{ width: `${Math.min(100, pctOccupation)}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-[var(--color-ink-muted)]">
            {pctOccupation} % occupés ·{" "}
            {stats
              ? `${stats.plateauxDisponibles}/${stats.totalPlateaux} plateaux disponibles`
              : "Chargement…"}
          </p>
        </Card>

        {/* KPI 2 : Plants prêts à récolter */}
        <Card className="border-l-4 border-l-[var(--color-ambre)]">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold tracking-wide text-[var(--color-ink-muted)] uppercase">
                Prêts à récolter
              </p>
              <p className="mt-1 text-2xl font-bold text-[var(--color-ink)]">
                {loading && !stats ? "—" : (stats?.plantsRecoltables ?? 0)}
              </p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-ambre-light)] text-[var(--color-ambre)]">
              <ShoppingBasket className="h-5 w-5" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-3 flex items-center justify-between text-xs">
            <span className="text-[var(--color-ink-muted)]">
              {stats
                ? `${stats.totalPlantsActifs} plants · ${stats.totalGroupesActifs} groupes actifs`
                : "Chargement…"}
            </span>
            <Link
              href="/serre"
              className="font-semibold text-[var(--color-foret)] hover:underline"
            >
              Localiser
            </Link>
          </div>
        </Card>

        {/* KPI 3 : Bassin 800 L */}
        <Card className="border-l-4 border-l-[var(--color-eau)]">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold tracking-wide text-[var(--color-ink-muted)] uppercase">
                Bassin 800 L
              </p>
              <div className="mt-1 flex flex-wrap items-baseline gap-2.5">
                <span className="text-xl font-bold text-[var(--color-ink)]">
                  pH {phMesure?.derniereMesure?.valeur ?? "—"}
                </span>
                <span className="inline-flex items-center gap-0.5 text-sm font-semibold text-[var(--color-eau)]">
                  <Thermometer className="h-3.5 w-3.5" aria-hidden="true" />
                  {tempMesure?.derniereMesure
                    ? `${tempMesure.derniereMesure.valeur} °C`
                    : "—"}
                </span>
              </div>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-eau-light)] text-[var(--color-eau)]">
              <Droplets className="h-5 w-5" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="text-[var(--color-ink-muted)]">
              NO₃ :{" "}
              {no3Mesure?.derniereMesure
                ? `${no3Mesure.derniereMesure.valeur} mg/L`
                : "—"}
            </span>
            {conformeGlobal === true && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-pousse-light)] px-2 py-0.5 font-semibold text-[var(--color-foret)]">
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                Conforme
              </span>
            )}
            {conformeGlobal === false && (
              <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 font-semibold text-red-800">
                <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                Hors cible
              </span>
            )}
            {conformeGlobal === null && (
              <span className="rounded-full bg-[var(--color-etat-libre)] px-2 py-0.5 font-medium text-[var(--color-ink-muted)]">
                Aucune mesure
              </span>
            )}
          </div>
        </Card>

        {/* KPI 4 : Rappels du jour / en retard */}
        <Card className="border-l-4 border-l-[var(--color-bois)]">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-semibold tracking-wide text-[var(--color-ink-muted)] uppercase">
                Rappels du jour
              </p>
              <p className="mt-1 text-2xl font-bold text-[var(--color-ink)]">
                {loading && !occupation ? "—" : rappels.length}
              </p>
            </div>
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-bois-light)] text-[var(--color-bois)]">
              <Bell className="h-5 w-5" aria-hidden="true" />
            </span>
          </div>
          <div className="mt-3 flex items-center justify-between text-xs">
            <span
              className={
                rappelsEnRetard > 0
                  ? "font-semibold text-red-700"
                  : "text-[var(--color-ink-muted)]"
              }
            >
              {rappelsEnRetard > 0
                ? `${rappelsEnRetard} en retard`
                : "Aucun retard"}
            </span>
            <Link
              href="/taches"
              className="font-semibold text-[var(--color-foret)] hover:underline"
            >
              Toutes les tâches
            </Link>
          </div>
        </Card>
      </section>

      {/* Raccourcis terrain 1-clic */}
      <section aria-label="Actions rapides terrain">
        <h2 className="mb-3 text-sm font-semibold tracking-wide text-[var(--color-ink-muted)] uppercase">
          Raccourcis terrain (1 clic)
        </h2>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Link
            href="/serre"
            className="group flex flex-col justify-between rounded-2xl border border-[var(--color-border)] bg-white p-4 shadow-xs transition-all hover:border-[var(--color-foret)] hover:bg-[var(--color-foret-light)]/40"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-foret-light)] text-[var(--color-foret)]">
              <LayoutGrid className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="mt-3">
              <p className="text-sm font-semibold text-[var(--color-ink)]">
                Plan de la serre
              </p>
              <p className="mt-0.5 text-xs text-[var(--color-ink-muted)]">
                Tours, bacs, bassin &amp; plateaux
              </p>
            </div>
          </Link>

          <button
            type="button"
            onClick={openRecolteModal}
            className="flex flex-col justify-between rounded-2xl border border-[var(--color-border)] bg-white p-4 text-left shadow-xs transition-all hover:border-[var(--color-ambre)] hover:bg-[var(--color-ambre-light)]/40"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-ambre-light)] text-[var(--color-ambre)]">
              <ShoppingBasket className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="mt-3">
              <p className="text-sm font-semibold text-[var(--color-ink)]">
                Enregistrer une récolte
              </p>
              <p className="mt-0.5 text-xs text-[var(--color-ink-muted)]">
                Unique ou successive
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setEauDate(todayIsoClient());
              setEauModalOpen(true);
            }}
            className="flex flex-col justify-between rounded-2xl border border-[var(--color-border)] bg-white p-4 text-left shadow-xs transition-all hover:border-[var(--color-eau)] hover:bg-[var(--color-eau-light)]/40"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-eau-light)] text-[var(--color-eau)]">
              <Droplets className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="mt-3">
              <p className="text-sm font-semibold text-[var(--color-ink)]">
                Mesure d&apos;eau
              </p>
              <p className="mt-0.5 text-xs text-[var(--color-ink-muted)]">
                pH, NO₃, T°, KH, NO₂
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setNoteDate(todayIsoClient());
              setNoteModalOpen(true);
            }}
            className="flex flex-col justify-between rounded-2xl border border-[var(--color-border)] bg-white p-4 text-left shadow-xs transition-all hover:border-[var(--color-graine)] hover:bg-[var(--color-graine-light)]/40"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-graine-light)] text-[var(--color-graine)]">
              <NotebookPen className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="mt-3">
              <p className="text-sm font-semibold text-[var(--color-ink)]">
                Note libre
              </p>
              <p className="mt-0.5 text-xs text-[var(--color-ink-muted)]">
                Ajouter au journal daté
              </p>
            </div>
          </button>
        </div>
      </section>

      {/* Grille principale : Rappels du jour + Plants récoltables */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Liste interactive des Rappels (F-TA-04) */}
        <Card className="lg:col-span-7">
          <CardHeader>
            <div>
              <CardTitle>Rappels du jour &amp; en retard</CardTitle>
              <CardDescription>
                Tâches à réaliser aujourd&apos;hui ou arrivées à échéance
                (validation en 1 clic).
              </CardDescription>
            </div>
            <Link
              href="/taches"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-foret)] hover:underline"
            >
              <span>Gérer</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </CardHeader>

          <CardContent>
            {loading && rappels.length === 0 ? (
              <div className="space-y-2.5">
                {[1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className="h-16 animate-pulse rounded-xl bg-[var(--color-surface)]"
                  />
                ))}
              </div>
            ) : rappels.length === 0 ? (
              <EmptyState
                title="Aucun rappel en attente aujourd'hui"
                description="Toutes les tâches d'entretien et de culture arrivées à échéance sont à jour."
                icon={<CheckCircle2 className="h-5 w-5" />}
                action={
                  <Link href="/taches">
                    <Button variant="secondary" size="sm">
                      Planifier une tâche
                    </Button>
                  </Link>
                }
              />
            ) : (
              <ul className="space-y-2.5">
                {rappels.map((item) => (
                  <li
                    key={item.tache.id}
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3.5 transition-colors ${
                      item.enRetard
                        ? "border-red-200 bg-red-50/60"
                        : "border-[var(--color-border)] bg-[var(--color-surface)]/50"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-[var(--color-ink)]">
                          {item.tache.typeNom}
                        </span>
                        {item.enRetard ? (
                          <span className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-800">
                            En retard · {formatDateFr(item.echeance)}
                          </span>
                        ) : (
                          <span className="rounded-full bg-[var(--color-ambre-light)] px-2 py-0.5 text-[11px] font-semibold text-[#8A4F10]">
                            Aujourd&apos;hui
                          </span>
                        )}
                        <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-[var(--color-ink-muted)] ring-1 ring-[var(--color-border)]">
                          Cible : {item.tache.cible}
                        </span>
                        {item.tache.recurrente && item.tache.frequence && (
                          <span className="text-[11px] text-[var(--color-ink-muted)]">
                            ↻ {item.tache.frequence}
                          </span>
                        )}
                      </div>
                      {item.tache.observations && (
                        <p className="mt-1 text-xs text-[var(--color-ink-muted)]">
                          {item.tache.observations}
                        </p>
                      )}
                    </div>

                    <Button
                      variant="primary"
                      size="sm"
                      loading={completingId === item.tache.id}
                      onClick={() => void handleRealiserRappel(item)}
                      icon={<Check className="h-4 w-4" />}
                    >
                      Fait
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Aperçu des plants prêts à récolter */}
        <Card className="lg:col-span-5">
          <CardHeader>
            <div>
              <CardTitle>Prêts à récolter</CardTitle>
              <CardDescription>
                Plants et groupes actuellement en état récoltable dans la serre.
              </CardDescription>
            </div>
            <Link
              href="/recoltes"
              className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-foret)] hover:underline"
            >
              <span>Historique</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </CardHeader>

          <CardContent>
            {candidatsRecolte.filter((c) => c.etat === "récoltable").length ===
            0 ? (
              <EmptyState
                title="Aucun plant en état récoltable"
                description="Ouvre le plan de la serre pour passer un plant en croissance au stade récoltable."
                action={
                  <Link href="/serre">
                    <Button variant="secondary" size="sm">
                      Ouvrir le plan 2D
                    </Button>
                  </Link>
                }
              />
            ) : (
              <ul className="space-y-2">
                {candidatsRecolte
                  .filter((c) => c.etat === "récoltable")
                  .slice(0, 6)
                  .map((item) => (
                    <li
                      key={`${item.kind}:${item.id}`}
                      className="flex items-center justify-between gap-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]/50 px-3 py-2.5"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-[var(--color-ink)]">
                          {item.label}
                        </p>
                        <div className="mt-0.5 flex items-center gap-2 text-xs text-[var(--color-ink-muted)]">
                          <span>{item.emplacementLabel}</span>
                          <BadgeEtat etat={item.etat} size="xs" />
                        </div>
                      </div>
                      <Button
                        variant="amber"
                        size="xs"
                        onClick={() => {
                          setRecolteCibleKey(`${item.kind}:${item.id}`);
                          setRecolteDate(todayIsoClient());
                          setRecolteQuantite("");
                          setRecolteType("successive");
                          setRecolteArracher(false);
                          setRecolteModalOpen(true);
                        }}
                      >
                        Récolter
                      </Button>
                    </li>
                  ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Modale rapide : Note libre (POST /api/journal) */}
      <Modal
        open={noteModalOpen}
        onClose={() => setNoteModalOpen(false)}
        title="Ajouter une note libre"
        description="Enregistrée dans le journal des opérations et rattachée automatiquement à la campagne en cours."
      >
        <form onSubmit={handleSoumettreNote} className="space-y-4">
          <div>
            <label
              htmlFor="note-date"
              className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
            >
              Date
            </label>
            <input
              id="note-date"
              type="date"
              required
              value={noteDate}
              onChange={(e) => setNoteDate(e.target.value)}
              className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="note-details"
              className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
            >
              Observation / événement *
            </label>
            <textarea
              id="note-details"
              rows={3}
              required
              placeholder="Ex. : Eau très claire après purge, bonne vigueur des laitues en T1…"
              value={noteDetails}
              onChange={(e) => setNoteDetails(e.target.value)}
              className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="note-resultat"
              className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
            >
              Résultat / suite donnée (optionnel)
            </label>
            <input
              id="note-resultat"
              type="text"
              placeholder="Ex. : À surveiller dans 3 jours"
              value={noteResultat}
              onChange={(e) => setNoteResultat(e.target.value)}
              className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="secondary"
              onClick={() => setNoteModalOpen(false)}
            >
              Annuler
            </Button>
            <Button type="submit" variant="primary" loading={noteSubmitting}>
              Enregistrer la note
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modale rapide : Mesure d'eau (POST /api/maintenance/eau) */}
      <Modal
        open={eauModalOpen}
        onClose={() => setEauModalOpen(false)}
        title="Enregistrer une mesure d'eau"
        description="Un relevé par paramètre sur le bassin 800 L (comparé automatiquement aux valeurs cibles)."
      >
        <form onSubmit={handleSoumettreEau} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="eau-date"
                className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
              >
                Date
              </label>
              <input
                id="eau-date"
                type="date"
                required
                value={eauDate}
                onChange={(e) => setEauDate(e.target.value)}
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm focus:border-[var(--color-eau)] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="eau-param"
                className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
              >
                Paramètre
              </label>
              <select
                id="eau-param"
                value={eauParametre}
                onChange={(e) =>
                  setEauParametre(e.target.value as ParametreEau)
                }
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm focus:border-[var(--color-eau)] focus:outline-none"
              >
                {PARAMETRES_EAU.map((param) => (
                  <option key={param} value={param}>
                    {param}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="eau-valeur"
                className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
              >
                Valeur mesurée *
              </label>
              <input
                id="eau-valeur"
                type="number"
                step="any"
                required
                placeholder="Ex. : 6.8"
                value={eauValeur}
                onChange={(e) => setEauValeur(e.target.value)}
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm focus:border-[var(--color-eau)] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="eau-type"
                className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
              >
                Type de test
              </label>
              <select
                id="eau-type"
                value={eauTypeTest}
                onChange={(e) =>
                  setEauTypeTest(e.target.value as TypeTestEau)
                }
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm focus:border-[var(--color-eau)] focus:outline-none"
              >
                {TYPES_TEST_EAU.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setEauModalOpen(false)}>
              Annuler
            </Button>
            <Button type="submit" variant="water" loading={eauSubmitting}>
              Enregistrer la mesure
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modale rapide : Enregistrer une récolte (POST /api/recoltes) */}
      <Modal
        open={recolteModalOpen}
        onClose={() => setRecolteModalOpen(false)}
        title="Enregistrer une récolte rapide"
        description="Sélectionne un plant ou un groupe actif en serre."
      >
        {candidatsRecolte.length === 0 ? (
          <EmptyState
            title="Aucun plant en croissance ou récoltable"
            description="Sème ou repique d'abord un plant pour enregistrer une récolte."
            action={
              <Link href="/plants" onClick={() => setRecolteModalOpen(false)}>
                <Button variant="primary" size="sm">
                  Aller à Plants &amp; Semis
                </Button>
              </Link>
            }
          />
        ) : (
          <form onSubmit={handleSoumettreRecolte} className="space-y-4">
            <div>
              <label
                htmlFor="recolte-cible"
                className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
              >
                Plant ou groupe de plants
              </label>
              <select
                id="recolte-cible"
                value={
                  selectedRecolteItem
                    ? `${selectedRecolteItem.kind}:${selectedRecolteItem.id}`
                    : ""
                }
                onChange={(e) => setRecolteCibleKey(e.target.value)}
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm focus:border-[var(--color-foret)] focus:outline-none"
              >
                {candidatsRecolte.map((item) => (
                  <option
                    key={`${item.kind}:${item.id}`}
                    value={`${item.kind}:${item.id}`}
                  >
                    {item.emplacementLabel} — {item.label} [{item.etat}]
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="recolte-date"
                  className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
                >
                  Date
                </label>
                <input
                  id="recolte-date"
                  type="date"
                  required
                  value={recolteDate}
                  onChange={(e) => setRecolteDate(e.target.value)}
                  className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm focus:border-[var(--color-foret)] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="recolte-qte"
                  className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase"
                >
                  Quantité ({selectedRecolteItem?.unite ?? "unité"}) *
                </label>
                <input
                  id="recolte-qte"
                  type="number"
                  step="any"
                  min="0.01"
                  required
                  placeholder="Ex. : 250"
                  value={recolteQuantite}
                  onChange={(e) => setRecolteQuantite(e.target.value)}
                  className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm focus:border-[var(--color-foret)] focus:outline-none"
                />
              </div>
            </div>

            <div>
              <span className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase">
                Type de récolte
              </span>
              <div className="grid grid-cols-2 gap-2">
                {TYPES_RECOLTE.map((typeOption) => (
                  <button
                    key={typeOption}
                    type="button"
                    onClick={() => setRecolteType(typeOption)}
                    className={`rounded-xl border px-3 py-2 text-sm font-medium capitalize transition-colors ${
                      recolteType === typeOption
                        ? "border-[var(--color-foret)] bg-[var(--color-foret-light)] text-[var(--color-foret)]"
                        : "border-[var(--color-border)] bg-white text-[var(--color-ink-muted)]"
                    }`}
                  >
                    {typeOption}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center gap-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2.5 text-sm">
              <input
                type="checkbox"
                checked={recolteArracher}
                onChange={(e) => setRecolteArracher(e.target.checked)}
                className="h-4 w-4 rounded accent-[var(--color-foret)]"
              />
              <span>
                Arracher le plant après cette récolte (libère l&apos;emplacement)
              </span>
            </label>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="secondary"
                onClick={() => setRecolteModalOpen(false)}
              >
                Annuler
              </Button>
              <Button type="submit" variant="amber" loading={recolteSubmitting}>
                Enregistrer la récolte
              </Button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
