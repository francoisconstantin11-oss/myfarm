"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeftRight,
  GitCompareArrows,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import type {
  AssociationSymbiotiqueEnrichie,
  CultureAvecEmplacements,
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
import { ReferentielsHeader } from "../_components/ReferentielsHeader";

export default function SymbiosesPage() {
  const toast = useToast();

  const [cultures, setCultures] = useState<CultureAvecEmplacements[]>([]);
  const [symbioses, setSymbioses] = useState<AssociationSymbiotiqueEnrichie[]>(
    [],
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [recherche, setRecherche] = useState("");
  const [filtreCultureId, setFiltreCultureId] = useState("");

  // Modale création / édition
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] =
    useState<AssociationSymbiotiqueEnrichie | null>(null);
  const [cultureAId, setCultureAId] = useState("");
  const [cultureBId, setCultureBId] = useState("");
  const [benefice, setBenefice] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Modale suppression
  const [deletingItem, setDeletingItem] =
    useState<AssociationSymbiotiqueEnrichie | null>(null);
  const [deleting, setDeleting] = useState(false);

  const charger = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [culturesRes, symbiosesRes] = await Promise.all([
        apiFetch<{ items: CultureAvecEmplacements[] }>("/api/cultures"),
        apiFetch<{ items: AssociationSymbiotiqueEnrichie[] }>("/api/symbioses"),
      ]);
      setCultures(culturesRes.items ?? []);
      setSymbioses(symbiosesRes.items ?? []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Impossible de charger les associations symbiotiques.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void charger();
  }, [charger]);

  const symbiosesFiltrees = useMemo(() => {
    const q = recherche.trim().toLocaleLowerCase("fr-FR");
    const cid = filtreCultureId ? Number(filtreCultureId) : null;
    return symbioses.filter((s) => {
      if (cid && s.cultureAId !== cid && s.cultureBId !== cid) return false;
      if (q) {
        const hay = `${s.cultureANom} ${s.cultureBNom} ${s.benefice ?? ""}`.toLocaleLowerCase("fr-FR");
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [symbioses, recherche, filtreCultureId]);

  const ouvrirCreation = () => {
    setEditing(null);
    setCultureAId(
      filtreCultureId || (cultures[0] ? String(cultures[0].id) : ""),
    );
    setCultureBId(cultures[1] ? String(cultures[1].id) : "");
    setBenefice("");
    setModalOpen(true);
  };

  const ouvrirEdition = (item: AssociationSymbiotiqueEnrichie) => {
    setEditing(item);
    setCultureAId(String(item.cultureAId));
    setCultureBId(String(item.cultureBId));
    setBenefice(item.benefice ?? "");
    setModalOpen(true);
  };

  const enregistrer = async (event: React.FormEvent) => {
    event.preventDefault();
    const idA = Number(cultureAId);
    const idB = Number(cultureBId);
    if (!idA || !idB) {
      toast.error("Veuillez sélectionner deux cultures.");
      return;
    }
    if (idA === idB) {
      toast.error(
        "Une association symbiotique doit relier deux cultures différentes.",
      );
      return;
    }

    const payload = {
      cultureAId: idA,
      cultureBId: idB,
      benefice: benefice.trim() ? benefice.trim() : null,
    };

    setSubmitting(true);
    try {
      if (editing) {
        await apiFetch(`/api/symbioses/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        toast.success("Association symbiotique mise à jour.");
      } else {
        await apiFetch("/api/symbioses", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        toast.success("Association symbiotique créée.");
      }
      setModalOpen(false);
      await charger();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Erreur lors de l'enregistrement de la symbiose.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const confirmerSuppression = async () => {
    if (!deletingItem) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/symbioses/${deletingItem.id}`, {
        method: "DELETE",
      });
      toast.success("Association symbiotique supprimée.");
      setDeletingItem(null);
      await charger();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Impossible de supprimer cette association.",
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <ReferentielsHeader
        title="Associations symbiotiques"
        description="Associations bénéfiques entre deux cultures (répulsion des nuisibles, entraide) exploitées pour regrouper les plants dans les emplacements."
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
              disabled={cultures.length < 2}
            >
              Nouvelle symbiose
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
              placeholder="Rechercher par culture ou bénéfice (ex. basilic, pucerons…)"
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
            ? "Chargement des associations…"
            : `${symbiosesFiltrees.length} association(s) affichée(s) sur ${symbioses.length}.`}
        </p>
      </Card>

      {!loading && symbiosesFiltrees.length === 0 ? (
        <EmptyState
          title="Aucune association symbiotique"
          description="Ajoutez une paire de cultures compagnes pour guider la planification d'occupation."
          icon={<GitCompareArrows className="h-5 w-5" />}
          action={
            <Button
              variant="primary"
              size="sm"
              icon={<Plus className="h-4 w-4" />}
              onClick={ouvrirCreation}
              disabled={cultures.length < 2}
            >
              Ajouter une symbiose
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {symbiosesFiltrees.map((item) => (
            <Card
              key={item.id}
              padding="sm"
              className="flex flex-col justify-between gap-3"
            >
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-lg bg-[var(--color-foret-light)] px-2.5 py-1 text-sm font-bold text-[var(--color-foret-dark)]">
                    {item.cultureANom}
                  </span>
                  <ArrowLeftRight
                    className="h-4 w-4 text-[var(--color-eau)]"
                    aria-hidden="true"
                  />
                  <span className="rounded-lg bg-[var(--color-pousse-light)] px-2.5 py-1 text-sm font-bold text-[#245B1D]">
                    {item.cultureBNom}
                  </span>
                </div>
                <p className="text-sm text-[var(--color-ink-muted)]">
                  {item.benefice ? (
                    item.benefice
                  ) : (
                    <span className="italic">
                      Bénéfice non détaillé
                    </span>
                  )}
                </p>
              </div>

              <div className="flex items-center justify-end gap-1 border-t border-[var(--color-border)] pt-2">
                <Button
                  variant="secondary"
                  size="xs"
                  icon={<Pencil className="h-3.5 w-3.5" />}
                  onClick={() => ouvrirEdition(item)}
                >
                  Modifier
                </Button>
                <Button
                  variant="ghost"
                  size="xs"
                  aria-label={`Supprimer l'association ${item.cultureANom} - ${item.cultureBNom}`}
                  onClick={() => setDeletingItem(item)}
                  className="text-red-600 hover:bg-red-50 hover:text-red-700"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Modale Création / Édition */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={
          editing
            ? "Modifier l'association symbiotique"
            : "Nouvelle association symbiotique"
        }
        description="Reliez deux cultures différentes qui se protègent ou se stimulent mutuellement."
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
              form="symbiose-form"
            >
              {editing ? "Enregistrer" : "Créer"}
            </Button>
          </>
        }
      >
        <form id="symbiose-form" onSubmit={enregistrer} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[var(--color-ink)]">
                Culture A *
              </span>
              <select
                required
                value={cultureAId}
                onChange={(e) => setCultureAId(e.target.value)}
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm font-medium text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
              >
                <option value="">Sélectionner…</option>
                {cultures.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.nom}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[var(--color-ink)]">
                Culture B *
              </span>
              <select
                required
                value={cultureBId}
                onChange={(e) => setCultureBId(e.target.value)}
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm font-medium text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
              >
                <option value="">Sélectionner…</option>
                {cultures.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.nom}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[var(--color-ink)]">
              Bénéfice agronomique (optionnel)
            </span>
            <textarea
              rows={3}
              value={benefice}
              onChange={(e) => setBenefice(e.target.value)}
              placeholder="Ex. Le basilic repousse les mouches blanches et pucerons sur la tomate."
              className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
            />
          </label>
        </form>
      </Modal>

      {/* Modale suppression */}
      <Modal
        open={Boolean(deletingItem)}
        onClose={() => setDeletingItem(null)}
        title="Supprimer l'association symbiotique"
        description={
          deletingItem
            ? `Supprimer l'association entre « ${deletingItem.cultureANom} » et « ${deletingItem.cultureBNom} » ?`
            : undefined
        }
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setDeletingItem(null)}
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
          Cette action retire uniquement le lien symbiotique dans le
          référentiel.
        </p>
      </Modal>
    </div>
  );
}
