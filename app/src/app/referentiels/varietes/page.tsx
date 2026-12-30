"use client";

import React, { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  Clock,
  Moon,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Sun,
  Tag,
  Thermometer,
  Trash2,
} from "lucide-react";
import type { PlageDeMois } from "@/db/schema/00-enums";
import type {
  CultureAvecEmplacements,
  VarieteEnrichie,
} from "@/modules/cultures-semences/queries";
import {
  Button,
  Card,
  EmptyState,
  Modal,
  ToastBanner,
  apiFetch,
  useToast,
} from "@/components/ui";
import {
  PlageMoisEditor,
  PlageMoisPreview,
} from "../_components/PlageMoisEditor";
import { ReferentielsHeader } from "../_components/ReferentielsHeader";

type EclairageOption = "inconnu" | "oui" | "non";

function toEclairageOption(val: boolean | null | undefined): EclairageOption {
  if (val === true) return "oui";
  if (val === false) return "non";
  return "inconnu";
}

function fromEclairageOption(val: EclairageOption): boolean | null {
  if (val === "oui") return true;
  if (val === "non") return false;
  return null;
}

function parseOptionalNumber(raw: string): number | null {
  const trimmed = raw.trim().replace(",", ".");
  if (!trimmed) return null;
  const num = Number(trimmed);
  return Number.isFinite(num) ? num : null;
}

