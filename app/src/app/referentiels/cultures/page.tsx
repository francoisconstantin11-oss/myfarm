"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Sprout,
  Tag,
  Trash2,
} from "lucide-react";
import {
  TYPES_EMPLACEMENT_ADAPTE,
  UNITES_RECOLTE,
  type TypeEmplacementAdapte,
  type UniteRecolte,
} from "@/db/schema/00-enums";
import type { CultureAvecEmplacements } from "@/modules/cultures-semences/queries";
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
  BADGE_EMPLACEMENT_CLASSES,
  EmplacementsAdaptesEditor,
  LABELS_EMPLACEMENT_ADAPTE,
  type EmplacementAdapteItem,
} from "../_components/EmplacementsAdaptesEditor";
import { ReferentielsHeader } from "../_components/ReferentielsHeader";

type FiltreSupport = "tous" | "aucun" | TypeEmplacementAdapte;

export default function CulturesPage() {
  const toast = useToast();

  const [cultures, setCultures] = useState<CultureAvecEmplacements[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [recherche, setRecherche] = useState("");
  const [filtreSupport, setFiltreSupport] = useState<FiltreSupport>("tous");

  // Modale création / édition
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCulture, setEditingCulture] =
    useState<CultureAvecEmplacements | null>(null);
  const [formNom, setFormNom] = useState("");
  const [formUnite, setFormUnite] = useState<UniteRecolte>("g");
  const [formEmplacements, setFormEmplacements] = useState<
    EmplacementAdapteItem[]
  >([]);
  const [submitting, setSubmitting] = useState(false);

  // Modale suppression
  const [deletingCulture, setDeletingCulture] =
    useState<CultureAvecEmplacements | null>(null);
  const [deleting, setDeleting] = useState(false);

  const charger = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ items: CultureAvecEmplacements[] }>(
        "/api/cultures",
      );
      setCultures(res.items ?? []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Impossible de charger les cultures.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void charger();
  }, [charger]);

  const culturesFiltrees = useMemo(() => {
    const q = recherche.trim().toLocaleLowerCase("fr-FR");
    return cultures.filter((c) => {
      if (q && !c.nom.toLocaleLowerCase("fr-FR").includes(q)) {
        return false;
      }
      if (filtreSupport === "aucun") {
        return c.emplacementsAdaptes.length === 0;
      }
      if (filtreSupport !== "tous") {
        return c.emplacementsAdaptes.some(
          (e) => e.typeEmplacement === filtreSupport,
        );
      }
      return true;
    });
  }, [cultures, recherche, filtreSupport]);

  const ouvrirCreation = () => {
    setEditingCulture(null);
    setFormNom("");
    setFormUnite("g");
    setFormEmplacements([]);
    setModalOpen(true);
  };

  const ouvrirEdition = (c: CultureAvecEmplacements) => {
    setEditingCulture(c);
    setFormNom(c.nom);
    setFormUnite(c.uniteRecolte);
    setFormEmplacements(
      [...c.emplacementsAdaptes]
        .sort((a, b) => a.preference - b.preference)
        .map((e, idx) => ({
          typeEmplacement: e.typeEmplacement,
          preference: idx + 1,
        })),
    );
    setModalOpen(true);
  };

  const enregistrer = async (event: React.FormEvent) => {
    event.preventDefault();
    const nomNettoye = formNom.trim();
    if (!nomNettoye) {
      toast.error("Le nom de la culture est obligatoire.");
      return;
    }

    setSubmitting(true);
    try {
      let cultureId: number;
      if (editingCulture) {
        await apiFetch(`/api/cultures/${editingCulture.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            nom: nomNettoye,
            uniteRecolte: formUnite,
          }),
        });
        cultureId = editingCulture.id;
      } else {
        const created = await apiFetch<{ id: number }>("/api/cultures", {
          method: "POST",
          body: JSON.stringify({
            nom: nomNettoye,
            uniteRecolte: formUnite,
          }),
        });
        cultureId = created.id;
      }

      // Synchronisation complète des emplacements adaptés (godet, seau, zone de bac)
      await apiFetch(`/api/cultures/${cultureId}/emplacements-adaptes`, {
        method: "PUT",
        body: JSON.stringify({
          emplacements: formEmplacements.map((item, idx) => ({
            typeEmplacement: item.typeEmplacement,
            preference: idx + 1,
          })),
        }),
      });

      toast.success(
        editingCulture
          ? `Culture « ${nomNettoye} » mise à jour.`
          : `Culture « ${nomNettoye} » créée.`,
      );
      setModalOpen(false);
      await charger();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Erreur lors de l'enregistrement de la culture.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const confirmerSuppression = async () => {
    if (!deletingCulture) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/cultures/${deletingCulture.id}`, {
        method: "DELETE",
      });
      toast.success(`Culture « ${deletingCulture.nom} » supprimée.`);
      setDeletingCulture(null);
      await charger();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Impossible de supprimer cette culture.",
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <ReferentielsHeader
        title="Cultures & Emplacements adaptés"
        description="Référentiel des espèces cultivées, de leur unité de récolte (g, kg, pièce) et des supports de croissance compatibles par ordre de préférence."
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
            >
              Nouvelle culture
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

      {/* Barre de recherche et filtres */}
      <Card padding="sm">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--color-ink-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder="Rechercher une culture (ex. laitue, basilic, tomate, fraise…)"
              className="w-full rounded-xl border border-[var(--color-border)] bg-white py-2 pr-3 pl-9 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-ink-muted)] focus:border-[var(--color-foret)] focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { value: "tous", label: "Tous supports" },
                ...TYPES_EMPLACEMENT_ADAPTE.map((t) => ({
                  value: t,
                  label: LABELS_EMPLACEMENT_ADAPTE[t],
                })),
                { value: "aucun", label: "Sans support" },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                type="button"
                onClick={() => setFiltreSupport(opt.value)}
                className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  filtreSupport === opt.value
                    ? "border-[var(--color-foret)] bg-[var(--color-foret)] text-white"
                    : "border-[var(--color-border)] bg-white text-[var(--color-ink-muted)] hover:bg-[var(--color-foret-light)] hover:text-[var(--color-foret)]"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
        <p className="mt-2 text-xs text-[var(--color-ink-muted)]">
          {loading
            ? "Chargement des cultures…"
            : `${culturesFiltrees.length} culture(s) affichée(s) sur ${cultures.length}.`}
        </p>
      </Card>

      {/* Liste des cultures */}
      {!loading && culturesFiltrees.length === 0 ? (
        <EmptyState
          title="Aucune culture trouvée"
          description="Modifiez votre recherche ou créez une nouvelle culture."
          icon={<Sprout className="h-5 w-5" />}
          action={
            <Button
              variant="primary"
              size="sm"
              icon={<Plus className="h-4 w-4" />}
              onClick={ouvrirCreation}
            >
              Créer une culture
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {culturesFiltrees.map((c) => {
            const emplacements = [...c.emplacementsAdaptes].sort(
              (a, b) => a.preference - b.preference,
            );
            return (
              <Card
                key={c.id}
                padding="sm"
                className="flex flex-col justify-between gap-3"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="truncate text-base font-bold text-[var(--color-ink)]">
                        {c.nom}
                      </h2>
                      <p className="text-xs text-[var(--color-ink-muted)]">
                        Unité de récolte :{" "}
                        <span className="font-semibold text-[var(--color-foret)]">
                          {c.uniteRecolte}
                        </span>
                      </p>
                    </div>
                    <span className="shrink-0 rounded-lg bg-[var(--color-surface)] px-2 py-0.5 text-xs font-semibold text-[var(--color-ink-muted)]">
                      {c.uniteRecolte}
                    </span>
                  </div>

                  <div>
                    <p className="mb-1 text-[11px] font-semibold tracking-wide text-[var(--color-ink-muted)] uppercase">
                      Emplacements adaptés
                    </p>
                    {emplacements.length === 0 ? (
                      <span className="inline-block rounded-lg border border-dashed border-[var(--color-border)] px-2 py-0.5 text-xs text-[var(--color-ink-muted)] italic">
                        Aucun support défini
                      </span>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {emplacements.map((emp) => (
                          <span
                            key={emp.id}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-xs font-semibold ${BADGE_EMPLACEMENT_CLASSES[emp.typeEmplacement]}`}
                          >
                            <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-white/80 text-[10px] font-bold text-[var(--color-ink)]">
                              {emp.preference}
                            </span>
                            <span>{emp.typeEmplacement}</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-[var(--color-border)] pt-2.5">
                  <Link
                    href={`/referentiels/varietes?cultureId=${c.id}`}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--color-foret)] hover:underline"
                  >
                    <Tag className="h-3.5 w-3.5" />
                    <span>Voir variétés</span>
                  </Link>
                  <div className="flex items-center gap-1">
                    <Button
                      variant="secondary"
                      size="xs"
                      icon={<Pencil className="h-3.5 w-3.5" />}
                      onClick={() => ouvrirEdition(c)}
                    >
                      Modifier
                    </Button>
                    <Button
                      variant="ghost"
                      size="xs"
                      aria-label={`Supprimer ${c.nom}`}
                      onClick={() => setDeletingCulture(c)}
                      className="text-red-600 hover:bg-red-50 hover:text-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {/* Modale Création / Édition Culture & Emplacements adaptés */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editingCulture
            ? `Modifier « ${editingCulture.nom} »`
            : "Nouvelle culture"
        }
        description="Définissez le nom, l'unité de récolte et les emplacements de croissance compatibles par ordre de préférence."
        size="md"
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
              form="culture-form"
            >
              {editingCulture ? "Enregistrer" : "Créer la culture"}
            </Button>
          </>
        }
      >
        <form id="culture-form" onSubmit={enregistrer} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="block space-y-1 sm:col-span-2">
              <span className="text-xs font-semibold text-[var(--color-ink)]">
                Nom de la culture *
              </span>
              <input
                type="text"
                required
                value={formNom}
                onChange={(e) => setFormNom(e.target.value)}
                placeholder="Ex. Laitue, Basilic, Tomate cerise"
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[var(--color-ink)]">
                Unité de récolte *
              </span>
              <select
                value={formUnite}
                onChange={(e) => setFormUnite(e.target.value as UniteRecolte)}
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm font-medium text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
              >
                {UNITES_RECOLTE.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <EmplacementsAdaptesEditor
            value={formEmplacements}
            onChange={setFormEmplacements}
          />
        </form>
      </Modal>

      {/* Modale confirmation suppression */}
      <Modal
        open={Boolean(deletingCulture)}
        onClose={() => setDeletingCulture(null)}
        title="Supprimer la culture"
        description={
          deletingCulture
            ? `Voulez-vous vraiment supprimer « ${deletingCulture.nom} » ? Cette action est impossible si des variétés y sont encore rattachées.`
            : undefined
        }
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setDeletingCulture(null)}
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
          Les emplacements adaptés associés à cette culture seront également
          retirés.
        </p>
      </Modal>
    </div>
  );
}
