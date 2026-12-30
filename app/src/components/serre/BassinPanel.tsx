"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  Droplets,
  FlaskConical,
  Gauge,
  Plus,
  X,
} from "lucide-react";
import {
  PARAMETRES_EAU,
  TYPES_TEST_EAU,
  type ParametreEau,
  type TypeTestEau,
} from "@/db/schema/00-enums";
import { DOSES_INDICATIVES_SELS_MINERAUX } from "@/shared/domain/constants";
import {
  Button,
  Modal,
  apiFetch,
  formatDateFr,
  todayIsoClient,
  useToast,
} from "@/components/ui";
import type { BassinOccupationVue, MesureParametreBassinVue } from "./types";

export interface BassinPanelProps {
  bassin: BassinOccupationVue;
  onMutated?: () => Promise<void> | void;
  onClose?: () => void;
}

function formatPlageCible(cible: MesureParametreBassinVue["cible"]): string {
  if (!cible) return "Aucune cible";
  const u = cible.unite ? ` ${cible.unite}` : "";
  if (cible.valeurMin !== null && cible.valeurMax !== null) {
    if (cible.valeurMin === cible.valeurMax) {
      return `= ${cible.valeurMin}${u}`;
    }
    return `${cible.valeurMin} – ${cible.valeurMax}${u}`;
  }
  if (cible.valeurMin !== null) return `≥ ${cible.valeurMin}${u}`;
  if (cible.valeurMax !== null) return `≤ ${cible.valeurMax}${u}`;
  return "—";
}

