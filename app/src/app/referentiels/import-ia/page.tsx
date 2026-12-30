"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  CheckCircle2,
  FileText,
  Globe,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import {
  UNITES_RECOLTE,
  type PlageDeMois,
  type UniteRecolte,
} from "@/db/schema/00-enums";
import type {
  ImportReferenceDraft,
  ResultatAnalyseFiche,
  ResultatConfirmationImport,
} from "@/modules/cultures-semences/ai-import";
import type { CultureAvecEmplacements } from "@/modules/cultures-semences/queries";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ToastBanner,
  apiFetch,
  useToast,
} from "@/components/ui";
import {
  EmplacementsAdaptesEditor,
  type EmplacementAdapteItem,
} from "../_components/EmplacementsAdaptesEditor";
import { PlageMoisEditor } from "../_components/PlageMoisEditor";
import { ReferentielsHeader } from "../_components/ReferentielsHeader";

type ModeSource = "url" | "texte";
type EclairageOption = "inconnu" | "oui" | "non";

interface AssociationDraftRow {
  cultureAssociee: string;
  benefice: string;
}

interface BrouillonEditable {
  cultureNom: string;
  cultureUnite: UniteRecolte;
  varieteNom: string;
  periodeSemis: PlageDeMois[];
  periodeRecolte: PlageDeMois[];
  temperatureGerminationMin: string;
  temperatureGerminationMax: string;
  dureeGerminationMin: string;
  dureeGerminationMax: string;
  eclairageGermination: EclairageOption;
  emplacementsAdaptes: EmplacementAdapteItem[];
  associationsSymbiotiques: AssociationDraftRow[];
  resumeExtraction: string;
}

function draftToEditable(draft: ImportReferenceDraft): BrouillonEditable {
  return {
    cultureNom: draft.culture.nom,
    cultureUnite: draft.culture.uniteRecolte,
    varieteNom: draft.variete.nom,
    periodeSemis: draft.variete.periodeSemis ?? [],
    periodeRecolte: draft.variete.periodeRecolte ?? [],
    temperatureGerminationMin:
      draft.variete.temperatureGerminationMin != null
        ? String(draft.variete.temperatureGerminationMin)
        : "",
    temperatureGerminationMax:
      draft.variete.temperatureGerminationMax != null
        ? String(draft.variete.temperatureGerminationMax)
        : "",
    dureeGerminationMin:
      draft.variete.dureeGerminationMin != null
        ? String(draft.variete.dureeGerminationMin)
        : "",
    dureeGerminationMax:
      draft.variete.dureeGerminationMax != null
        ? String(draft.variete.dureeGerminationMax)
        : "",
    eclairageGermination:
      draft.variete.eclairageGermination === true
        ? "oui"
        : draft.variete.eclairageGermination === false
          ? "non"
          : "inconnu",
    emplacementsAdaptes: [...(draft.emplacementsAdaptes ?? [])]
      .sort((a, b) => a.preference - b.preference)
      .map((e, idx) => ({
        typeEmplacement: e.typeEmplacement,
        preference: idx + 1,
      })),
    associationsSymbiotiques: (draft.associationsSymbiotiques ?? []).map(
      (a) => ({
        cultureAssociee: a.cultureAssociee,
        benefice: a.benefice ?? "",
      }),
    ),
    resumeExtraction: draft.resumeExtraction,
  };
}