function VarietesContent() {
  const toast = useToast();
  const searchParams = useSearchParams();
  const initialCultureId = searchParams.get("cultureId") ?? "";

  const [cultures, setCultures] = useState<CultureAvecEmplacements[]>([]);
  const [varietes, setVarietes] = useState<VarieteEnrichie[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [recherche, setRecherche] = useState("");
  const [filtreCultureId, setFiltreCultureId] = useState(initialCultureId);

  // Modale création / édition
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<VarieteEnrichie | null>(null);
  const [formCultureId, setFormCultureId] = useState("");
  const [formNom, setFormNom] = useState("");
  const [formPeriodeSemis, setFormPeriodeSemis] = useState<PlageDeMois[]>([]);
  const [formPeriodeRecolte, setFormPeriodeRecolte] = useState<PlageDeMois[]>(
    [],
  );
  const [formTempMin, setFormTempMin] = useState("");
  const [formTempMax, setFormTempMax] = useState("");
  const [formDureeMin, setFormDureeMin] = useState("");
  const [formDureeMax, setFormDureeMax] = useState("");
  const [formEclairage, setFormEclairage] =
    useState<EclairageOption>("inconnu");
  const [submitting, setSubmitting] = useState(false);

  // Suppression
  const [deletingVariete, setDeletingVariete] =
    useState<VarieteEnrichie | null>(null);
  const [deleting, setDeleting] = useState(false);

  const charger = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [culturesRes, varietesRes] = await Promise.all([
        apiFetch<{ items: CultureAvecEmplacements[] }>("/api/cultures"),
        apiFetch<{ items: VarieteEnrichie[] }>("/api/varietes"),
      ]);
      setCultures(culturesRes.items ?? []);
      setVarietes(varietesRes.items ?? []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Impossible de charger les variétés.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void charger();
  }, [charger]);

  const varietesFiltrees = useMemo(() => {
    const q = recherche.trim().toLocaleLowerCase("fr-FR");
    const cid = filtreCultureId ? Number(filtreCultureId) : null;
    return varietes.filter((v) => {
      if (cid && v.cultureId !== cid) return false;
      if (q) {
        const matchNom = v.nom.toLocaleLowerCase("fr-FR").includes(q);
        const matchCulture = v.cultureNom.toLocaleLowerCase("fr-FR").includes(q);
        if (!matchNom && !matchCulture) return false;
      }
      return true;
    });
  }, [varietes, recherche, filtreCultureId]);

  const ouvrirCreation = () => {
    setEditing(null);
    setFormCultureId(
      filtreCultureId || (cultures[0] ? String(cultures[0].id) : ""),
    );
    setFormNom("");
    setFormPeriodeSemis([]);
    setFormPeriodeRecolte([]);
    setFormTempMin("");
    setFormTempMax("");
    setFormDureeMin("");
    setFormDureeMax("");
    setFormEclairage("inconnu");
    setModalOpen(true);
  };

  const ouvrirEdition = (v: VarieteEnrichie) => {
    setEditing(v);
    setFormCultureId(String(v.cultureId));
    setFormNom(v.nom);
    setFormPeriodeSemis(v.periodeSemis ?? []);
    setFormPeriodeRecolte(v.periodeRecolte ?? []);
    setFormTempMin(
      v.temperatureGerminationMin != null
        ? String(v.temperatureGerminationMin)
        : "",
    );
    setFormTempMax(
      v.temperatureGerminationMax != null
        ? String(v.temperatureGerminationMax)
        : "",
    );
    setFormDureeMin(
      v.dureeGerminationMin != null ? String(v.dureeGerminationMin) : "",
    );
    setFormDureeMax(
      v.dureeGerminationMax != null ? String(v.dureeGerminationMax) : "",
    );
    setFormEclairage(toEclairageOption(v.eclairageGermination));
    setModalOpen(true);
  };

  const enregistrer = async (event: React.FormEvent) => {
    event.preventDefault();
    const nomNettoye = formNom.trim();
    const cultureIdNum = Number(formCultureId);
    if (!nomNettoye || !Number.isInteger(cultureIdNum) || cultureIdNum <= 0) {
      toast.error("Veuillez renseigner la culture et le nom de la variété.");
      return;
    }

    const tempMin = parseOptionalNumber(formTempMin);
    const tempMax = parseOptionalNumber(formTempMax);
    if (tempMin !== null && tempMax !== null && tempMin > tempMax) {
      toast.error(
        "La température minimale doit être inférieure ou égale à la température maximale.",
      );
      return;
    }

    const dureeMinRaw = parseOptionalNumber(formDureeMin);
    const dureeMaxRaw = parseOptionalNumber(formDureeMax);
    const dureeMin = dureeMinRaw !== null ? Math.round(dureeMinRaw) : null;
    const dureeMax = dureeMaxRaw !== null ? Math.round(dureeMaxRaw) : null;
    if (dureeMin !== null && dureeMax !== null && dureeMin > dureeMax) {
      toast.error(
        "La durée minimale de germination doit être inférieure ou égale à la durée maximale.",
      );
      return;
    }

    const payload = {
      nom: nomNettoye,
      cultureId: cultureIdNum,
      periodeSemis: formPeriodeSemis.length > 0 ? formPeriodeSemis : null,
      periodeRecolte: formPeriodeRecolte.length > 0 ? formPeriodeRecolte : null,
      temperatureGerminationMin: tempMin,
      temperatureGerminationMax: tempMax,
      eclairageGermination: fromEclairageOption(formEclairage),
      dureeGerminationMin: dureeMin,
      dureeGerminationMax: dureeMax,
    };

    setSubmitting(true);
    try {
      if (editing) {
        await apiFetch(`/api/varietes/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        toast.success(`Variété « ${nomNettoye} » mise à jour.`);
      } else {
        await apiFetch("/api/varietes", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        toast.success(`Variété « ${nomNettoye} » créée.`);
      }
      setModalOpen(false);
      await charger();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Erreur lors de l'enregistrement de la variété.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const confirmerSuppression = async () => {
    if (!deletingVariete) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/varietes/${deletingVariete.id}`, {
        method: "DELETE",
      });
      toast.success(`Variété « ${deletingVariete.nom} » supprimée.`);
      setDeletingVariete(null);
      await charger();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Impossible de supprimer cette variété.",
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <ReferentielsHeader
        title="Variétés"
        description="Paramètres agronomiques par variété : périodes de semis et de récolte (avec retour sur l'année), températures, durée et éclairage de germination."
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              loading={loading}
              icon={<RefreshCw className="h-4 w-4" />}
              onClick={() => void charger()}
            >
              Actualiser
            </Button>
            <Button
              variant="primary"
              size="sm"
              icon={<Plus className="h-4 w-4" />}
              onClick={ouvrirCreation}
              disabled={cultures.length === 0}
            >
              Nouvelle variété
            </Button>
          </>
        }
      />

      {error && (
        <ToastBanner
          type="error"
          message={error}
          onClose={() => setError(null)}
        />
      )}

      {/* Filtres */}
      <Card padding="sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--color-ink-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder="Rechercher par nom de variété ou culture…"
              className="w-full rounded-xl border border-[var(--color-border)] bg-white py-2 pr-3 pl-9 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-ink-muted)] focus:border-[var(--color-foret)] focus:outline-none"
            />
          </div>

          <label className="flex items-center gap-2 text-xs font-semibold text-[var(--color-ink-muted)]">
            <span>Culture</span>
            <select
              value={filtreCultureId}
              onChange={(e) => setFiltreCultureId(e.target.value)}
              className="min-w-48 rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm font-medium text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
            >
              <option value="">Toutes les cultures</option>
              {cultures.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.nom}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="mt-2 text-xs text-[var(--color-ink-muted)]">
          {loading
            ? "Chargement des variétés…"
            : `${varietesFiltrees.length} variété(s) affichée(s) sur ${varietes.length}.`}
        </p>
      </Card>

      {/* Liste */}
      {!loading && varietesFiltrees.length === 0 ? (
        <EmptyState
          title="Aucune variété enregistrée"
          description="Créez une variété manuellement ou utilisez l'Assistant Import IA pour extraire une fiche fournisseur."
          icon={<Tag className="h-5 w-5" />}
          action={
            <Button
              variant="primary"
              size="sm"
              icon={<Plus className="h-4 w-4" />}
              onClick={ouvrirCreation}
              disabled={cultures.length === 0}
            >
              Créer une variété
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {varietesFiltrees.map((v) => {
            const tempTexte =
              v.temperatureGerminationMin != null &&
              v.temperatureGerminationMax != null
                ? `${v.temperatureGerminationMin} – ${v.temperatureGerminationMax} °C`
                : v.temperatureGerminationMin != null
                  ? `≥ ${v.temperatureGerminationMin} °C`
                  : v.temperatureGerminationMax != null
                    ? `≤ ${v.temperatureGerminationMax} °C`
                    : "Non renseignée";

            const dureeTexte =
              v.dureeGerminationMin != null && v.dureeGerminationMax != null
                ? `${v.dureeGerminationMin} – ${v.dureeGerminationMax} j`
                : v.dureeGerminationMin != null
                  ? `≥ ${v.dureeGerminationMin} j`
                  : v.dureeGerminationMax != null
                    ? `≤ ${v.dureeGerminationMax} j`
                    : "Non renseignée";

            return (
              <Card key={v.id} className="flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-lg bg-[var(--color-foret-light)] px-2 py-0.5 text-xs font-semibold text-[var(--color-foret)]">
                          {v.cultureNom}
                        </span>
                        <span className="text-xs text-[var(--color-ink-muted)]">
                          Unité : {v.uniteRecolte}
                        </span>
                      </div>
                      <h2 className="mt-1 text-lg font-bold text-[var(--color-ink)]">
                        {v.nom}
                      </h2>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        variant="secondary"
                        size="xs"
                        icon={<Pencil className="h-3.5 w-3.5" />}
                        onClick={() => ouvrirEdition(v)}
                      >
                        Modifier
                      </Button>
                      <Button
                        variant="ghost"
                        size="xs"
                        aria-label={`Supprimer ${v.nom}`}
                        onClick={() => setDeletingVariete(v)}
                        className="text-red-600 hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </div>

                  {/* Caractéristiques germination */}
                  <div className="grid grid-cols-1 gap-2 rounded-xl bg-[var(--color-surface)] p-2.5 text-xs sm:grid-cols-3">
                    <div className="flex items-center gap-1.5">
                      <Thermometer className="h-3.5 w-3.5 shrink-0 text-[var(--color-eau)]" />
                      <div>
                        <p className="text-[10px] text-[var(--color-ink-muted)]">
                          Température germ.
                        </p>
                        <p className="font-semibold text-[var(--color-ink)]">
                          {tempTexte}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 shrink-0 text-[var(--color-foret)]" />
                      <div>
                        <p className="text-[10px] text-[var(--color-ink-muted)]">
                          Durée germ.
                        </p>
                        <p className="font-semibold text-[var(--color-ink)]">
                          {dureeTexte}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      {v.eclairageGermination === true ? (
                        <Sun className="h-3.5 w-3.5 shrink-0 text-[var(--color-ambre)]" />
                      ) : (
                        <Moon className="h-3.5 w-3.5 shrink-0 text-[var(--color-ink-muted)]" />
                      )}
                      <div>
                        <p className="text-[10px] text-[var(--color-ink-muted)]">
                          Éclairage germ.
                        </p>
                        <p className="font-semibold text-[var(--color-ink)]">
                          {v.eclairageGermination === true
                            ? "Oui (lumière)"
                            : v.eclairageGermination === false
                              ? "Non (obscurité)"
                              : "Non renseigné"}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Périodes semis & récolte sur 12 mois */}
                  <div className="space-y-2.5">
                    <PlageMoisPreview
                      label="Période de semis"
                      plages={v.periodeSemis}
                      accent="pousse"
                      compact
                    />
                    <PlageMoisPreview
                      label="Période de récolte"
                      plages={v.periodeRecolte}
                      accent="ambre"
                      compact
                    />
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Modale Création / Édition Variété */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Modifier « ${editing.nom} »` : "Nouvelle variété"}
        description="Renseignez la culture associée, les périodes de semis/récolte et les conditions de germination."
        size="lg"
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setModalOpen(false)}
              disabled={submitting}
            >
              Annuler
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={submitting}
              type="submit"
              form="variete-form"
            >
              {editing ? "Enregistrer" : "Créer la variété"}
            </Button>
          </>
        }
      >
        <form id="variete-form" onSubmit={enregistrer} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[var(--color-ink)]">
                Culture *
              </span>
              <select
                required
                value={formCultureId}
                onChange={(e) => setFormCultureId(e.target.value)}
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm font-medium text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
              >
                <option value="">Sélectionner une culture…</option>
                {cultures.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.nom} ({c.uniteRecolte})
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[var(--color-ink)]">
                Nom de la variété *
              </span>
              <input
                type="text"
                required
                value={formNom}
                onChange={(e) => setFormNom(e.target.value)}
                placeholder="Ex. Batavia Dorée de Printemps"
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
              />
            </label>
          </div>

          <PlageMoisEditor
            label="Période de semis"
            value={formPeriodeSemis}
            onChange={setFormPeriodeSemis}
            accent="pousse"
            helperText="Vous pouvez ajouter plusieurs plages (y compris à cheval sur l'hiver, ex. oct. → mars)."
          />

          <PlageMoisEditor
            label="Période de récolte"
            value={formPeriodeRecolte}
            onChange={setFormPeriodeRecolte}
            accent="ambre"
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]/70 p-3">
              <p className="text-xs font-semibold text-[var(--color-ink)]">
                Température de germination (°C)
              </p>
              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="text-[11px] text-[var(--color-ink-muted)]">
                    Min (°C)
                  </span>
                  <input
                    type="number"
                    step="0.5"
                    min={-20}
                    max={60}
                    value={formTempMin}
                    onChange={(e) => setFormTempMin(e.target.value)}
                    placeholder="15"
                    className="w-full rounded-lg border border-[var(--color-border)] bg-white px-2.5 py-1.5 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] text-[var(--color-ink-muted)]">
                    Max (°C)
                  </span>
                  <input
                    type="number"
                    step="0.5"
                    min={-20}
                    max={60}
                    value={formTempMax}
                    onChange={(e) => setFormTempMax(e.target.value)}
                    placeholder="22"
                    className="w-full rounded-lg border border-[var(--color-border)] bg-white px-2.5 py-1.5 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
                  />
                </label>
              </div>
            </div>

            <div className="space-y-2 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]/70 p-3">
              <p className="text-xs font-semibold text-[var(--color-ink)]">
                Durée de germination (jours)
              </p>
              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="text-[11px] text-[var(--color-ink-muted)]">
                    Min (jours)
                  </span>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={formDureeMin}
                    onChange={(e) => setFormDureeMin(e.target.value)}
                    placeholder="5"
                    className="w-full rounded-lg border border-[var(--color-border)] bg-white px-2.5 py-1.5 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] text-[var(--color-ink-muted)]">
                    Max (jours)
                  </span>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={formDureeMax}
                    onChange={(e) => setFormDureeMax(e.target.value)}
                    placeholder="12"
                    className="w-full rounded-lg border border-[var(--color-border)] bg-white px-2.5 py-1.5 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
                  />
                </label>
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="text-xs font-semibold text-[var(--color-ink)]">
              Éclairage pour la germination
            </span>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { value: "oui", label: "Oui (lumière)" },
                  { value: "non", label: "Non (noir)" },
                  { value: "inconnu", label: "Non renseigné" },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setFormEclairage(opt.value)}
                  className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                    formEclairage === opt.value
                      ? "border-[var(--color-foret)] bg-[var(--color-foret)] text-white"
                      : "border-[var(--color-border)] bg-white text-[var(--color-ink)] hover:bg-[var(--color-foret-light)]"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </form>
      </Modal>

      {/* Modale suppression */}
      <Modal
        open={Boolean(deletingVariete)}
        onClose={() => setDeletingVariete(null)}
        title="Supprimer la variété"
        description={
          deletingVariete
            ? `Voulez-vous supprimer « ${deletingVariete.nom} » (${deletingVariete.cultureNom}) ?`
            : undefined
        }
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setDeletingVariete(null)}
              disabled={deleting}
            >
              Annuler
            </Button>
            <Button
              variant="danger"
              size="sm"
              loading={deleting}
              onClick={() => void confirmerSuppression()}
            >
              Supprimer
            </Button>
          </>
        }
      >
        <p className="text-sm text-[var(--color-ink-muted)]">
          La suppression est bloquée si cette variété est déjà référencée par un
          lot de graines, un plant, un plan ou un gaspillage.
        </p>
      </Modal>
    </div>
  );
}

export default function VarietesPage() {
  return (
    <Suspense
      fallback={
        <div className="py-12 text-center text-sm text-[var(--color-ink-muted)]">
          Chargement des variétés…
        </div>
      }
    >
      <VarietesContent />
    </Suspense>
  );
}
