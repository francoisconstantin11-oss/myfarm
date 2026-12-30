"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  GitCompareArrows,
  Package,
  RefreshCw,
  Sparkles,
  Sprout,
  Tag,
} from "lucide-react";
import type {
  AssociationSymbiotiqueEnrichie,
  CultureAvecEmplacements,
  FournisseurRecord,
  StocksSynthese,
  VarieteEnrichie,
} from "@/modules/cultures-semences/queries";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ToastBanner,
  apiFetch,
} from "@/components/ui";
import { ReferentielsHeader } from "./_components/ReferentielsHeader";

interface HubStats {
  nbCultures: number;
  nbCulturesSansSupport: number;
  nbVarietes: number;
  nbSymbioses: number;
  nbFournisseurs: number;
  nbLots: number;
  easyplugStock: number | null;
  plateauxDispos: number | null;
  alertesReappro: string[];
}

export default function ReferentielsHubPage() {
  const [stats, setStats] = useState<HubStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const charger = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [culturesRes, varietesRes, symbiosesRes, fournisseursRes, stocksRes] =
        await Promise.all([
          apiFetch<{ items: CultureAvecEmplacements[] }>("/api/cultures"),
          apiFetch<{ items: VarieteEnrichie[] }>("/api/varietes"),
          apiFetch<{ items: AssociationSymbiotiqueEnrichie[] }>("/api/symbioses"),
          apiFetch<{ items: FournisseurRecord[] }>("/api/fournisseurs"),
          apiFetch<StocksSynthese>("/api/stocks"),
        ]);

      const cultures = culturesRes.items ?? [];
      const easyplug = stocksRes.consommables.find((c) => c.type === "easyplug");
      const plateau = stocksRes.consommables.find((c) => c.type === "plateau");
      const alertes = stocksRes.consommables
        .filter((c) => c.reapprovisionnement)
        .map((c) => (c.type === "easyplug" ? "Easyplug" : "Plateaux de semis"));

      setStats({
        nbCultures: cultures.length,
        nbCulturesSansSupport: cultures.filter(
          (c) => c.emplacementsAdaptes.length === 0,
        ).length,
        nbVarietes: (varietesRes.items ?? []).length,
        nbSymbioses: (symbiosesRes.items ?? []).length,
        nbFournisseurs: (fournisseursRes.items ?? []).length,
        nbLots: stocksRes.lotsGraines.length,
        easyplugStock: easyplug ? easyplug.stock : null,
        plateauxDispos: plateau ? plateau.stock : null,
        alertesReappro: alertes,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Impossible de charger la synthèse des référentiels.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void charger();
  }, [charger]);

  return (
    <div className="space-y-6">
      <ReferentielsHeader
        title="Référentiels & Stocks"
        description="Gérez vos cultures, supports compatibles, variétés, associations symbiotiques, fournisseurs, imports IA et stocks de semences et consommables."
        actions={
          <Button
            variant="secondary"
            size="sm"
            loading={loading}
            icon={<RefreshCw className="h-4 w-4" />}
            onClick={() => void charger()}
          >
            Actualiser
          </Button>
        }
      />

      {error && (
        <ToastBanner
          type="error"
          message={error}
          onClose={() => setError(null)}
        />
      )}

      {stats && stats.alertesReappro.length > 0 && (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-2xl border border-[var(--color-ambre)]/45 bg-[var(--color-ambre-light)] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-2.5 text-[#8A4F10]">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-ambre)]" />
            <div>
              <p className="text-sm font-bold">
                Réapprovisionnement consommables recommandé
              </p>
              <p className="text-xs sm:text-sm">
                Stock sous le seuil d&apos;alerte pour :{" "}
                <span className="font-semibold">
                  {stats.alertesReappro.join(", ")}
                </span>
                .
              </p>
            </div>
          </div>
          <Link
            href="/referentiels/stocks"
            className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[var(--color-ambre)] px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#BE7520]"
          >
            <span>Voir les stocks</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      )}

      {/* Grille principale des 6 modules Domaine 1 */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {/* 1. Cultures & Emplacements adaptés */}
        <Card className="flex flex-col justify-between">
          <div>
            <CardHeader>
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-foret-light)] text-[var(--color-foret)]">
                  <Sprout className="h-5 w-5" />
                </div>
                <div>
                  <CardTitle>Cultures &amp; Supports</CardTitle>
                  <CardDescription>
                    Unités de récolte &amp; emplacements adaptés
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex items-baseline justify-between rounded-xl bg-[var(--color-surface)] px-3 py-2">
                <span className="text-[var(--color-ink-muted)]">
                  Cultures référencées
                </span>
                <span className="text-lg font-bold text-[var(--color-foret)]">
                  {loading ? "…" : (stats?.nbCultures ?? 0)}
                </span>
              </div>
              {stats && stats.nbCulturesSansSupport > 0 && (
                <p className="text-xs text-[var(--color-ink-muted)]">
                  {stats.nbCulturesSansSupport} culture(s) sans emplacement
                  adapté configuré.
                </p>
              )}
            </CardContent>
          </div>
          <div className="mt-4 pt-3 border-t border-[var(--color-border)]">
            <Link
              href="/referentiels/cultures"
              className="inline-flex w-full items-center justify-between rounded-xl bg-[var(--color-foret-light)] px-3.5 py-2 text-sm font-semibold text-[var(--color-foret)] transition-colors hover:bg-[var(--color-foret)] hover:text-white"
            >
              <span>Gérer les cultures</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </Card>

        {/* 2. Variétés */}
        <Card className="flex flex-col justify-between">
          <div>
            <CardHeader>
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-pousse-light)] text-[var(--color-pousse)]">
                  <Tag className="h-5 w-5" />
                </div>
                <div>
                  <CardTitle>Variétés</CardTitle>
                  <CardDescription>
                    Périodes semis/récolte &amp; germination
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex items-baseline justify-between rounded-xl bg-[var(--color-surface)] px-3 py-2">
                <span className="text-[var(--color-ink-muted)]">
                  Variétés enregistrées
                </span>
                <span className="text-lg font-bold text-[var(--color-foret)]">
                  {loading ? "…" : (stats?.nbVarietes ?? 0)}
                </span>
              </div>
              <p className="text-xs text-[var(--color-ink-muted)]">
                Plages de mois (retour sur l&apos;année inclus), températures,
                durées et éclairage de germination.
              </p>
            </CardContent>
          </div>
          <div className="mt-4 pt-3 border-t border-[var(--color-border)]">
            <Link
              href="/referentiels/varietes"
              className="inline-flex w-full items-center justify-between rounded-xl bg-[var(--color-foret-light)] px-3.5 py-2 text-sm font-semibold text-[var(--color-foret)] transition-colors hover:bg-[var(--color-foret)] hover:text-white"
            >
              <span>Gérer les variétés</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </Card>

        {/* 3. Stocks & Lots de graines */}
        <Card className="flex flex-col justify-between border-[var(--color-ambre)]/40">
          <div>
            <CardHeader>
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-ambre-light)] text-[var(--color-ambre)]">
                  <Package className="h-5 w-5" />
                </div>
                <div>
                  <CardTitle>Stocks &amp; Lots de graines</CardTitle>
                  <CardDescription>
                    Lots, production interne &amp; consommables
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="grid grid-cols-3 gap-2">
                <div className="rounded-xl bg-[var(--color-surface)] px-2.5 py-2 text-center">
                  <p className="text-[11px] text-[var(--color-ink-muted)]">
                    Lots
                  </p>
                  <p className="text-base font-bold text-[var(--color-ink)]">
                    {loading ? "…" : (stats?.nbLots ?? 0)}
                  </p>
                </div>
                <div className="rounded-xl bg-[var(--color-surface)] px-2.5 py-2 text-center">
                  <p className="text-[11px] text-[var(--color-ink-muted)]">
                    Easyplug
                  </p>
                  <p className="text-base font-bold text-[var(--color-ink)]">
                    {loading ? "…" : (stats?.easyplugStock ?? "—")}
                  </p>
                </div>
                <div className="rounded-xl bg-[var(--color-surface)] px-2.5 py-2 text-center">
                  <p className="text-[11px] text-[var(--color-ink-muted)]">
                    Plateaux
                  </p>
                  <p className="text-base font-bold text-[var(--color-ink)]">
                    {loading ? "…" : (stats?.plateauxDispos ?? "—")}
                  </p>
                </div>
              </div>
            </CardContent>
          </div>
          <div className="mt-4 pt-3 border-t border-[var(--color-border)]">
            <Link
              href="/referentiels/stocks"
              className="inline-flex w-full items-center justify-between rounded-xl bg-[var(--color-ambre-light)] px-3.5 py-2 text-sm font-semibold text-[#8A4F10] transition-colors hover:bg-[var(--color-ambre)] hover:text-white"
            >
              <span>Consulter les stocks &amp; lots</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </Card>

        {/* 4. Assistant Import IA */}
        <Card className="flex flex-col justify-between border-[var(--color-graine)]/40 bg-gradient-to-br from-white to-[var(--color-graine-light)]/45">
          <div>
            <CardHeader>
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-graine-light)] text-[var(--color-graine)]">
                  <Sparkles className="h-5 w-5" />
                </div>
                <div>
                  <CardTitle>Assistant Import IA</CardTitle>
                  <CardDescription>
                    Extraction depuis URL ou texte fournisseur
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="text-sm text-[var(--color-ink-muted)]">
              Extrayez automatiquement une fiche (culture, variété, périodes,
              germination, supports, symbioses) dans un brouillon éditable avant
              enregistrement.
            </CardContent>
          </div>
          <div className="mt-4 pt-3 border-t border-[var(--color-graine)]/20">
            <Link
              href="/referentiels/import-ia"
              className="inline-flex w-full items-center justify-between rounded-xl bg-[var(--color-graine)] px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#7445E0]"
            >
              <span>Lancer un import IA</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </Card>

        {/* 5. Associations symbiotiques */}
        <Card className="flex flex-col justify-between">
          <div>
            <CardHeader>
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-eau-light)] text-[var(--color-eau)]">
                  <GitCompareArrows className="h-5 w-5" />
                </div>
                <div>
                  <CardTitle>Associations symbiotiques</CardTitle>
                  <CardDescription>
                    Compagnonnage au niveau culture
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex items-baseline justify-between rounded-xl bg-[var(--color-surface)] px-3 py-2">
                <span className="text-[var(--color-ink-muted)]">
                  Paires enregistrées
                </span>
                <span className="text-lg font-bold text-[var(--color-foret)]">
                  {loading ? "…" : (stats?.nbSymbioses ?? 0)}
                </span>
              </div>
              <p className="text-xs text-[var(--color-ink-muted)]">
                Utilisées pour regrouper les plants compatibles dans les tours
                et les bacs.
              </p>
            </CardContent>
          </div>
          <div className="mt-4 pt-3 border-t border-[var(--color-border)]">
            <Link
              href="/referentiels/symbioses"
              className="inline-flex w-full items-center justify-between rounded-xl bg-[var(--color-foret-light)] px-3.5 py-2 text-sm font-semibold text-[var(--color-foret)] transition-colors hover:bg-[var(--color-foret)] hover:text-white"
            >
              <span>Gérer les symbioses</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </Card>

        {/* 6. Fournisseurs */}
        <Card className="flex flex-col justify-between">
          <div>
            <CardHeader>
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[var(--color-bois-light)] text-[var(--color-bois)]">
                  <Building2 className="h-5 w-5" />
                </div>
                <div>
                  <CardTitle>Fournisseurs</CardTitle>
                  <CardDescription>
                    Semenciers, pépinières &amp; jardineries
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex items-baseline justify-between rounded-xl bg-[var(--color-surface)] px-3 py-2">
                <span className="text-[var(--color-ink-muted)]">
                  Fournisseurs actifs
                </span>
                <span className="text-lg font-bold text-[var(--color-foret)]">
                  {loading ? "…" : (stats?.nbFournisseurs ?? 0)}
                </span>
              </div>
              <p className="text-xs text-[var(--color-ink-muted)]">
                Référencés dans les lots de graines achetés et les plants
                achetés.
              </p>
            </CardContent>
          </div>
          <div className="mt-4 pt-3 border-t border-[var(--color-border)]">
            <Link
              href="/referentiels/fournisseurs"
              className="inline-flex w-full items-center justify-between rounded-xl bg-[var(--color-foret-light)] px-3.5 py-2 text-sm font-semibold text-[var(--color-foret)] transition-colors hover:bg-[var(--color-foret)] hover:text-white"
            >
              <span>Gérer les fournisseurs</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </Card>
      </div>
    </div>
  );
}