export function BassinPanel({
  bassin,
  onMutated,
  onClose,
}: BassinPanelProps) {
  const toast = useToast();

  // Modale Mesure d'eau
  const [eauOpen, setEauOpen] = useState(false);
  const [eauDate, setEauDate] = useState(todayIsoClient);
  const [eauParam, setEauParam] = useState<ParametreEau>("pH");
  const [eauVal, setEauVal] = useState("");
  const [eauTest, setEauTest] = useState<TypeTestEau>("numérique");
  const [eauLoading, setEauLoading] = useState(false);

  // Modale Apport sels minéraux (pré-rempli 50 / 50 / 2 g)
  const [selsOpen, setSelsOpen] = useState(false);
  const [selsDate, setSelsDate] = useState(todayIsoClient);
  const [qteK, setQteK] = useState(
    String(DOSES_INDICATIVES_SELS_MINERAUX.quantite_k),
  );
  const [qteMg, setQteMg] = useState(
    String(DOSES_INDICATIVES_SELS_MINERAUX.quantite_mg),
  );
  const [qteFe, setQteFe] = useState(
    String(DOSES_INDICATIVES_SELS_MINERAUX.quantite_fe),
  );
  const [selsLoading, setSelsLoading] = useState(false);

  const handleSubmitEau = async (event: React.FormEvent) => {
    event.preventDefault();
    const numeric = Number(eauVal.replace(",", "."));
    if (!Number.isFinite(numeric) || eauVal.trim() === "") {
      toast.warning("Indique une valeur mesurée valide.");
      return;
    }
    setEauLoading(true);
    try {
      await apiFetch("/api/maintenance/eau", {
        method: "POST",
        body: JSON.stringify({
          date: eauDate,
          parametre: eauParam,
          valeur: numeric,
          typeTest: eauTest,
        }),
      });
      toast.success(`Mesure ${eauParam} (${numeric}) enregistrée.`);
      setEauVal("");
      setEauOpen(false);
      await onMutated?.();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Erreur lors de la sauvegarde.",
      );
    } finally {
      setEauLoading(false);
    }
  };

  const handleSubmitSels = async (event: React.FormEvent) => {
    event.preventDefault();
    const k = Number(qteK.replace(",", "."));
    const mg = Number(qteMg.replace(",", "."));
    const fe = Number(qteFe.replace(",", "."));
    if (!Number.isFinite(k) || !Number.isFinite(mg) || !Number.isFinite(fe)) {
      toast.warning("Indique des quantités numériques valides.");
      return;
    }
    setSelsLoading(true);
    try {
      await apiFetch("/api/maintenance/sels", {
        method: "POST",
        body: JSON.stringify({
          date: selsDate,
          quantiteK: k,
          quantiteMg: mg,
          quantiteFe: fe,
        }),
      });
      toast.success(`Apport de sels enregistré (${k} g K / ${mg} g Mg / ${fe} g Fe).`);
      setSelsOpen(false);
      await onMutated?.();
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Erreur lors de l'enregistrement.",
      );
    } finally {
      setSelsLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-2 border-b border-[var(--color-border)] pb-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-bold text-[var(--color-ink)]">
              Bassin bois 800 L
            </h2>
            {bassin.conformeGlobal === true && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-pousse-light)] px-2.5 py-0.5 text-xs font-semibold text-[var(--color-foret)]">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                Conforme
              </span>
            )}
            {bassin.conformeGlobal === false && (
              <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-800">
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                Hors cible
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-[var(--color-ink-muted)]">
            Derniers relevés d&apos;eau, sels minéraux et distributeur
            automatique.
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer le panneau bassin"
            className="rounded-lg p-1.5 text-[var(--color-ink-muted)] hover:bg-[var(--color-foret-light)]"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Boutons d'action rapides */}
      <div className="grid grid-cols-2 gap-2">
        <Button
          variant="water"
          size="sm"
          onClick={() => {
            setEauDate(todayIsoClient());
            setEauOpen(true);
          }}
          icon={<Plus className="h-4 w-4" />}
        >
          Mesure d&apos;eau
        </Button>
        <Button
          variant="primary"
          size="sm"
          onClick={() => {
            setSelsDate(todayIsoClient());
            setQteK(String(DOSES_INDICATIVES_SELS_MINERAUX.quantite_k));
            setQteMg(String(DOSES_INDICATIVES_SELS_MINERAUX.quantite_mg));
            setQteFe(String(DOSES_INDICATIVES_SELS_MINERAUX.quantite_fe));
            setSelsOpen(true);
          }}
          icon={<FlaskConical className="h-4 w-4" />}
        >
          Sels K/Mg/Fe
        </Button>
      </div>

      {/* 5 paramètres d'eau vs cibles */}
      <div className="space-y-2">
        <h3 className="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-[var(--color-ink-muted)] uppercase">
          <Droplets className="h-3.5 w-3.5 text-[var(--color-eau)]" />
          Paramètres d&apos;eau
        </h3>
        <div className="space-y-1.5">
          {bassin.mesures.map((item) => (
            <div
              key={item.parametre}
              className="flex items-center justify-between gap-2 rounded-xl border border-[var(--color-border)] bg-white px-3 py-2"
            >
              <div>
                <p className="text-sm font-semibold text-[var(--color-ink)]">
                  {item.parametre}
                </p>
                <p className="text-[11px] text-[var(--color-ink-muted)]">
                  Cible : {formatPlageCible(item.cible)}
                  {item.derniereMesure
                    ? ` · ${formatDateFr(item.derniereMesure.date)} (${item.derniereMesure.typeTest})`
                    : ""}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-[var(--color-ink)]">
                  {item.derniereMesure
                    ? `${item.derniereMesure.valeur}${item.cible?.unite ? ` ${item.cible.unite}` : ""}`
                    : "—"}
                </span>
                {item.conforme === true && (
                  <span className="rounded-full bg-[var(--color-pousse-light)] px-2 py-0.5 text-[11px] font-semibold text-[var(--color-foret)]">
                    Conforme
                  </span>
                )}
                {item.conforme === false && (
                  <span className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-800">
                    Hors cible
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Dernier apport de sels minéraux */}
      <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-eau-light)]/50 p-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-[var(--color-eau)] uppercase">
          <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Dernier apport de sels minéraux</span>
        </div>
        {bassin.dernierApportSels ? (
          <div className="mt-1.5 text-sm text-[var(--color-ink)]">
            <p className="font-semibold">
              K : {bassin.dernierApportSels.quantiteK} g · Mg :{" "}
              {bassin.dernierApportSels.quantiteMg} g · Fe :{" "}
              {bassin.dernierApportSels.quantiteFe} g
            </p>
            <p className="text-xs text-[var(--color-ink-muted)]">
              Versé le {formatDateFr(bassin.dernierApportSels.date)}
            </p>
          </div>
        ) : (
          <p className="mt-1.5 text-xs text-[var(--color-ink-muted)]">
            Aucun apport enregistré. Doses indicatives :{" "}
            {DOSES_INDICATIVES_SELS_MINERAUX.quantite_k} g K /{" "}
            {DOSES_INDICATIVES_SELS_MINERAUX.quantite_mg} g Mg /{" "}
            {DOSES_INDICATIVES_SELS_MINERAUX.quantite_fe} g Fe.
          </p>
        )}
      </div>

      {/* Distributeur automatique */}
      <div className="rounded-xl border border-[var(--color-border)] bg-[var(--color-bois-light)]/50 p-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#8A5E34] uppercase">
          <Gauge className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Distributeur automatique</span>
        </div>
        <div className="mt-1.5 space-y-1 text-xs text-[var(--color-ink)]">
          <p>
            <span className="font-semibold">Valeur paramétrée : </span>
            {bassin.dernierReglageDistributeur
              ? `${bassin.dernierReglageDistributeur.valeur} (le ${formatDateFr(bassin.dernierReglageDistributeur.date)})`
              : "Non renseignée"}
          </p>
          <p>
            <span className="font-semibold">Dernière charge : </span>
            {bassin.derniereDistribution
              ? `${bassin.derniereDistribution.quantiteChargee} g le ${formatDateFr(bassin.derniereDistribution.date)}${bassin.derniereDistribution.quantiteDistribuee !== null ? ` (${bassin.derniereDistribution.quantiteDistribuee} g distribués)` : ""}`
              : "Aucune charge enregistrée"}
          </p>
        </div>
      </div>

      <div className="text-right">
        <Link
          href="/taches"
          className="text-xs font-semibold text-[var(--color-foret)] hover:underline"
        >
          Ouvrir le carnet aquaponique complet →
        </Link>
      </div>

      {/* Modale rapide : Mesure d'eau */}
      <Modal
        open={eauOpen}
        onClose={() => setEauOpen(false)}
        title="Nouvelle mesure d'eau"
        description="Bassin MyFarm Passion 800 L"
      >
        <form onSubmit={handleSubmitEau} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase">
                Date
              </label>
              <input
                type="date"
                required
                value={eauDate}
                onChange={(e) => setEauDate(e.target.value)}
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase">
                Paramètre
              </label>
              <select
                value={eauParam}
                onChange={(e) => setEauParam(e.target.value as ParametreEau)}
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm"
              >
                {PARAMETRES_EAU.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase">
                Valeur *
              </label>
              <input
                type="number"
                step="any"
                required
                placeholder="Ex. 6.8"
                value={eauVal}
                onChange={(e) => setEauVal(e.target.value)}
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase">
                Type de test
              </label>
              <select
                value={eauTest}
                onChange={(e) => setEauTest(e.target.value as TypeTestEau)}
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm"
              >
                {TYPES_TEST_EAU.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setEauOpen(false)}>
              Annuler
            </Button>
            <Button type="submit" variant="water" loading={eauLoading}>
              Enregistrer
            </Button>
          </div>
        </form>
      </Modal>

      {/* Modale rapide : Sels K/Mg/Fe */}
      <Modal
        open={selsOpen}
        onClose={() => setSelsOpen(false)}
        title="Enregistrer un apport de sels minéraux"
        description="Pré-rempli avec les doses indicatives MyFarm Passion (50 g K / 50 g Mg / 2 g Fe) — ajustables."
      >
        <form onSubmit={handleSubmitSels} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase">
              Date de l&apos;apport
            </label>
            <input
              type="date"
              required
              value={selsDate}
              onChange={(e) => setSelsDate(e.target.value)}
              className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase">
                Potassium K (g)
              </label>
              <input
                type="number"
                step="any"
                min="0"
                required
                value={qteK}
                onChange={(e) => setQteK(e.target.value)}
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase">
                Magnésium Mg (g)
              </label>
              <input
                type="number"
                step="any"
                min="0"
                required
                value={qteMg}
                onChange={(e) => setQteMg(e.target.value)}
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)] uppercase">
                Fer Fe (g)
              </label>
              <input
                type="number"
                step="any"
                min="0"
                required
                value={qteFe}
                onChange={(e) => setQteFe(e.target.value)}
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setSelsOpen(false)}>
              Annuler
            </Button>
            <Button type="submit" variant="primary" loading={selsLoading}>
              Enregistrer l&apos;apport
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
