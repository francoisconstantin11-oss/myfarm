"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Flower2,
  Info,
  Layers,
  Minus,
  Package,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Sprout,
  Trash2,
} from "lucide-react";
import {
  ORIGINES_LOT,
  TYPES_SEMENCE,
  UNITES_QUANTITE_GRAINES,
  type OrigineLot,
  type TypeSemence,
  type UniteQuantiteGraines,
} from "@/db/schema/00-enums";
import type {
  ConsommableStock,
  FournisseurRecord,
  LotGrainesStock,
  StocksSynthese,
  VarieteEnrichie,
} from "@/modules/cultures-semences/queries";
import type { PlantEnrichi } from "@/modules/plants/queries";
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
import { ReferentielsHeader } from "../_components/ReferentielsHeader";

export default function StocksPage() {
  const toast = useToast();

  const [stocks, setStocks] = useState<StocksSynthese | null>(null);
  const [varietes, setVarietes] = useState<VarieteEnrichie[]>([]);
  const [fournisseurs, setFournisseurs] = useState<FournisseurRecord[]>([]);
  const [plantsGraines, setPlantsGraines] = useState<PlantEnrichi[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filtres lots de graines
  const [recherche, setRecherche] = useState("");
  const [filtreOrigine, setFiltreOrigine] = useState<"" | OrigineLot>("");
  const [filtreTypeSemence, setFiltreTypeSemence] = useState<"" | TypeSemence>(
    "",
  );
  const [filtreFournisseurId, setFiltreFournisseurId] = useState("");

  // Édition consommable
  const [editingConso, setEditingConso] = useState<ConsommableStock | null>(
    null,
  );
  const [consoStock, setConsoStock] = useState("");
  const [consoSeuil, setConsoSeuil] = useState("");
  const [savingConso, setSavingConso] = useState(false);
  const [quickUpdatingId, setQuickUpdatingId] = useState<number | null>(null);

  // Modale lot manuel (F-CS-07)
  const [lotModalOpen, setLotModalOpen] = useState(false);
  const [editingLot, setEditingLot] = useState<LotGrainesStock | null>(null);
  const [lotVarieteId, setLotVarieteId] = useState("");
  const [lotTypeSemence, setLotTypeSemence] = useState<TypeSemence>("fertile");
  const [lotOrigine, setLotOrigine] = useState<OrigineLot>("achat");
  const [lotFournisseurId, setLotFournisseurId] = useState("");
  const [lotRefFournisseur, setLotRefFournisseur] = useState("");
  const [lotDateAchat, setLotDateAchat] = useState(todayIsoClient);
  const [lotPlantProdId, setLotPlantProdId] = useState("");
  const [lotDateRecolte, setLotDateRecolte] = useState(todayIsoClient);
  const [lotQuantite, setLotQuantite] = useState("");
  const [lotUnite, setLotUnite] = useState<UniteQuantiteGraines>("graines");
  const [savingLot, setSavingLot] = useState(false);

  // Modale dédiée Production interne (F-CS-08)
  const [prodModalOpen, setProdModalOpen] = useState(false);
  const [prodPlantId, setProdPlantId] = useState("");
  const [prodDateRecolte, setProdDateRecolte] = useState(todayIsoClient);
  const [prodQuantite, setProdQuantite] = useState("");
  const [prodUnite, setProdUnite] = useState<UniteQuantiteGraines>("graines");
  const [prodTypeSemence, setProdTypeSemence] =
    useState<TypeSemence>("fertile");
  const [savingProd, setSavingProd] = useState(false);

  // Modale suppression lot
  const [deletingLot, setDeletingLot] = useState<LotGrainesStock | null>(null);
  const [deleting, setDeleting] = useState(false);

  const charger = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [stocksRes, varietesRes, fournisseursRes, plantsRes] =
        await Promise.all([
          apiFetch<StocksSynthese>("/api/stocks"),
          apiFetch<{ items: VarieteEnrichie[] }>("/api/varietes"),
          apiFetch<{ items: FournisseurRecord[] }>("/api/fournisseurs"),
          apiFetch<{ plants: PlantEnrichi[] }>(
            "/api/plants?productionGraines=true",
          ),
        ]);
      setStocks(stocksRes);
      setVarietes(varietesRes.items ?? []);
      setFournisseurs(fournisseursRes.items ?? []);
      setPlantsGraines(plantsRes.plants ?? []);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Impossible de charger les stocks et lots de graines.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void charger();
  }, [charger]);

  const lotsFiltres = useMemo(() => {
    const lots = stocks?.lotsGraines ?? [];
    const q = recherche.trim().toLocaleLowerCase("fr-FR");
    const fid = filtreFournisseurId ? Number(filtreFournisseurId) : null;
    return lots.filter((lot) => {
      if (filtreOrigine && lot.origine !== filtreOrigine) return false;
      if (filtreTypeSemence && lot.typeSemence !== filtreTypeSemence)
        return false;
      if (fid && lot.fournisseurId !== fid) return false;
      if (q) {
        const hay = `${lot.cultureNom} ${lot.varieteNom} ${lot.fournisseurNom ?? ""} ${lot.referenceFournisseur ?? ""}`.toLocaleLowerCase("fr-FR");
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    stocks,
    recherche,
    filtreOrigine,
    filtreTypeSemence,
    filtreFournisseurId,
  ]);

  // --- Actions Consommables (F-CS-09) ---

  const ouvrirEditionConso = (conso: ConsommableStock) => {
    setEditingConso(conso);
    setConsoStock(String(conso.stock));
    setConsoSeuil(String(conso.seuilAlerte));
  };

  const ajusterStockEasyplug = async (
    conso: ConsommableStock,
    delta: number,
  ) => {
    const nextStock = Math.max(0, conso.stock + delta);
    setQuickUpdatingId(conso.id);
    try {
      await apiFetch(`/api/consommables/${conso.id}`, {
        method: "PATCH",
        body: JSON.stringify({ stock: nextStock }),
      });
      toast.success(`Stock Easyplug ajusté à ${nextStock}.`);
      await charger();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Impossible d'ajuster le stock Easyplug.",
      );
    } finally {
      setQuickUpdatingId(null);
    }
  };

  const enregistrerConso = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!editingConso) return;

    const seuilNum = Math.max(0, Math.round(Number(consoSeuil)));
    if (!Number.isFinite(seuilNum)) {
      toast.error("Le seuil d'alerte doit être un entier positif ou nul.");
      return;
    }

    const payload: { stock?: number; seuilAlerte: number } = {
      seuilAlerte: seuilNum,
    };

    if (!editingConso.derive) {
      const stockNum = Math.max(0, Math.round(Number(consoStock)));
      if (!Number.isFinite(stockNum)) {
        toast.error("Le stock doit être un entier positif ou nul.");
        return;
      }
      payload.stock = stockNum;
    }

    setSavingConso(true);
    try {
      await apiFetch(`/api/consommables/${editingConso.id}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
      toast.success(
        editingConso.type === "easyplug"
          ? "Consommable Easyplug mis à jour."
          : "Seuil d'alerte des plateaux mis à jour.",
      );
      setEditingConso(null);
      await charger();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Erreur lors de la mise à jour du consommable.",
      );
    } finally {
      setSavingConso(false);
    }
  };

  // --- Actions Lots de graines manuels (F-CS-07) ---

  const ouvrirCreationLot = () => {
    setEditingLot(null);
    setLotVarieteId(varietes[0] ? String(varietes[0].id) : "");
    setLotTypeSemence("fertile");
    setLotOrigine("achat");
    setLotFournisseurId(fournisseurs[0] ? String(fournisseurs[0].id) : "");
    setLotRefFournisseur("");
    setLotDateAchat(todayIsoClient());
    setLotPlantProdId(plantsGraines[0] ? String(plantsGraines[0].id) : "");
    setLotDateRecolte(todayIsoClient());
    setLotQuantite("50");
    setLotUnite("graines");
    setLotModalOpen(true);
  };

  const ouvrirEditionLot = (lot: LotGrainesStock) => {
    setEditingLot(lot);
    setLotVarieteId(String(lot.varieteId));
    setLotTypeSemence(lot.typeSemence);
    setLotOrigine(lot.origine);
    setLotFournisseurId(lot.fournisseurId ? String(lot.fournisseurId) : "");
    setLotRefFournisseur(lot.referenceFournisseur ?? "");
    setLotDateAchat(lot.dateAchat ?? todayIsoClient());
    setLotPlantProdId(
      lot.plantProductionId ? String(lot.plantProductionId) : "",
    );
    setLotDateRecolte(lot.dateRecolteGraines ?? todayIsoClient());
    setLotQuantite(String(lot.quantiteInitiale));
    setLotUnite(lot.unite);
    setLotModalOpen(true);
  };

  const enregistrerLot = async (event: React.FormEvent) => {
    event.preventDefault();
    const varieteIdNum = Number(lotVarieteId);
    const quantiteNum = Number(lotQuantite.replace(",", "."));
    if (!varieteIdNum || !Number.isFinite(quantiteNum) || quantiteNum <= 0) {
      toast.error(
        "Veuillez sélectionner une variété et une quantité initiale strictement positive.",
      );
      return;
    }

    let payload: Record<string, unknown>;
    if (lotOrigine === "achat") {
      const fid = Number(lotFournisseurId);
      if (!fid || !lotDateAchat) {
        toast.error(
          "Pour un lot acheté, le fournisseur et la date d'achat sont obligatoires.",
        );
        return;
      }
      payload = {
        varieteId: varieteIdNum,
        typeSemence: lotTypeSemence,
        origine: "achat",
        fournisseurId: fid,
        referenceFournisseur: lotRefFournisseur.trim() || null,
        dateAchat: lotDateAchat,
        plantProductionId: null,
        dateRecolteGraines: null,
        quantiteInitiale: quantiteNum,
        unite: lotUnite,
      };
    } else {
      const pid = Number(lotPlantProdId);
      if (!pid || !lotDateRecolte) {
        toast.error(
          "Pour un lot en production interne, le plant source et la date de récolte des graines sont obligatoires.",
        );
        return;
      }
      payload = {
        varieteId: varieteIdNum,
        typeSemence: lotTypeSemence,
        origine: "production interne",
        fournisseurId: null,
        referenceFournisseur: null,
        dateAchat: null,
        plantProductionId: pid,
        dateRecolteGraines: lotDateRecolte,
        quantiteInitiale: quantiteNum,
        unite: lotUnite,
      };
    }

    setSavingLot(true);
    try {
      if (editingLot) {
        await apiFetch(`/api/lots-graines/${editingLot.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload),
        });
        toast.success(`Lot #${editingLot.id} mis à jour.`);
      } else {
        await apiFetch("/api/lots-graines", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        toast.success("Nouveau lot de graines enregistré.");
      }
      setLotModalOpen(false);
      await charger();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Erreur lors de l'enregistrement du lot de graines.",
      );
    } finally {
      setSavingLot(false);
    }
  };

  // --- Action Production interne dédiée (F-CS-08) ---

  const ouvrirProductionInterne = () => {
    setProdPlantId(plantsGraines[0] ? String(plantsGraines[0].id) : "");
    setProdDateRecolte(todayIsoClient());
    setProdQuantite("50");
    setProdUnite("graines");
    setProdTypeSemence("fertile");
    setProdModalOpen(true);
  };

  const enregistrerProductionInterne = async (event: React.FormEvent) => {
    event.preventDefault();
    const plantIdNum = Number(prodPlantId);
    const quantiteNum = Number(prodQuantite.replace(",", "."));
    if (!plantIdNum || !Number.isFinite(quantiteNum) || quantiteNum <= 0) {
      toast.error(
        "Sélectionnez un plant en production de graines et une quantité strictement positive.",
      );
      return;
    }

    setSavingProd(true);
    try {
      await apiFetch("/api/lots-graines/production-interne", {
        method: "POST",
        body: JSON.stringify({
          plantId: plantIdNum,
          quantiteInitiale: quantiteNum,
          unite: prodUnite,
          dateRecolteGraines: prodDateRecolte,
          typeSemence: prodTypeSemence,
        }),
      });
      toast.success(
        "Lot de graines issu de production interne créé et tracé dans le journal.",
      );
      setProdModalOpen(false);
      await charger();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Erreur lors de la création du lot de production interne.",
      );
    } finally {
      setSavingProd(false);
    }
  };

  // --- Suppression lot ---

  const confirmerSuppressionLot = async () => {
    if (!deletingLot) return;
    setDeleting(true);
    try {
      await apiFetch(`/api/lots-graines/${deletingLot.id}`, {
        method: "DELETE",
      });
      toast.success(`Lot #${deletingLot.id} supprimé.`);
      setDeletingLot(null);
      await charger();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Impossible de supprimer ce lot de graines.",
      );
    } finally {
      setDeleting(false);
    }
  };

  const consommables = stocks?.consommables ?? [];

  return (
    <div className="space-y-6">
      <ReferentielsHeader
        title="Stocks & Lots de graines"
        description="Suivez vos consommables de semis (Easyplug et plateaux disponibles) ainsi que vos lots de graines, leur stock restant et leur taux de germination dérivé."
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
              variant="violet"
              size="sm"
              icon={<Flower2 className="h-4 w-4" />}
              onClick={ouvrirProductionInterne}
            >
              Production interne ({plantsGraines.length})
            </Button>
            <Button
              variant="primary"
              size="sm"
              icon={<Plus className="h-4 w-4" />}
              onClick={ouvrirCreationLot}
              disabled={varietes.length === 0}
            >
              Nouveau lot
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

      {/* ================================================================= */}
      {/* Section 1 : Consommables de semis (F-CS-09 & F-CS-10)             */}
      {/* ================================================================= */}
      <section aria-labelledby="titre-consommables" className="space-y-3">
        <div className="flex items-center justify-between">
          <h2
            id="titre-consommables"
            className="text-base font-bold text-[var(--color-ink)] sm:text-lg"
          >
            Consommables de semis
          </h2>
          <span className="text-xs text-[var(--color-ink-muted)]">
            Alerte automatique si stock &lt; seuil
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {consommables.map((conso) => {
            const estPlateau = conso.derive || conso.type === "plateau";
            const titre = estPlateau ? "Plateaux de semis" : "Easyplug";
            const sousTitre = estPlateau
              ? "Stock dérivé automatiquement des plateaux disponibles (aucune alvéole occupée)"
              : "Compteur de cubes de semis (décrémenté au semis en plateau)";

            return (
              <Card
                key={conso.id}
                className={
                  conso.reapprovisionnement
                    ? "border-[var(--color-ambre)] bg-[var(--color-ambre-light)]/35"
                    : ""
                }
              >
                <CardHeader>
                  <div className="flex items-start gap-3">
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                        estPlateau
                          ? "bg-[var(--color-eau-light)] text-[var(--color-eau)]"
                          : "bg-[var(--color-foret-light)] text-[var(--color-foret)]"
                      }`}
                    >
                      {estPlateau ? (
                        <Layers className="h-5 w-5" />
                      ) : (
                        <Sprout className="h-5 w-5" />
                      )}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <CardTitle>{titre}</CardTitle>
                        {estPlateau && (
                          <span className="rounded-full bg-[var(--color-eau-light)] px-2 py-0.5 text-[11px] font-semibold text-[var(--color-eau)]">
                            Stock dérivé
                          </span>
                        )}
                        {conso.reapprovisionnement && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--color-ambre)] px-2.5 py-0.5 text-[11px] font-bold text-white">
                            <AlertTriangle className="h-3 w-3" />
                            Réapprovisionnement
                          </span>
                        )}
                      </div>
                      <CardDescription className="mt-0.5 text-xs">
                        {sousTitre}
                      </CardDescription>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-xl border border-[var(--color-border)] bg-white p-3">
                      <p className="text-xs text-[var(--color-ink-muted)]">
                        {estPlateau ? "Plateaux disponibles" : "Stock actuel"}
                      </p>
                      <p
                        className={`mt-0.5 text-2xl font-extrabold ${
                          conso.reapprovisionnement
                            ? "text-[#B45309]"
                            : "text-[var(--color-foret)]"
                        }`}
                      >
                        {conso.stock}
                      </p>
                    </div>

                    <div className="rounded-xl border border-[var(--color-border)] bg-white p-3">
                      <p className="text-xs text-[var(--color-ink-muted)]">
                        Seuil d&apos;alerte
                      </p>
                      <p className="mt-0.5 text-2xl font-bold text-[var(--color-ink)]">
                        {conso.seuilAlerte}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    {!estPlateau ? (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Button
                          variant="secondary"
                          size="xs"
                          disabled={
                            conso.stock <= 0 || quickUpdatingId === conso.id
                          }
                          icon={<Minus className="h-3 w-3" />}
                          onClick={() => void ajusterStockEasyplug(conso, -1)}
                        >
                          -1
                        </Button>
                        <Button
                          variant="secondary"
                          size="xs"
                          disabled={quickUpdatingId === conso.id}
                          icon={<Plus className="h-3 w-3" />}
                          onClick={() => void ajusterStockEasyplug(conso, 1)}
                        >
                          +1
                        </Button>
                        <Button
                          variant="secondary"
                          size="xs"
                          disabled={quickUpdatingId === conso.id}
                          onClick={() => void ajusterStockEasyplug(conso, 24)}
                        >
                          +24 (1 plateau)
                        </Button>
                      </div>
                    ) : (
                      <Link
                        href="/serre"
                        className="text-xs font-semibold text-[var(--color-eau)] hover:underline"
                      >
                        Gérer les plateaux dans Plan &amp; Plateaux →
                      </Link>
                    )}

                    <Button
                      variant="secondary"
                      size="xs"
                      icon={<Pencil className="h-3.5 w-3.5" />}
                      onClick={() => ouvrirEditionConso(conso)}
                    >
                      {estPlateau ? "Modifier seuil" : "Modifier stock / seuil"}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </section>

      {/* ================================================================= */}
      {/* Section 2 : Lots de graines (F-CS-07, F-CS-08, F-CS-10)           */}
      {/* ================================================================= */}
      <section aria-labelledby="titre-lots" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2
            id="titre-lots"
            className="text-base font-bold text-[var(--color-ink)] sm:text-lg"
          >
            Lots de graines
          </h2>
          <span className="text-xs text-[var(--color-ink-muted)]">
            Stock restant et taux de germination calculés dynamiquement depuis
            les semis
          </span>
        </div>

        {/* Barre de filtres lots */}
        <Card padding="sm">
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[var(--color-ink-muted)]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={recherche}
                onChange={(e) => setRecherche(e.target.value)}
                placeholder="Culture, variété, réf…"
                className="w-full rounded-xl border border-[var(--color-border)] bg-white py-2 pr-3 pl-9 text-sm text-[var(--color-ink)] placeholder:text-[var(--color-ink-muted)] focus:border-[var(--color-foret)] focus:outline-none"
              />
            </div>

            <select
              aria-label="Filtrer par origine du lot"
              value={filtreOrigine}
              onChange={(e) =>
                setFiltreOrigine(e.target.value as "" | OrigineLot)
              }
              className="rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm font-medium text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
            >
              <option value="">Toutes les origines</option>
              {ORIGINES_LOT.map((o) => (
                <option key={o} value={o}>
                  Origine : {o}
                </option>
              ))}
            </select>

            <select
              aria-label="Filtrer par type de semence"
              value={filtreTypeSemence}
              onChange={(e) =>
                setFiltreTypeSemence(e.target.value as "" | TypeSemence)
              }
              className="rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm font-medium text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
            >
              <option value="">Tous types de semence</option>
              {TYPES_SEMENCE.map((t) => (
                <option key={t} value={t}>
                  Semence : {t}
                </option>
              ))}
            </select>

            <select
              aria-label="Filtrer par fournisseur"
              value={filtreFournisseurId}
              onChange={(e) => setFiltreFournisseurId(e.target.value)}
              className="rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm font-medium text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
            >
              <option value="">Tous les fournisseurs</option>
              {fournisseurs.map((f) => (
                <option key={f.id} value={String(f.id)}>
                  {f.nom}
                </option>
              ))}
            </select>
          </div>
          <p className="mt-2 text-xs text-[var(--color-ink-muted)]">
            {loading
              ? "Chargement des lots…"
              : `${lotsFiltres.length} lot(s) affiché(s) sur ${(stocks?.lotsGraines ?? []).length}.`}
          </p>
        </Card>

        {!loading && lotsFiltres.length === 0 ? (
          <EmptyState
            title="Aucun lot de graines"
            description="Créez un lot de graines suite à un achat ou à une récolte de graines en production interne."
            icon={<Package className="h-5 w-5" />}
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  icon={<Plus className="h-4 w-4" />}
                  onClick={ouvrirCreationLot}
                  disabled={varietes.length === 0}
                >
                  Créer un lot manuel
                </Button>
                <Button
                  variant="violet"
                  size="sm"
                  icon={<Flower2 className="h-4 w-4" />}
                  onClick={ouvrirProductionInterne}
                >
                  Lot production interne
                </Button>
              </div>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {lotsFiltres.map((lot) => {
              const pctRestant =
                lot.quantiteInitiale > 0
                  ? Math.max(
                      0,
                      Math.min(
                        100,
                        Math.round(
                          (lot.stockRestant / lot.quantiteInitiale) * 100,
                        ),
                      ),
                    )
                  : 0;

              return (
                <Card
                  key={lot.id}
                  className="flex flex-col justify-between gap-3"
                >
                  <div className="space-y-3">
                    {/* En-tête + badges */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-md bg-[var(--color-foret-light)] px-2 py-0.5 text-xs font-semibold text-[var(--color-foret)]">
                            {lot.cultureNom}
                          </span>
                          {/* Badge type de semence */}
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              lot.typeSemence === "fertile"
                                ? "bg-[var(--color-pousse-light)] text-[#245B1D]"
                                : "bg-[var(--color-ambre-light)] text-[#8A4F10]"
                            }`}
                          >
                            {lot.typeSemence}
                          </span>
                          {/* Badge origine */}
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              lot.origine === "production interne"
                                ? "bg-[var(--color-graine-light)] text-[var(--color-graine)]"
                                : "bg-[var(--color-eau-light)] text-[var(--color-eau)]"
                            }`}
                          >
                            {lot.origine}
                          </span>
                        </div>
                        <h3 className="mt-1 text-base font-bold text-[var(--color-ink)]">
                          {lot.varieteNom}{" "}
                          <span className="text-xs font-medium text-[var(--color-ink-muted)]">
                            · Lot #{lot.id}
                          </span>
                        </h3>
                      </div>

                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          variant="secondary"
                          size="xs"
                          icon={<Pencil className="h-3.5 w-3.5" />}
                          onClick={() => ouvrirEditionLot(lot)}
                        >
                          Modifier
                        </Button>
                        <Button
                          variant="ghost"
                          size="xs"
                          aria-label={`Supprimer le lot #${lot.id}`}
                          onClick={() => setDeletingLot(lot)}
                          className="text-red-600 hover:bg-red-50 hover:text-red-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>

                    {/* Métadonnées origine */}
                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--color-ink-muted)]">
                      {lot.origine === "achat" ? (
                        <>
                          <span>
                            Fournisseur :{" "}
                            <strong className="text-[var(--color-ink)]">
                              {lot.fournisseurNom ?? "—"}
                            </strong>
                          </span>
                          {lot.referenceFournisseur && (
                            <span>
                              Réf. :{" "}
                              <strong className="text-[var(--color-ink)]">
                                {lot.referenceFournisseur}
                              </strong>
                            </span>
                          )}
                          <span>
                            Achat :{" "}
                            <strong className="text-[var(--color-ink)]">
                              {formatDateFr(lot.dateAchat)}
                            </strong>
                          </span>
                        </>
                      ) : (
                        <>
                          <span>
                            Plant source :{" "}
                            <strong className="text-[var(--color-graine)]">
                              Plant #{lot.plantProductionId ?? "—"}
                            </strong>
                          </span>
                          <span>
                            Récolte graines :{" "}
                            <strong className="text-[var(--color-ink)]">
                              {formatDateFr(lot.dateRecolteGraines)}
                            </strong>
                          </span>
                        </>
                      )}
                    </div>

                    {/* Indicateurs dérivés : stockRestant & tauxGermination */}
                    <div className="grid grid-cols-1 gap-2.5 rounded-xl bg-[var(--color-surface)] p-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <div className="flex items-baseline justify-between text-xs">
                          <span className="font-medium text-[var(--color-ink-muted)]">
                            Stock restant
                          </span>
                          <span className="font-bold text-[var(--color-ink)]">
                            {lot.stockRestant} / {lot.quantiteInitiale}{" "}
                            {lot.unite}
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--color-border)]">
                          <div
                            className={`h-full rounded-full transition-all ${
                              pctRestant <= 15
                                ? "bg-[var(--color-ambre)]"
                                : "bg-[var(--color-pousse)]"
                            }`}
                            style={{ width: `${pctRestant}%` }}
                          />
                        </div>
                        <p className="text-[11px] text-[var(--color-ink-muted)]">
                          {lot.totalGrainesSemees} {lot.unite} consommée(s) au
                          semis
                        </p>
                      </div>

                      <div className="flex flex-col justify-between rounded-lg border border-[var(--color-border)] bg-white px-3 py-2">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-medium text-[var(--color-ink-muted)]">
                            Taux de germination
                          </span>
                          {lot.indicatif && (
                            <span
                              title="Ce lot comporte au moins un semis direct (nombre de graines approximatif)."
                              className="inline-flex items-center gap-0.5 rounded-full bg-[var(--color-ambre-light)] px-2 py-0.5 text-[10px] font-bold text-[#8A4F10]"
                            >
                              <Info className="h-2.5 w-2.5" />
                              indicatif
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-lg font-extrabold text-[var(--color-foret)]">
                          {lot.tauxGermination != null
                            ? `${lot.tauxGermination} %`
                            : "—"}
                        </p>
                        <p className="text-[11px] text-[var(--color-ink-muted)]">
                          {lot.tauxGermination == null
                            ? "Aucun semis réalisé"
                            : lot.indicatif
                              ? "Indicatif (inclut semis direct)"
                              : "Calculé depuis les semis en plateau"}
                        </p>
                      </div>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>

      {/* ================================================================= */}
      {/* Modale Édition Consommable (F-CS-09)                              */}
      {/* ================================================================= */}
      <Modal
        open={Boolean(editingConso)}
        onClose={() => setEditingConso(null)}
        title={
          editingConso?.type === "plateau"
            ? "Seuil d'alerte — Plateaux de semis"
            : "Modifier le stock — Easyplug"
        }
        description={
          editingConso?.derive
            ? "Le nombre de plateaux disponibles est dérivé automatiquement de l'occupation. Vous pouvez ajuster uniquement le seuil d'alerte."
            : "Mettez à jour le compteur d'Easyplug en stock et son seuil de réapprovisionnement."
        }
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setEditingConso(null)}
              disabled={savingConso}
            >
              Annuler
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={savingConso}
              type="submit"
              form="conso-form"
            >
              Enregistrer
            </Button>
          </>
        }
      >
        <form id="conso-form" onSubmit={enregistrerConso} className="space-y-4">
          {editingConso && !editingConso.derive && (
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[var(--color-ink)]">
                Compteur de stock Easyplug *
              </span>
              <input
                type="number"
                min={0}
                step={1}
                required
                value={consoStock}
                onChange={(e) => setConsoStock(e.target.value)}
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
              />
            </label>
          )}

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[var(--color-ink)]">
              Seuil d&apos;alerte réapprovisionnement *
            </span>
            <input
              type="number"
              min={0}
              step={1}
              required
              value={consoSeuil}
              onChange={(e) => setConsoSeuil(e.target.value)}
              className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
            />
          </label>
        </form>
      </Modal>

      {/* ================================================================= */}
      {/* Modale Création / Édition Lot manuel (F-CS-07)                    */}
      {/* ================================================================= */}
      <Modal
        open={lotModalOpen}
        onClose={() => setLotModalOpen(false)}
        title={
          editingLot
            ? `Modifier le lot #${editingLot.id}`
            : "Nouveau lot de graines"
        }
        description="Enregistrez un sachet de semences acheté ou issu d'une production interne."
        size="md"
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setLotModalOpen(false)}
              disabled={savingLot}
            >
              Annuler
            </Button>
            <Button
              variant="primary"
              size="sm"
              loading={savingLot}
              type="submit"
              form="lot-form"
            >
              {editingLot ? "Enregistrer" : "Créer le lot"}
            </Button>
          </>
        }
      >
        <form id="lot-form" onSubmit={enregistrerLot} className="space-y-4">
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[var(--color-ink)]">
              Variété *
            </span>
            <select
              required
              value={lotVarieteId}
              onChange={(e) => setLotVarieteId(e.target.value)}
              className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm font-medium text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
            >
              <option value="">Sélectionner une variété…</option>
              {varietes.map((v) => (
                <option key={v.id} value={String(v.id)}>
                  {v.cultureNom} — {v.nom}
                </option>
              ))}
            </select>
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[var(--color-ink)]">
                Type de semence *
              </span>
              <select
                value={lotTypeSemence}
                onChange={(e) =>
                  setLotTypeSemence(e.target.value as TypeSemence)
                }
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm font-medium text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
              >
                {TYPES_SEMENCE.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[var(--color-ink)]">
                Origine du lot *
              </span>
              <select
                value={lotOrigine}
                onChange={(e) => setLotOrigine(e.target.value as OrigineLot)}
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm font-medium text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
              >
                {ORIGINES_LOT.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            </label>
          </div>

          {lotOrigine === "achat" ? (
            <div className="space-y-3 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]/70 p-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[var(--color-ink)]">
                    Fournisseur *
                  </span>
                  <select
                    required
                    value={lotFournisseurId}
                    onChange={(e) => setLotFournisseurId(e.target.value)}
                    className="w-full rounded-lg border border-[var(--color-border)] bg-white px-2.5 py-2 text-sm font-medium focus:border-[var(--color-foret)] focus:outline-none"
                  >
                    <option value="">Sélectionner…</option>
                    {fournisseurs.map((f) => (
                      <option key={f.id} value={String(f.id)}>
                        {f.nom}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[var(--color-ink)]">
                    Date d&apos;achat *
                  </span>
                  <input
                    type="date"
                    required
                    value={lotDateAchat}
                    onChange={(e) => setLotDateAchat(e.target.value)}
                    className="w-full rounded-lg border border-[var(--color-border)] bg-white px-2.5 py-2 text-sm focus:border-[var(--color-foret)] focus:outline-none"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[var(--color-ink)]">
                  Référence fournisseur (optionnel)
                </span>
                <input
                  type="text"
                  value={lotRefFournisseur}
                  onChange={(e) => setLotRefFournisseur(e.target.value)}
                  placeholder="Ex. LOT-2026-042"
                  className="w-full rounded-lg border border-[var(--color-border)] bg-white px-2.5 py-2 text-sm focus:border-[var(--color-foret)] focus:outline-none"
                />
              </label>
            </div>
          ) : (
            <div className="space-y-3 rounded-xl border border-[var(--color-graine)]/35 bg-[var(--color-graine-light)]/45 p-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[var(--color-ink)]">
                    Plant de production *
                  </span>
                  <select
                    required
                    value={lotPlantProdId}
                    onChange={(e) => setLotPlantProdId(e.target.value)}
                    className="w-full rounded-lg border border-[var(--color-border)] bg-white px-2.5 py-2 text-sm font-medium focus:border-[var(--color-graine)] focus:outline-none"
                  >
                    <option value="">Sélectionner un plant…</option>
                    {editingLot?.plantProductionId &&
                      !plantsGraines.some(
                        (p) => p.id === editingLot.plantProductionId,
                      ) && (
                        <option value={String(editingLot.plantProductionId)}>
                          Plant #{editingLot.plantProductionId} (actuel)
                        </option>
                      )}
                    {plantsGraines.map((p) => (
                      <option key={p.id} value={String(p.id)}>
                        Plant #{p.id} — {p.cultureNom} ({p.varieteNom}) ·{" "}
                        {p.emplacement.libelle}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[var(--color-ink)]">
                    Date de récolte des graines *
                  </span>
                  <input
                    type="date"
                    required
                    value={lotDateRecolte}
                    onChange={(e) => setLotDateRecolte(e.target.value)}
                    className="w-full rounded-lg border border-[var(--color-border)] bg-white px-2.5 py-2 text-sm focus:border-[var(--color-graine)] focus:outline-none"
                  />
                </label>
              </div>
              {!editingLot && (
                <p className="text-[11px] text-[#4C1D95]">
                  Astuce : pour tracer automatiquement la récolte de graines
                  dans le journal, utilisez le bouton{" "}
                  <strong>Production interne</strong>.
                </p>
              )}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[var(--color-ink)]">
                Quantité initiale *
              </span>
              <input
                type="number"
                step="any"
                min={0.01}
                required
                value={lotQuantite}
                onChange={(e) => setLotQuantite(e.target.value)}
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm focus:border-[var(--color-foret)] focus:outline-none"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-[var(--color-ink)]">
                Unité *
              </span>
              <select
                value={lotUnite}
                onChange={(e) =>
                  setLotUnite(e.target.value as UniteQuantiteGraines)
                }
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm font-medium focus:border-[var(--color-foret)] focus:outline-none"
              >
                {UNITES_QUANTITE_GRAINES.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </form>
      </Modal>

      {/* ================================================================= */}
      {/* Modale dédiée Production interne (F-CS-08)                        */}
      {/* ================================================================= */}
      <Modal
        open={prodModalOpen}
        onClose={() => setProdModalOpen(false)}
        title="Nouveau lot issu de production interne"
        description="Récoltez les graines d'un plant marqué en production de graines : la variété est héritée du plant et l'opération est automatiquement consignée dans le journal."
        size="md"
        footer={
          plantsGraines.length > 0 ? (
            <>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => setProdModalOpen(false)}
                disabled={savingProd}
              >
                Annuler
              </Button>
              <Button
                variant="violet"
                size="sm"
                loading={savingProd}
                type="submit"
                form="prod-interne-form"
                icon={<Sparkles className="h-4 w-4" />}
              >
                Créer le lot interne
              </Button>
            </>
          ) : (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setProdModalOpen(false)}
            >
              Fermer
            </Button>
          )
        }
      >
        {plantsGraines.length === 0 ? (
          <EmptyState
            title="Aucun plant en production de graines"
            description="Aucun plant n'est actuellement marqué pour la production de graines (productionGraines = true). Activez l'option sur un plant depuis l'écran Plants & Semis."
            icon={<Flower2 className="h-5 w-5 text-[var(--color-graine)]" />}
            action={
              <Link
                href="/plants"
                className="inline-flex items-center rounded-xl bg-[var(--color-graine)] px-4 py-2 text-xs font-semibold text-white hover:bg-[#7445E0]"
              >
                Aller dans Plants &amp; Semis
              </Link>
            }
          />
        ) : (
          <form
            id="prod-interne-form"
            onSubmit={enregistrerProductionInterne}
            className="space-y-4"
          >
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[var(--color-ink)]">
                Sélectionner le plant de production de graines *
              </p>
              <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                {plantsGraines.map((p) => {
                  const selected = prodPlantId === String(p.id);
                  return (
                    <label
                      key={p.id}
                      className={`flex cursor-pointer items-center justify-between gap-2 rounded-xl border px-3 py-2.5 transition-colors ${
                        selected
                          ? "border-[var(--color-graine)] bg-[var(--color-graine-light)]/60"
                          : "border-[var(--color-border)] bg-white hover:bg-[var(--color-surface)]"
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <input
                          type="radio"
                          name="prodPlantId"
                          value={String(p.id)}
                          checked={selected}
                          onChange={(e) => setProdPlantId(e.target.value)}
                          className="accent-[var(--color-graine)]"
                        />
                        <div>
                          <p className="text-sm font-bold text-[var(--color-ink)]">
                            {p.cultureNom} — {p.varieteNom}
                          </p>
                          <p className="text-xs text-[var(--color-ink-muted)]">
                            Plant #{p.id} · {p.emplacement.libelle}
                          </p>
                        </div>
                      </div>
                      <BadgeEtat etat={p.etat} size="xs" />
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[var(--color-ink)]">
                  Date de récolte des graines *
                </span>
                <input
                  type="date"
                  required
                  value={prodDateRecolte}
                  onChange={(e) => setProdDateRecolte(e.target.value)}
                  className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm focus:border-[var(--color-graine)] focus:outline-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[var(--color-ink)]">
                  Type de semence *
                </span>
                <select
                  value={prodTypeSemence}
                  onChange={(e) =>
                    setProdTypeSemence(e.target.value as TypeSemence)
                  }
                  className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm font-medium focus:border-[var(--color-graine)] focus:outline-none"
                >
                  {TYPES_SEMENCE.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[var(--color-ink)]">
                  Quantité récoltée *
                </span>
                <input
                  type="number"
                  step="any"
                  min={0.01}
                  required
                  value={prodQuantite}
                  onChange={(e) => setProdQuantite(e.target.value)}
                  className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm focus:border-[var(--color-graine)] focus:outline-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[var(--color-ink)]">
                  Unité *
                </span>
                <select
                  value={prodUnite}
                  onChange={(e) =>
                    setProdUnite(e.target.value as UniteQuantiteGraines)
                  }
                  className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm font-medium focus:border-[var(--color-graine)] focus:outline-none"
                >
                  {UNITES_QUANTITE_GRAINES.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </form>
        )}
      </Modal>

      {/* ================================================================= */}
      {/* Modale suppression Lot                                            */}
      {/* ================================================================= */}
      <Modal
        open={Boolean(deletingLot)}
        onClose={() => setDeletingLot(null)}
        title="Supprimer le lot de graines"
        description={
          deletingLot
            ? `Voulez-vous supprimer le lot #${deletingLot.id} (${deletingLot.cultureNom} — ${deletingLot.varieteNom}) ?`
            : undefined
        }
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => setDeletingLot(null)}
              disabled={deleting}
            >
              Annuler
            </Button>
            <Button
              variant="danger"
              size="sm"
              loading={deleting}
              onClick={() => void confirmerSuppressionLot()}
            >
              Supprimer
            </Button>
          </>
        }
      >
        <p className="text-sm text-[var(--color-ink-muted)]">
          La suppression est impossible si ce lot a déjà été utilisé pour des
          semis en plateau ou des semis directs.
        </p>
      </Modal>
    </div>
  );
}