function parseOptionalNumber(raw: string): number | null {
  const cleaned = raw.trim().replace(",", ".");
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

export default function ImportIaPage() {
  const toast = useToast();

  // Cultures existantes pour signaler si la culture extraite existe déjà
  const [culturesExistantes, setCulturesExistantes] = useState<
    CultureAvecEmplacements[]
  >([]);

  useEffect(() => {
    apiFetch<{ items: CultureAvecEmplacements[] }>("/api/cultures")
      .then((res) => setCulturesExistantes(res.items ?? []))
      .catch(() => {
        // Non bloquant
      });
  }, []);

  // Étape 1 : source
  const [mode, setMode] = useState<ModeSource>("texte");
  const [urlInput, setUrlInput] = useState("");
  const [texteInput, setTexteInput] = useState("");
  const [analyzing, setAnalyzing] = useState(false);
  const [analyseError, setAnalyseError] = useState<string | null>(null);

  // Étape 2 : brouillon éditable
  const [analyseMeta, setAnalyseMeta] = useState<Omit<
    ResultatAnalyseFiche,
    "brouillon"
  > | null>(null);
  const [brouillon, setBrouillon] = useState<BrouillonEditable | null>(null);
  const [confirming, setConfirming] = useState(false);

  // Étape 3 : résultat enregistré
  const [resultat, setResultat] = useState<ResultatConfirmationImport | null>(
    null,
  );

  const cultureExistanteMatch = brouillon
    ? culturesExistantes.find(
        (c) =>
          c.nom.trim().toLocaleLowerCase("fr-FR") ===
          brouillon.cultureNom.trim().toLocaleLowerCase("fr-FR"),
      )
    : undefined;

  const lancerAnalyse = async (event: React.FormEvent) => {
    event.preventDefault();
    setAnalyseError(null);
    setResultat(null);

    const payload =
      mode === "url"
        ? {
            url: urlInput.trim(),
            texte: texteInput.trim() || undefined,
          }
        : {
            texte: texteInput.trim(),
          };

    if (mode === "url" && !payload.url) {
      setAnalyseError("Veuillez coller une URL de fiche fournisseur.");
      return;
    }
    if (mode === "texte" && !payload.texte) {
      setAnalyseError("Veuillez coller le texte de la fiche fournisseur.");
      return;
    }

    setAnalyzing(true);
    try {
      const res = await apiFetch<ResultatAnalyseFiche>(
        "/api/ia/import-reference",
        {
          method: "POST",
          body: JSON.stringify(payload),
        },
      );
      setAnalyseMeta({
        providerUsed: res.providerUsed,
        source: res.source,
      });
      setBrouillon(draftToEditable(res.brouillon));
      toast.info(
        "Brouillon extrait. Vérifiez et ajustez les champs avant d'enregistrer.",
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Impossible d'analyser la fiche fournisseur.";
      setAnalyseError(msg);
      toast.error(msg);
    } finally {
      setAnalyzing(false);
    }
  };

  const validerEtEnregistrer = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!brouillon) return;

    const cultureNom = brouillon.cultureNom.trim();
    const varieteNom = brouillon.varieteNom.trim();
    if (!cultureNom || !varieteNom) {
      toast.error(
        "Le nom de la culture et le nom de la variété sont obligatoires.",
      );
      return;
    }

    const tempMin = parseOptionalNumber(brouillon.temperatureGerminationMin);
    const tempMax = parseOptionalNumber(brouillon.temperatureGerminationMax);
    if (tempMin !== null && tempMax !== null && tempMin > tempMax) {
      toast.error(
        "La température minimale doit être inférieure ou égale à la température maximale.",
      );
      return;
    }

    const dureeMinRaw = parseOptionalNumber(brouillon.dureeGerminationMin);
    const dureeMaxRaw = parseOptionalNumber(brouillon.dureeGerminationMax);
    const dureeMin = dureeMinRaw !== null ? Math.round(dureeMinRaw) : null;
    const dureeMax = dureeMaxRaw !== null ? Math.round(dureeMaxRaw) : null;
    if (dureeMin !== null && dureeMax !== null && dureeMin > dureeMax) {
      toast.error(
        "La durée minimale de germination doit être inférieure ou égale à la durée maximale.",
      );
      return;
    }

    const associationsValides = brouillon.associationsSymbiotiques
      .filter((a) => a.cultureAssociee.trim().length > 0)
      .map((a) => ({
        cultureAssociee: a.cultureAssociee.trim(),
        benefice: a.benefice.trim() ? a.benefice.trim() : null,
      }));

    const payload: ImportReferenceDraft = {
      culture: {
        nom: cultureNom,
        uniteRecolte: brouillon.cultureUnite,
      },
      variete: {
        nom: varieteNom,
        periodeSemis: brouillon.periodeSemis,
        periodeRecolte: brouillon.periodeRecolte,
        temperatureGerminationMin: tempMin,
        temperatureGerminationMax: tempMax,
        eclairageGermination:
          brouillon.eclairageGermination === "oui"
            ? true
            : brouillon.eclairageGermination === "non"
              ? false
              : null,
        dureeGerminationMin: dureeMin,
        dureeGerminationMax: dureeMax,
      },
      emplacementsAdaptes: brouillon.emplacementsAdaptes.map((e, idx) => ({
        typeEmplacement: e.typeEmplacement,
        preference: idx + 1,
      })),
      associationsSymbiotiques: associationsValides,
      resumeExtraction:
        brouillon.resumeExtraction.trim() ||
        `Import validé pour ${cultureNom} — ${varieteNom}`,
    };

    setConfirming(true);
    try {
      const saved = await apiFetch<ResultatConfirmationImport>(
        "/api/ia/import-reference/confirmer",
        {
          method: "POST",
          body: JSON.stringify({ brouillon: payload }),
        },
      );
      setResultat(saved);
      setBrouillon(null);
      toast.success(
        `Données de référence enregistrées : ${saved.culture.nom} — ${saved.variete.nom}.`,
      );
      // Rafraîchir la liste locale des cultures
      apiFetch<{ items: CultureAvecEmplacements[] }>("/api/cultures")
        .then((res) => setCulturesExistantes(res.items ?? []))
        .catch(() => {});
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Erreur lors de l'enregistrement des données extraites.",
      );
    } finally {
      setConfirming(false);
    }
  };

  const reinitialiser = () => {
    setBrouillon(null);
    setAnalyseMeta(null);
    setResultat(null);
    setAnalyseError(null);
  };

  const ajouterAssociation = () => {
    if (!brouillon) return;
    setBrouillon({
      ...brouillon,
      associationsSymbiotiques: [
        ...brouillon.associationsSymbiotiques,
        { cultureAssociee: "", benefice: "" },
      ],
    });
  };

  const modifierAssociation = (
    idx: number,
    champ: keyof AssociationDraftRow,
    val: string,
  ) => {
    if (!brouillon) return;
    setBrouillon({
      ...brouillon,
      associationsSymbiotiques: brouillon.associationsSymbiotiques.map(
        (row, i) => (i === idx ? { ...row, [champ]: val } : row),
      ),
    });
  };

  const supprimerAssociation = (idx: number) => {
    if (!brouillon) return;
    setBrouillon({
      ...brouillon,
      associationsSymbiotiques: brouillon.associationsSymbiotiques.filter(
        (_, i) => i !== idx,
      ),
    });
  };

  return (
    <div className="space-y-5">
      <ReferentielsHeader
        title="Assistant Import IA"
        description="Extrayez une fiche fournisseur (URL ou texte collé) pour pré-remplir une culture, sa variété, ses emplacements adaptés et ses symbioses."
        actions={
          (brouillon || resultat) && (
            <Button
              variant="secondary"
              size="sm"
              icon={<RotateCcw className="h-4 w-4" />}
              onClick={reinitialiser}
            >
              Nouvel import
            </Button>
          )
        }
      />

      {/* Bandeau garantie validation humaine */}
      <div className="flex items-start gap-2.5 rounded-2xl border border-[var(--color-graine)]/35 bg-[var(--color-graine-light)]/75 px-4 py-3 text-sm text-[#4C1D95]">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[var(--color-graine)]" />
        <p className="leading-snug">
          <span className="font-bold">Validation humaine obligatoire :</span>{" "}
          l&apos;analyse IA génère uniquement un brouillon modifiable. Aucune
          donnée n&apos;est écrite en base tant que vous ne cliquez pas sur{" "}
          <strong>Valider et enregistrer</strong>.
        </p>
      </div>

      {analyseError && (
        <ToastBanner
          type="error"
          message={analyseError}
          onClose={() => setAnalyseError(null)}
        />
      )}

      {/* Confirmation enregistrée */}
      {resultat && (
        <Card className="border-[var(--color-foret)]/40 bg-[var(--color-foret-light)]/50">
          <CardHeader>
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-6 w-6 text-[var(--color-foret)]" />
              <div>
                <CardTitle>Import enregistré avec succès</CardTitle>
                <CardDescription>
                  Toutes les données validées ont été sauvegardées dans le
                  référentiel.
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-[var(--color-border)] bg-white p-3">
                <p className="text-xs text-[var(--color-ink-muted)]">Culture</p>
                <p className="font-bold text-[var(--color-ink)]">
                  {resultat.culture.nom} ({resultat.culture.uniteRecolte})
                </p>
                <p className="text-[11px] font-semibold text-[var(--color-foret)]">
                  {resultat.cultureCreee ? "Créée" : "Mise à jour"}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--color-border)] bg-white p-3">
                <p className="text-xs text-[var(--color-ink-muted)]">Variété</p>
                <p className="font-bold text-[var(--color-ink)]">
                  {resultat.variete.nom}
                </p>
                <p className="text-[11px] font-semibold text-[var(--color-foret)]">
                  {resultat.varieteCreee ? "Créée" : "Mise à jour"}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--color-border)] bg-white p-3">
                <p className="text-xs text-[var(--color-ink-muted)]">
                  Emplacements adaptés
                </p>
                <p className="font-bold text-[var(--color-ink)]">
                  {resultat.emplacementsAdaptes.length} support(s)
                </p>
                <p className="text-[11px] text-[var(--color-ink-muted)]">
                  {resultat.emplacementsAdaptes
                    .map((e) => `#${e.preference} ${e.typeEmplacement}`)
                    .join(", ") || "Inchangé"}
                </p>
              </div>
              <div className="rounded-xl border border-[var(--color-border)] bg-white p-3">
                <p className="text-xs text-[var(--color-ink-muted)]">
                  Symbioses
                </p>
                <p className="font-bold text-[var(--color-ink)]">
                  {resultat.associationsSymbiotiques.length} paire(s)
                </p>
                {resultat.culturesAssocieesCreees.length > 0 && (
                  <p className="text-[11px] text-[var(--color-ink-muted)]">
                    +{resultat.culturesAssocieesCreees.length} culture(s)
                    associée(s) créée(s)
                  </p>
                )}
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <Link
                href={`/referentiels/varietes?cultureId=${resultat.culture.id}`}
                className="inline-flex items-center rounded-xl bg-[var(--color-foret)] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[var(--color-foret-dark)]"
              >
                Voir la variété
              </Link>
              <Link
                href="/referentiels/cultures"
                className="inline-flex items-center rounded-xl border border-[var(--color-border)] bg-white px-3.5 py-2 text-xs font-semibold text-[var(--color-ink)] hover:bg-[var(--color-foret-light)]"
              >
                Voir les cultures
              </Link>
              <Button variant="violet" size="sm" onClick={reinitialiser}>
                Importer une autre fiche
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Étape 1 : Source URL ou Texte */}
      <Card>
        <CardHeader>
          <div>
            <CardTitle>1. Source de la fiche fournisseur</CardTitle>
            <CardDescription>
              Collez l&apos;adresse web d&apos;une fiche semencier ou
              copiez-collez directement son texte.
            </CardDescription>
          </div>
        </CardHeader>

        <CardContent>
          <form onSubmit={lancerAnalyse} className="space-y-4">
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setMode("url")}
                className={`flex items-center gap-2.5 rounded-xl border px-4 py-3 text-left text-sm font-semibold transition-colors ${
                  mode === "url"
                    ? "border-[var(--color-graine)] bg-[var(--color-graine-light)] text-[#4C1D95]"
                    : "border-[var(--color-border)] bg-white text-[var(--color-ink)] hover:bg-[var(--color-surface)]"
                }`}
              >
                <Globe className="h-4 w-4 shrink-0" />
                <span>Coller une URL</span>
              </button>

              <button
                type="button"
                onClick={() => setMode("texte")}
                className={`flex items-center gap-2.5 rounded-xl border px-4 py-3 text-left text-sm font-semibold transition-colors ${
                  mode === "texte"
                    ? "border-[var(--color-graine)] bg-[var(--color-graine-light)] text-[#4C1D95]"
                    : "border-[var(--color-border)] bg-white text-[var(--color-ink)] hover:bg-[var(--color-surface)]"
                }`}
              >
                <FileText className="h-4 w-4 shrink-0" />
                <span>Coller le texte d&apos;une fiche fournisseur</span>
              </button>
            </div>

            {mode === "url" ? (
              <div className="space-y-3">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[var(--color-ink)]">
                    URL de la fiche produit *
                  </span>
                  <input
                    type="url"
                    required
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    placeholder="https://www.fermedesaintemarthe.com/..."
                    className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3.5 py-2.5 text-sm text-[var(--color-ink)] focus:border-[var(--color-graine)] focus:outline-none"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[var(--color-ink-muted)]">
                    Complément manuel (optionnel)
                  </span>
                  <textarea
                    rows={2}
                    value={texteInput}
                    onChange={(e) => setTexteInput(e.target.value)}
                    placeholder="Notes complémentaires à joindre à l'analyse…"
                    className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3.5 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-graine)] focus:outline-none"
                  />
                </label>
              </div>
            ) : (
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[var(--color-ink)]">
                  Texte de la fiche fournisseur *
                </span>
                <textarea
                  rows={6}
                  required
                  value={texteInput}
                  onChange={(e) => setTexteInput(e.target.value)}
                  placeholder="Collez ici la description de la variété : culture, périodes de semis et récolte, température et durée de germination, lumière, associations bénéfiques…"
                  className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3.5 py-2.5 text-sm text-[var(--color-ink)] focus:border-[var(--color-graine)] focus:outline-none"
                />
              </label>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2">
              <Button
                variant="violet"
                size="md"
                type="submit"
                loading={analyzing}
                icon={<Sparkles className="h-4 w-4" />}
              >
                {analyzing ? "Analyse en cours…" : "Analyser la fiche"}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Étape 2 : Formulaire de révision & validation du brouillon */}
      {brouillon && (
        <form onSubmit={validerEtEnregistrer} className="space-y-4">
          <Card className="border-[var(--color-graine)]/45">
            <CardHeader>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <CardTitle>
                    2. Brouillon extrait — vérifiez et modifiez avant validation
                  </CardTitle>
                  {analyseMeta && (
                    <span className="rounded-full bg-[var(--color-graine-light)] px-2.5 py-0.5 text-xs font-semibold text-[var(--color-graine)]">
                      Moteur : {analyseMeta.providerUsed}
                    </span>
                  )}
                </div>
                {analyseMeta?.source.titre && (
                  <CardDescription>
                    Source : {analyseMeta.source.titre}
                  </CardDescription>
                )}
              </div>
            </CardHeader>

            <CardContent className="space-y-5">
              {/* Résumé d'extraction */}
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-[var(--color-ink)]">
                  Résumé d&apos;extraction &amp; points à vérifier *
                </span>
                <textarea
                  rows={2}
                  required
                  value={brouillon.resumeExtraction}
                  onChange={(e) =>
                    setBrouillon({
                      ...brouillon,
                      resumeExtraction: e.target.value,
                    })
                  }
                  className="w-full rounded-xl border border-[var(--color-graine)]/35 bg-[var(--color-graine-light)]/35 px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-graine)] focus:outline-none"
                />
              </label>

              {/* Culture */}
              <div className="space-y-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)]/60 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-[var(--color-ink)]">
                    Culture
                  </h3>
                  {brouillon.cultureNom.trim() && (
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        cultureExistanteMatch
                          ? "bg-[var(--color-eau-light)] text-[var(--color-eau)]"
                          : "bg-[var(--color-pousse-light)] text-[#245B1D]"
                      }`}
                    >
                      {cultureExistanteMatch
                        ? `Correspond à « ${cultureExistanteMatch.nom} » existante`
                        : "Nouvelle culture à créer"}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <label className="block space-y-1 sm:col-span-2">
                    <span className="text-xs font-semibold text-[var(--color-ink)]">
                      Nom de la culture *
                    </span>
                    <input
                      type="text"
                      required
                      value={brouillon.cultureNom}
                      onChange={(e) =>
                        setBrouillon({
                          ...brouillon,
                          cultureNom: e.target.value,
                        })
                      }
                      className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-semibold text-[var(--color-ink)]">
                      Unité de récolte *
                    </span>
                    <select
                      value={brouillon.cultureUnite}
                      onChange={(e) =>
                        setBrouillon({
                          ...brouillon,
                          cultureUnite: e.target.value as UniteRecolte,
                        })
                      }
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
                  value={brouillon.emplacementsAdaptes}
                  onChange={(next) =>
                    setBrouillon({ ...brouillon, emplacementsAdaptes: next })
                  }
                />
              </div>

              {/* Variété */}
              <div className="space-y-4 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)]/60 p-4">
                <h3 className="text-sm font-bold text-[var(--color-ink)]">
                  Variété
                </h3>

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-[var(--color-ink)]">
                    Nom de la variété *
                  </span>
                  <input
                    type="text"
                    required
                    value={brouillon.varieteNom}
                    onChange={(e) =>
                      setBrouillon({
                        ...brouillon,
                        varieteNom: e.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none"
                  />
                </label>

                <PlageMoisEditor
                  label="Période de semis"
                  value={brouillon.periodeSemis}
                  onChange={(next) =>
                    setBrouillon({ ...brouillon, periodeSemis: next })
                  }
                  accent="pousse"
                />

                <PlageMoisEditor
                  label="Période de récolte"
                  value={brouillon.periodeRecolte}
                  onChange={(next) =>
                    setBrouillon({ ...brouillon, periodeRecolte: next })
                  }
                  accent="ambre"
                />

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="space-y-1.5 rounded-xl border border-[var(--color-border)] bg-white p-3">
                    <p className="text-xs font-semibold text-[var(--color-ink)]">
                      Température germination (°C)
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        step="0.5"
                        min={-20}
                        max={60}
                        placeholder="Min"
                        aria-label="Température germination minimum"
                        value={brouillon.temperatureGerminationMin}
                        onChange={(e) =>
                          setBrouillon({
                            ...brouillon,
                            temperatureGerminationMin: e.target.value,
                          })
                        }
                        className="w-full rounded-lg border border-[var(--color-border)] px-2.5 py-1.5 text-sm focus:border-[var(--color-foret)] focus:outline-none"
                      />
                      <input
                        type="number"
                        step="0.5"
                        min={-20}
                        max={60}
                        placeholder="Max"
                        aria-label="Température germination maximum"
                        value={brouillon.temperatureGerminationMax}
                        onChange={(e) =>
                          setBrouillon({
                            ...brouillon,
                            temperatureGerminationMax: e.target.value,
                          })
                        }
                        className="w-full rounded-lg border border-[var(--color-border)] px-2.5 py-1.5 text-sm focus:border-[var(--color-foret)] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5 rounded-xl border border-[var(--color-border)] bg-white p-3">
                    <p className="text-xs font-semibold text-[var(--color-ink)]">
                      Durée germination (jours)
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        min={0}
                        step={1}
                        placeholder="Min"
                        aria-label="Durée germination minimum"
                        value={brouillon.dureeGerminationMin}
                        onChange={(e) =>
                          setBrouillon({
                            ...brouillon,
                            dureeGerminationMin: e.target.value,
                          })
                        }
                        className="w-full rounded-lg border border-[var(--color-border)] px-2.5 py-1.5 text-sm focus:border-[var(--color-foret)] focus:outline-none"
                      />
                      <input
                        type="number"
                        min={0}
                        step={1}
                        placeholder="Max"
                        aria-label="Durée germination maximum"
                        value={brouillon.dureeGerminationMax}
                        onChange={(e) =>
                          setBrouillon({
                            ...brouillon,
                            dureeGerminationMax: e.target.value,
                          })
                        }
                        className="w-full rounded-lg border border-[var(--color-border)] px-2.5 py-1.5 text-sm focus:border-[var(--color-foret)] focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5 rounded-xl border border-[var(--color-border)] bg-white p-3">
                    <p className="text-xs font-semibold text-[var(--color-ink)]">
                      Éclairage germination
                    </p>
                    <select
                      aria-label="Éclairage pour la germination"
                      value={brouillon.eclairageGermination}
                      onChange={(e) =>
                        setBrouillon({
                          ...brouillon,
                          eclairageGermination: e.target
                            .value as EclairageOption,
                        })
                      }
                      className="w-full rounded-lg border border-[var(--color-border)] bg-white px-2.5 py-1.5 text-sm font-medium focus:border-[var(--color-foret)] focus:outline-none"
                    >
                      <option value="inconnu">Non renseigné</option>
                      <option value="oui">Oui (lumière)</option>
                      <option value="non">Non (noir / obscurité)</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Associations symbiotiques */}
              <div className="space-y-3 rounded-2xl border border-[var(--color-border)] bg-[var(--color-surface)]/60 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-[var(--color-ink)]">
                      Associations symbiotiques
                    </h3>
                    <p className="text-xs text-[var(--color-ink-muted)]">
                      Les cultures associées inexistantes seront créées
                      automatiquement si vous les conservez.
                    </p>
                  </div>
                  <Button
                    variant="secondary"
                    size="xs"
                    icon={<Plus className="h-3.5 w-3.5" />}
                    onClick={ajouterAssociation}
                  >
                    Ajouter une association
                  </Button>
                </div>

                {brouillon.associationsSymbiotiques.length === 0 ? (
                  <p className="rounded-lg border border-dashed border-[var(--color-border)] bg-white px-3 py-2 text-xs text-[var(--color-ink-muted)]">
                    Aucune association symbiotique extraite.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {brouillon.associationsSymbiotiques.map((row, idx) => (
                      <div
                        key={idx}
                        className="flex flex-col gap-2 rounded-xl border border-[var(--color-border)] bg-white p-2.5 sm:flex-row sm:items-center"
                      >
                        <input
                          type="text"
                          value={row.cultureAssociee}
                          onChange={(e) =>
                            modifierAssociation(
                              idx,
                              "cultureAssociee",
                              e.target.value,
                            )
                          }
                          placeholder="Culture associée (ex. Basilic)"
                          className="rounded-lg border border-[var(--color-border)] px-2.5 py-1.5 text-sm font-medium sm:w-48 focus:border-[var(--color-foret)] focus:outline-none"
                        />
                        <input
                          type="text"
                          value={row.benefice}
                          onChange={(e) =>
                            modifierAssociation(idx, "benefice", e.target.value)
                          }
                          placeholder="Bénéfice agronomique (optionnel)"
                          className="flex-1 rounded-lg border border-[var(--color-border)] px-2.5 py-1.5 text-sm focus:border-[var(--color-foret)] focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => supprimerAssociation(idx)}
                          aria-label={`Retirer l'association ${idx + 1}`}
                          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--color-ink-muted)] hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[var(--color-border)] pt-4">
                <Button
                  variant="secondary"
                  size="md"
                  onClick={reinitialiser}
                  disabled={confirming}
                >
                  Abandonner le brouillon
                </Button>
                <Button
                  variant="primary"
                  size="md"
                  type="submit"
                  loading={confirming}
                  icon={<CheckCircle2 className="h-4 w-4" />}
                >
                  Valider et enregistrer
                </Button>
              </div>
            </CardContent>
          </Card>
        </form>
      )}
    </div>
  );
}
