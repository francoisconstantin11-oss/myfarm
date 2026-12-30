"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Building2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import type { FournisseurRecord } from "@/modules/cultures-semences/queries";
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

export default function FournisseursPage() {
  const toast = useToast();

  const [fournisseurs, setFournisseurs] = useState<FournisseurRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [recherche, setRecherche] = useState("");

  // Modale création / édition
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<FournisseurRecord | null>(null);
  const [formNom, setFormNom] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Modale suppression
  const [deletingItem, setDeletingItem] = useState<FournisseurRecord | null>(
    null,
  );
  const [deleting, setDeleting] = useState(false);

  const charger = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ items: FournisseurRecord[] }>(
        "/api/fournisseurs",
      );
      setFournisseurs(res.items ?? []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Impossible de charger les fournisseurs.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void charger();
  }, [charger]);

  const filtres = useMemo(() => {
    const q = recherche.trim().toLocaleLowerCase("fr-FR");
    if (!q) return fournisseurs;
    return fournisseurs.filter((f) =>
      f.nom.toLocaleLowerCase("fr-FR").includes(q),
    );
  }, [fournisseurs, recherche]);

  const ouvrirCreation = () => {
    setEditing(null);
    setFormNom("");
    setModalOpen(true);
  };

  const ouvrirEdition = (item: FournisseurRecord) => {
    setEditing(item);
    setFormNom(item.nom);
    setModalOpen(true);
  };

  const enregistrer = async (event: React.FormEvent) => {
    event.preventDefault();
    const nomNettoye = formNom.trim();
    if (!nomNettoye) {
      toast.error("Le nom du fournisseur est obligatoire.");
      return;
    }

    setSubmitting(true);
    try {
      if (editing) {
        await apiFetch(`/api/fournisseurs/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify({ nom: nomNettoye }),
        });
        toast.success(`Fournisseur « ${nomNettoye} » mis à jour.`);
      } else {
        await apiFetch("/api/fournisseurs", {
          method: "POST",
          body: JSON.stringify({ nom: nomNettoye }),
        });
        toast.success(`Fournisseur « ${nomNettoye} » créé.`);
      }
      setModalOpen(false);
      await charger();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Erreur lors de l'enregistrement du fournisseur.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const confirmerSuppression = async () => {
    if (!deletingItem) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/fournisseurs/${deletingItem.id}`, {
        method: "DELETE",
      });
      toast.success(`Fournisseur « ${deletingItem.nom} » supprimé.`);
      setDeletingItem(null);
      await charger();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Impossible de supprimer ce fournisseur.",
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <ReferentielsHeader
        title="Fournisseurs"
        description="Référentiel des semenciers, pépinières et jardineries utilisés dans vos lots de graines, plants achetés et achats à réaliser."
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
              Nouveau fournisseur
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
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--color-ink-muted)]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
            placeholder="Rechercher un fournisseur (ex. Kokopelli, Biaugerme, Ferme de Sainte Marthe…)"
            className="w-full rounded-xl border border-[var(--color-border)] bg-white py-2 pr-3 pl-9 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-ink-muted)] focus:border-[var(--color-foret)] focus:outline-none"
          />
        </div>
        <p className="mt-2 text-xs text-[var(--color-ink-muted)]">
          {loading
            ? "Chargement des fournisseurs…"
            : `${filtres.length} fournisseur(s) affiché(s) sur ${fournisseurs.length}.`}
        </p>
      </Card>

      {!loading && filtres.length === 0 ? (
        <EmptyState
          title="Aucun fournisseur"
          description="Ajoutez vos semenciers ou pépinières pour suivre l'origine de vos lots de graines et plants achetés."
          icon={<Building2 className="h-5 w-5" />}
          action={
            <Button
              variant="primary"
              size="sm"
              icon={<Plus className="h-4 w-4" />}
              onClick={ouvrirCreation}
            >
              Ajouter un fournisseur
            </Button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtres.map((f) => (
            <Card
              key={f.id}
              padding="sm"
              className="flex items-center justify-between gap-3"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[var(--color-bois-light)] text-[var(--color-bois)]">
                  <Building2 className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-sm font-bold text-[var(--color-ink)] sm:text-base">
                    {f.nom}
                  </h2>
                  <p className="text-[11px] text-[var(--color-ink-muted)]">
                    Réf. #{f.id}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <Button
                  variant="secondary"
                  size="xs"
                  icon={<Pencil className="h-3.5 w-3.5" />}
                  onClick={() => ouvrirEdition(f)}
                >
                  Modifier
                </Button>
                <Button
                  variant="ghost"
                  size="xs"
                  aria-label={`Supprimer ${f.nom}`}
                  onClick={() => setDeletingItem(f)}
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
          editing ? `Modifier « ${editing.nom} »` : "Nouveau fournisseur"
        }
        description="Saisissez le nom du semencier, de la pépinière ou de la jardinerie."
        size="sm"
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
              form="fournisseur-form"
            >
              {editing ? "Enregistrer" : "Créer"}
            </Button>
          </>
        }
      >
        <form id="fournisseur-form" onSubmit={enregistrer} className="space-y-3">
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[var(--color-ink)]">
              Nom du fournisseur *
            </span>
            <input
              type="text"
              required
              autoFocus
              value={formNom}
              onChange={(e) => setFormNom(e.target.value)}
              placeholder="Ex. La Ferme de Sainte Marthe"
              className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
            />
          </label>
        </form>
      </Modal>

      {/* Modale suppression */}
      <Modal
        open={Boolean(deletingItem)}
        onClose={() => setDeletingItem(null)}
        title="Supprimer le fournisseur"
        description={
          deletingItem
            ? `Voulez-vous supprimer « ${deletingItem.nom} » ?`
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
          La suppression est impossible si ce fournisseur est encore référencé
          par un lot de graines, un plant acheté ou un achat à réaliser.
        </p>
      </Modal>
    </div>
  );
}
