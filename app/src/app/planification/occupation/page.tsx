"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CalendarClock,
  CalendarDays,
  CheckCircle2,
  GitCompareArrows,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Sprout,
  Trash2,
  XCircle,
} from "lucide-react";
import type { StatutValidation } from "@/db/schema/00-enums";
import type { VarieteEnrichie } from "@/modules/cultures-semences/queries";
import type { EmplacementListeItem } from "@/modules/emplacements/queries";
import type {
  AffectationOccupationEnrichie,
  PlanOccupationDetail,
} from "@/modules/planification/queries";
import type { ResultatCalculPlanOccupationIA } from "@/modules/planification/ai-occupation";
import type { ProlongerOccupationResult } from "@/modules/planification/service";
import {
  GreenhouseSvgPlan,
  type AffectationOverrideMap,
  type AffectationPlanValideVue,
  type CalqueSerre,
  type OccupationSerreVue,
  type SelectionSerre,
} from "@/components/serre";
import {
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

const STATUT_VALIDATION_STYLES: Record<
  StatutValidation,
  { label: string; bg: string; text: string; border: string }
> = {
  "en attente": {
    label: "En attente",
    bg: "bg-[var(--color-ambre-light)]",
    text: "text-[#8A4F10]",
    border: "border-[var(--color-ambre)]/40",
  },
  validé: {
    label: "Validé",
    bg: "bg-[var(--color-foret-light)]",
    text: "text-[var(--color-foret-dark)]",
    border: "border-[var(--color-foret)]/30",
  },
  rejeté: {
    label: "Rejeté",
    bg: "bg-red-50",
    text: "text-red-700",
    border: "border-red-200",
  },
};

function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(dt.getUTCDate()).padStart(2, "0");
  return `${yy}-${mm}-${dd}`;
}

function libelleEmplacementCroissance(emp: EmplacementListeItem): string {
  if (emp.type === "godet") {
    return `${emp.tourNumero ?? `Tour #${emp.tourId ?? "?"}`}-G${emp.position ?? emp.id}`;
  }
  if (emp.type === "seau") {
    return `${emp.tourNumero ?? `Tour #${emp.tourId ?? "?"}`}-Seau${emp.nom ? ` (${emp.nom})` : ""}`;
  }
  if (emp.type === "zone de bac") {
    return `${emp.bacNumero ?? `Bac #${emp.bacId ?? "?"}`}-${emp.nom ?? `Zone ${emp.ordre ?? emp.id}`}`;
  }
  return `Emplacement #${emp.id}`;
}

interface InstructionDraft {
  key: string;
  varieteId: string;
  emplacementImposeId: string;
  quantiteCible: string;
  dateDebut: string;
  dateFin: string;
}

interface AffectationFormState {
  affectationId: number | null;
  varieteId: string;
  emplacementId: string;
  dateDebut: string;
  dateFin: string;
  justification: string;
}

export default function StudioPlanOccupationPage() {
  const toast = useToast();

  // Données globales
  const [plans, setPlans] = useState<PlanOccupationDetail[]>([]);
  const [occupation, setOccupation] = useState<OccupationSerreVue | null>(null);
  const [varietes, setVarietes] = useState<VarieteEnrichie[]>([]);
  const [emplacements, setEmplacements] = useState<EmplacementListeItem[]>([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filtrage et sélection de plan
  const [filtreStatut, setFiltreStatut] = useState<"" | StatutValidation>("");
  const [selectedPlanId, setSelectedPlanId] = useState<number | null>(null);
  const [creatingPlan, setCreatingPlan] = useState(false);

  // Éditeur d'instructions (F-PA-02)
  const [instructionsTexte, setInstructionsTexte] = useState("");
  const [instructionsDraft, setInstructionsDraft] = useState<
    InstructionDraft[]
  >([]);
  const [instructionsDirty, setInstructionsDirty] = useState(false);
  const [savingInstructions, setSavingInstructions] = useState(false);

  // Résultat du calcul IA (F-PA-03)
  const [calculatingIA, setCalculatingIA] = useState(false);
  const [iaResultByPlan, setIaResultByPlan] = useState<
    Record<number, ResultatCalculPlanOccupationIA>
  >({});

  // Visualisation SVG
  const [calque, setCalque] = useState<CalqueSerre>("plan_ia");
  const [svgSelected, setSvgSelected] = useState<SelectionSerre>(null);
  const [searchAff, setSearchAff] = useState("");

  // Ajustement manuel des affectations (F-PA-08)
  const [affModalOpen, setAffModalOpen] = useState(false);
  const [affForm, setAffForm] = useState<AffectationFormState>({
    affectationId: null,
    varieteId: "",
    emplacementId: "",
    dateDebut: todayIsoClient(),
    dateFin: addDaysIso(todayIsoClient(), 60),
    justification: "",
  });
  const [affSubmitting, setAffSubmitting] = useState(false);
  const [affError, setAffError] = useState<string | null>(null);
  const [deletingAffId, setDeletingAffId] = useState<number | null>(null);

  // Validation / Rejet (F-PA-04)
  const [validationAction, setValidationAction] = useState<
    "validé" | "rejeté" | null
  >(null);
  const [dateValidation, setDateValidation] = useState(todayIsoClient);
  const [validationSubmitting, setValidationSubmitting] = useState(false);

  // Prolongation pour production de graines (F-PA-10)
  const [prolongModalOpen, setProlongModalOpen] = useState(false);
  const [prolongAffId, setProlongAffId] = useState<string>("");
  const [prolongNouvelleDateFin, setProlongNouvelleDateFin] = useState("");
  const [prolongSubmitting, setProlongSubmitting] = useState(false);
  const [prolongError, setProlongError] = useState<string | null>(null);
  const [prolongResult, setProlongResult] =
    useState<ProlongerOccupationResult | null>(null);

  const selectedPlan = useMemo(
    () => plans.find((p) => p.id === selectedPlanId) ?? null,
    [plans, selectedPlanId],
  );

  // Synchroniser le brouillon d'instructions quand on change de plan sélectionné
  const syncDraftFromPlan = useCallback((plan: PlanOccupationDetail | null) => {
    if (!plan) {
      setInstructionsTexte("");
      setInstructionsDraft([]);
      setInstructionsDirty(false);
      return;
    }
    setInstructionsTexte(plan.instructionsTexte ?? "");
    setInstructionsDraft(
      plan.instructions.map((instr) => ({
        key: `instr-${instr.id}`,
        varieteId: String(instr.varieteId),
        emplacementImposeId: instr.emplacementImposeId
          ? String(instr.emplacementImposeId)
          : "",
        quantiteCible: String(instr.quantiteCible),
        dateDebut: instr.dateDebut,
        dateFin: instr.dateFin,
      })),
    );
    setInstructionsDirty(false);
  }, []);

  const chargerDonnees = useCallback(
    async (keepSelectedId?: number | null) => {
      setLoading(true);
      setError(null);
      try {
        const [plansRes, occRes, varRes, empRes] = await Promise.all([
          apiFetch<{ items: PlanOccupationDetail[] }>("/api/plans-occupation"),
          apiFetch<OccupationSerreVue>("/api/occupation"),
          apiFetch<{ items: VarieteEnrichie[] }>("/api/varietes"),
          apiFetch<{ emplacements: EmplacementListeItem[] }>(
            "/api/emplacements",
          ),
        ]);

        const loadedPlans = plansRes.items ?? [];
        setPlans(loadedPlans);
        setOccupation(occRes);
        setVarietes(varRes.items ?? []);
        setEmplacements(
          (empRes.emplacements ?? []).filter((e) => e.type !== "alvéole"),
        );

        const targetId =
          keepSelectedId !== undefined ? keepSelectedId : selectedPlanId;
        const stillExists =
          targetId !== null && loadedPlans.some((p) => p.id === targetId);
        const nextId = stillExists
          ? targetId
          : (loadedPlans[0]?.id ?? null);

        setSelectedPlanId(nextId);
        const nextPlan = loadedPlans.find((p) => p.id === nextId) ?? null;
        syncDraftFromPlan(nextPlan);
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Impossible de charger le studio de plan d'occupation.",
        );
      } finally {
        setLoading(false);
      }
    },
    [selectedPlanId, syncDraftFromPlan],
  );

  useEffect(() => {
    void chargerDonnees(undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSelectPlan = (plan: PlanOccupationDetail) => {
    setSelectedPlanId(plan.id);
    syncDraftFromPlan(plan);
    setProlongResult(null);
    setSvgSelected(null);
  };

  const plansFiltres = useMemo(() => {
    if (!filtreStatut) return plans;
    return plans.filter((p) => p.statutValidation === filtreStatut);
  }, [plans, filtreStatut]);

  // Map affectationsOverride pour GreenhouseSvgPlan
  const affectationsOverride: AffectationOverrideMap = useMemo(() => {
    const map: Record<number, AffectationPlanValideVue[]> = {};
    if (!selectedPlan) return map;

    for (const aff of selectedPlan.affectations) {
      const entry: AffectationPlanValideVue = {
        id: aff.id,
        planOccupationId: aff.planOccupationId,
        emplacementId: aff.emplacementId,
        varieteId: aff.varieteId,
        varieteNom: aff.varieteNom,
        cultureId: aff.cultureId,
        cultureNom: aff.cultureNom,
        dateDebut: aff.dateDebut,
        dateFin: aff.dateFin,
        justification: aff.justification,
      };
      const existing = map[aff.emplacementId] ?? [];
      existing.push(entry);
      map[aff.emplacementId] = existing;
    }
    return map;
  }, [selectedPlan]);

  // Inspecteur rapide de la sélection sur le SVG
  const svgSelectionDetails = useMemo(() => {
    if (!svgSelected || !occupation || !selectedPlan) return null;

    if (svgSelected.type === "tour") {
      const tour = occupation.tours.find((t) => t.id === svgSelected.id);
      if (!tour) return null;
      const empIds = new Set<number>([
        ...tour.godets.map((g) => g.id),
        ...(tour.seau ? [tour.seau.id] : []),
      ]);
      const affs = selectedPlan.affectations.filter((a) =>
        empIds.has(a.emplacementId),
      );
      return {
        titre: `Tour ${tour.numero} (9 godets + seau)`,
        affectations: affs,
        defaultEmplacementId: tour.godets[0]?.id ?? tour.seau?.id ?? null,
      };
    }

    if (svgSelected.type === "bac") {
      const bac = occupation.bacs.find((b) => b.id === svgSelected.id);
      if (!bac) return null;
      const empIds = new Set<number>(bac.zones.map((z) => z.id));
      const affs = selectedPlan.affectations.filter((a) =>
        empIds.has(a.emplacementId),
      );
      return {
        titre: `Bac ${bac.numero} (${bac.zones.length} zone${bac.zones.length > 1 ? "s" : ""})`,
        affectations: affs,
        defaultEmplacementId: bac.zones[0]?.id ?? null,
      };
    }

    return null;
  }, [occupation, selectedPlan, svgSelected]);

  const affectationsFiltrees = useMemo(() => {
    if (!selectedPlan) return [];
    const q = searchAff.trim().toLowerCase();
    if (!q) return selectedPlan.affectations;
    return selectedPlan.affectations.filter(
      (a) =>
        a.varieteNom.toLowerCase().includes(q) ||
        a.cultureNom.toLowerCase().includes(q) ||
        a.emplacementLibelle.toLowerCase().includes(q) ||
        (a.justification ?? "").toLowerCase().includes(q),
    );
  }, [searchAff, selectedPlan]);

  // Créer un nouveau plan d'occupation
  const handleNouveauPlan = async () => {
    setCreatingPlan(true);
    try {
      const created = await apiFetch<PlanOccupationDetail>(
        "/api/plans-occupation",
        {
          method: "POST",
          body: JSON.stringify({
            dateCreation: todayIsoClient(),
            instructionsTexte: null,
            instructions: [],
          }),
        },
      );
      setPlans((prev) => [created, ...prev]);
      setSelectedPlanId(created.id);
      syncDraftFromPlan(created);
      setFiltreStatut("");
      toast.success(`Nouveau plan d'occupation #${created.id} créé.`);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Impossible de créer un nouveau plan d'occupation.",
      );
    } finally {
      setCreatingPlan(false);
    }
  };

  // Manipuler les lignes d'instructions (F-PA-02)
  const ajouterInstruction = () => {
    const debut = todayIsoClient();
    const fin = addDaysIso(debut, 60);
    setInstructionsDraft((prev) => [
      ...prev,
      {
        key: `new-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        varieteId: varietes[0] ? String(varietes[0].id) : "",
        emplacementImposeId: "",
        quantiteCible: "4",
        dateDebut: debut,
        dateFin: fin,
      },
    ]);
    setInstructionsDirty(true);
  };

  const modifierInstructionChamp = (
    key: string,
    field: keyof Omit<InstructionDraft, "key">,
    value: string,
  ) => {
    setInstructionsDraft((prev) =>
      prev.map((row) => (row.key === key ? { ...row, [field]: value } : row)),
    );
    setInstructionsDirty(true);
  };

  const supprimerInstruction = (key: string) => {
    setInstructionsDraft((prev) => prev.filter((row) => row.key !== key));
    setInstructionsDirty(true);
  };

  const sauvegarderInstructions = async (): Promise<boolean> => {
    if (!selectedPlan || selectedPlan.statutValidation !== "en attente") {
      return false;
    }

    const instructionsPayload: Array<{
      varieteId: number;
      emplacementImposeId: number | null;
      quantiteCible: number;
      dateDebut: string;
      dateFin: string;
    }> = [];

    for (let i = 0; i < instructionsDraft.length; i += 1) {
      const row = instructionsDraft[i]!;
      const varieteId = Number(row.varieteId);
      const quantiteCible = Number(row.quantiteCible);
      if (!Number.isInteger(varieteId) || varieteId <= 0) {
        toast.error(`Instruction #${i + 1} : sélectionnez une variété.`);
        return false;
      }
      if (!Number.isInteger(quantiteCible) || quantiteCible <= 0) {
        toast.error(
          `Instruction #${i + 1} : la quantité cible doit être un entier positif.`,
        );
        return false;
      }
      if (!row.dateDebut || !row.dateFin || row.dateDebut > row.dateFin) {
        toast.error(
          `Instruction #${i + 1} : vérifiez que la date de début est antérieure ou égale à la date de fin.`,
        );
        return false;
      }
      instructionsPayload.push({
        varieteId,
        emplacementImposeId: row.emplacementImposeId
          ? Number(row.emplacementImposeId)
          : null,
        quantiteCible,
        dateDebut: row.dateDebut,
        dateFin: row.dateFin,
      });
    }

    setSavingInstructions(true);
    try {
      const updated = await apiFetch<PlanOccupationDetail>(
        `/api/plans-occupation/${selectedPlan.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            instructionsTexte: instructionsTexte.trim() || null,
            instructions: instructionsPayload,
          }),
        },
      );
      setPlans((prev) =>
        prev.map((p) => (p.id === updated.id ? updated : p)),
      );
      syncDraftFromPlan(updated);
      toast.success("Instructions d'occupation enregistrées.");
      return true;
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Impossible d'enregistrer les instructions.",
      );
      return false;
    } finally {
      setSavingInstructions(false);
    }
  };

  // Calculer le plan avec l'IA (F-PA-03)
  const handleCalculerIA = async () => {
    if (!selectedPlan || selectedPlan.statutValidation !== "en attente") return;

    if (instructionsDirty) {
      const ok = await sauvegarderInstructions();
      if (!ok) return;
    }

    setCalculatingIA(true);
    try {
      const res = await apiFetch<ResultatCalculPlanOccupationIA>(
        `/api/plans-occupation/${selectedPlan.id}/calculer-ia`,
        { method: "POST" },
      );

      setIaResultByPlan((prev) => ({ ...prev, [selectedPlan.id]: res }));

      // Recharger le détail enrichi du plan pour avoir les libellés d'emplacement & variétés
      const refreshed = await apiFetch<PlanOccupationDetail>(
        `/api/plans-occupation/${selectedPlan.id}`,
      );
      setPlans((prev) =>
        prev.map((p) => (p.id === refreshed.id ? refreshed : p)),
      );
      setCalque("plan_ia");
      toast.success(
        `Plan calculé par l'IA (${res.providerUsed}) : ${res.affectations.length} affectation(s) générée(s).`,
      );
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Échec du calcul IA du plan d'occupation.",
      );
    } finally {
      setCalculatingIA(false);
    }
  };

  // Ajustement manuel : ouvrir modale création/édition (F-PA-08)
  const ouvrirAjoutAffectation = (defaultEmplacementId?: number | null) => {
    const debut = todayIsoClient();
    setAffForm({
      affectationId: null,
      varieteId: varietes[0] ? String(varietes[0].id) : "",
      emplacementId: defaultEmplacementId
        ? String(defaultEmplacementId)
        : emplacements[0]
          ? String(emplacements[0].id)
          : "",
      dateDebut: debut,
      dateFin: addDaysIso(debut, 60),
      justification: "",
    });
    setAffError(null);
    setAffModalOpen(true);
  };

  const ouvrirEditionAffectation = (aff: AffectationOccupationEnrichie) => {
    setAffForm({
      affectationId: aff.id,
      varieteId: String(aff.varieteId),
      emplacementId: String(aff.emplacementId),
      dateDebut: aff.dateDebut,
      dateFin: aff.dateFin,
      justification: aff.justification ?? "",
    });
    setAffError(null);
    setAffModalOpen(true);
  };

  const handleSubmitAffectation = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedPlan) return;
    setAffError(null);

    const varieteId = Number(affForm.varieteId);
    const emplacementId = Number(affForm.emplacementId);

    if (!Number.isInteger(varieteId) || varieteId <= 0) {
      setAffError("Sélectionnez une variété.");
      return;
    }
    if (!Number.isInteger(emplacementId) || emplacementId <= 0) {
      setAffError("Sélectionnez un emplacement.");
      return;
    }
    if (
      !affForm.dateDebut ||
      !affForm.dateFin ||
      affForm.dateDebut > affForm.dateFin
    ) {
      setAffError(
        "La date de début doit être antérieure ou égale à la date de fin.",
      );
      return;
    }

    setAffSubmitting(true);
    try {
      const isEdit = affForm.affectationId !== null;
      const res = await apiFetch<{
        affectation: AffectationOccupationEnrichie;
        plan: PlanOccupationDetail;
      }>(`/api/plans-occupation/${selectedPlan.id}/affectations`, {
        method: isEdit ? "PATCH" : "POST",
        body: JSON.stringify(
          isEdit
            ? {
                affectationId: affForm.affectationId,
                varieteId,
                emplacementId,
                dateDebut: affForm.dateDebut,
                dateFin: affForm.dateFin,
                justification: affForm.justification.trim() || null,
              }
            : {
                varieteId,
                emplacementId,
                dateDebut: affForm.dateDebut,
                dateFin: affForm.dateFin,
                justification: affForm.justification.trim() || null,
              },
        ),
      });

      setPlans((prev) =>
        prev.map((p) => (p.id === res.plan.id ? res.plan : p)),
      );
      setAffModalOpen(false);
      toast.success(
        isEdit
          ? "Affectation mise à jour manuellement."
          : "Affectation ajoutée au plan d'occupation.",
      );
    } catch (err) {
      setAffError(
        err instanceof Error
          ? err.message
          : "Impossible d'enregistrer l'affectation.",
      );
    } finally {
      setAffSubmitting(false);
    }
  };

  const handleSupprimerAffectation = async (
    aff: AffectationOccupationEnrichie,
  ) => {
    if (!selectedPlan) return;
    setDeletingAffId(aff.id);
    try {
      const res = await apiFetch<{
        affectation: AffectationOccupationEnrichie;
        plan: PlanOccupationDetail;
      }>(
        `/api/plans-occupation/${selectedPlan.id}/affectations?affectationId=${aff.id}`,
        { method: "DELETE" },
      );
      setPlans((prev) =>
        prev.map((p) => (p.id === res.plan.id ? res.plan : p)),
      );
      toast.info(`Affectation sur ${aff.emplacementLibelle} supprimée.`);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Impossible de supprimer l'affectation.",
      );
    } finally {
      setDeletingAffId(null);
    }
  };

  // Validation ou rejet du plan (F-PA-04)
  const handleConfirmerValidation = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedPlan || !validationAction) return;

    setValidationSubmitting(true);
    try {
      const updated = await apiFetch<PlanOccupationDetail>(
        `/api/plans-occupation/${selectedPlan.id}/valider`,
        {
          method: "POST",
          body: JSON.stringify({
            statutValidation: validationAction,
            dateValidation,
          }),
        },
      );
      setPlans((prev) =>
        prev.map((p) => (p.id === updated.id ? updated : p)),
      );
      setValidationAction(null);
      // Rafraîchit aussi l'occupation globale si validé
      if (validationAction === "validé") {
        const occ = await apiFetch<OccupationSerreVue>("/api/occupation");
        setOccupation(occ);
      }
      toast.success(
        validationAction === "validé"
          ? `Plan d'occupation #${updated.id} validé ! Il devient la référence sur le plan de la serre.`
          : `Plan d'occupation #${updated.id} rejeté.`,
      );
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : "Impossible de changer le statut de validation.",
      );
    } finally {
      setValidationSubmitting(false);
    }
  };

  // Prolongation pour production de graines (F-PA-10)
  const ouvrirModaleProlongation = (aff?: AffectationOccupationEnrichie) => {
    if (!selectedPlan || selectedPlan.affectations.length === 0) return;
    const cible = aff ?? selectedPlan.affectations[0]!;
    setProlongAffId(String(cible.id));
    setProlongNouvelleDateFin(addDaysIso(cible.dateFin, 30));
    setProlongError(null);
    setProlongModalOpen(true);
  };

  const handleSubmitProlongation = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!selectedPlan) return;
    setProlongError(null);

    const aff = selectedPlan.affectations.find(
      (a) => a.id === Number(prolongAffId),
    );
    if (!aff) {
      setProlongError("Sélectionnez une affectation à prolonger.");
      return;
    }
    if (!prolongNouvelleDateFin || prolongNouvelleDateFin <= aff.dateFin) {
      setProlongError(
        `La nouvelle date de fin doit être strictement postérieure au ${formatDateFr(aff.dateFin)}.`,
      );
      return;
    }

    setProlongSubmitting(true);
    try {
      const result = await apiFetch<ProlongerOccupationResult>(
        `/api/plans-occupation/${selectedPlan.id}/affectations`,
        {
          method: "PATCH",
          body: JSON.stringify({
            action: "prolonger",
            emplacementId: aff.emplacementId,
            affectationId: aff.id,
            varieteId: aff.varieteId,
            nouvelleDateFin: prolongNouvelleDateFin,
          }),
        },
      );
      setProlongResult(result);
      setProlongModalOpen(false);

      const [refreshedPlan, occ] = await Promise.all([
        apiFetch<PlanOccupationDetail>(
          `/api/plans-occupation/${selectedPlan.id}`,
        ),
        apiFetch<OccupationSerreVue>("/api/occupation"),
      ]);
      setPlans((prev) =>
        prev.map((p) => (p.id === refreshedPlan.id ? refreshedPlan : p)),
      );
      setOccupation(occ);

      if (result.conflitsSuccesseurs.length > 0) {
        toast.warning(
          `Occupation prolongée jusqu'au ${formatDateFr(result.nouvelleDateFin)} avec ${result.conflitsSuccesseurs.length} conflit(s) de succession détecté(s).`,
        );
      } else {
        toast.success(
          `Occupation de ${aff.emplacementLibelle} prolongée jusqu'au ${formatDateFr(result.nouvelleDateFin)} pour production de graines.`,
        );
      }
    } catch (err) {
      setProlongError(
        err instanceof Error
          ? err.message
          : "Impossible de prolonger cette affectation.",
      );
    } finally {
      setProlongSubmitting(false);
    }
  };

  const iaResult = selectedPlan ? iaResultByPlan[selectedPlan.id] ?? null : null;
  const estEnAttente = selectedPlan?.statutValidation === "en attente";
  const estValide = selectedPlan?.statutValidation === "validé";

  return (
    <div className="mx-auto max-w-7xl space-y-5 px-4 py-5 sm:px-6 lg:px-8">
      {/* En-tête */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-semibold tracking-wider text-[var(--color-graine)] uppercase">
            Studio Plan d&apos;occupation IA
          </p>
          <h1 className="mt-0.5 text-2xl font-bold tracking-tight text-[var(--color-ink)] sm:text-3xl">
            Plan d&apos;occupation de la serre
          </h1>
          <p className="mt-1 text-sm text-[var(--color-ink-muted)]">
            Saisissez vos instructions, lancez le calcul IA, visualisez et
            ajustez les affectations directement sur le plan 2D avant
            validation.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            icon={<RefreshCw className="h-4 w-4" />}
            onClick={() => void chargerDonnees(selectedPlanId)}
            disabled={loading}
          >
            Actualiser
          </Button>
          <Button
            variant="violet"
            loading={creatingPlan}
            icon={<Plus className="h-4 w-4" />}
            onClick={() => void handleNouveauPlan()}
          >
            Nouveau plan d&apos;occupation
          </Button>
        </div>
      </div>

      {/* Navigation vers les 3 sous-sections */}
      <nav
        aria-label="Sous-sections Planification"
        className="flex flex-wrap gap-2 rounded-2xl border border-[var(--color-border)] bg-white p-1.5 shadow-xs"
      >
        <Link
          href="/planification"
          className="inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold text-[var(--color-ink-muted)] transition-colors hover:bg-[var(--color-foret-light)] hover:text-[var(--color-foret)]"
        >
          <CalendarDays className="h-4 w-4" aria-hidden="true" />
          <span>Calendrier de semis</span>
        </Link>
        <Link
          href="/planification/occupation"
          aria-current="page"
          className="inline-flex items-center gap-2 rounded-xl bg-[var(--color-graine)] px-3.5 py-2 text-sm font-semibold text-white shadow-xs"
        >
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          <span>Studio Plan d&apos;occupation IA</span>
        </Link>
        <Link
          href="/planification/analyse"
          className="inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold text-[var(--color-ink-muted)] transition-colors hover:bg-[var(--color-foret-light)] hover:text-[var(--color-foret)]"
        >
          <GitCompareArrows className="h-4 w-4" aria-hidden="true" />
          <span>Successions &amp; Écarts</span>
        </Link>
      </nav>

      {error && (
        <ToastBanner
          type="error"
          message={error}
          onClose={() => setError(null)}
        />
      )}

      {loading ? (
        <Card>
          <div className="flex items-center justify-center py-14 text-sm text-[var(--color-ink-muted)]">
            Chargement du studio Plan d&apos;occupation…
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Colonne gauche : Liste des plans d'occupation */}
          <div className="space-y-3 lg:col-span-4 xl:col-span-3">
            <Card padding="sm">
              <div className="flex items-center justify-between gap-2 pb-2.5">
                <h2 className="text-sm font-semibold text-[var(--color-ink)]">
                  Plans d&apos;occupation ({plansFiltres.length})
                </h2>
              </div>

              {/* Filtres statut validation */}
              <div className="mb-3 flex flex-wrap gap-1">
                {(
                  [
                    { value: "", label: "Tous" },
                    { value: "en attente", label: "En attente" },
                    { value: "validé", label: "Validés" },
                    { value: "rejeté", label: "Rejetés" },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.label}
                    type="button"
                    onClick={() => setFiltreStatut(tab.value)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                      filtreStatut === tab.value
                        ? "bg-[var(--color-foret)] text-white"
                        : "bg-[var(--color-surface)] text-[var(--color-ink-muted)] hover:bg-[var(--color-foret-light)]"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {plansFiltres.length === 0 ? (
                <p className="rounded-xl bg-[var(--color-surface)] px-3 py-6 text-center text-xs text-[var(--color-ink-muted)]">
                  Aucun plan dans ce filtre.
                </p>
              ) : (
                <ul className="space-y-2">
                  {plansFiltres.map((plan) => {
                    const isActive = plan.id === selectedPlanId;
                    const badge =
                      STATUT_VALIDATION_STYLES[plan.statutValidation];
                    return (
                      <li key={plan.id}>
                        <button
                          type="button"
                          onClick={() => handleSelectPlan(plan)}
                          className={`w-full rounded-xl border p-3 text-left transition-all ${
                            isActive
                              ? "border-[var(--color-graine)] bg-[var(--color-graine-light)]/60 shadow-xs"
                              : "border-[var(--color-border)] bg-white hover:border-[var(--color-foret)]/40 hover:bg-[var(--color-surface)]"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-bold text-[var(--color-ink)]">
                              Plan #{plan.id}
                            </span>
                            <span
                              className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badge.bg} ${badge.text} ${badge.border}`}
                            >
                              {badge.label}
                            </span>
                          </div>
                          <div className="mt-1 text-xs text-[var(--color-ink-muted)]">
                            Créé le {formatDateFr(plan.dateCreation)}
                            {plan.dateValidation && (
                              <span>
                                {" "}
                                · Décision le {formatDateFr(plan.dateValidation)}
                              </span>
                            )}
                          </div>
                          <div className="mt-1.5 flex items-center gap-3 text-[11px] font-medium text-[var(--color-ink-muted)]">
                            <span>
                              {plan.instructions.length} instruction
                              {plan.instructions.length > 1 ? "s" : ""}
                            </span>
                            <span>•</span>
                            <span className="text-[var(--color-graine)]">
                              {plan.affectations.length} affectation
                              {plan.affectations.length > 1 ? "s" : ""}
                            </span>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>
          </div>

          {/* Colonne droite : Espace de travail du plan sélectionné */}
          <div className="space-y-5 lg:col-span-8 xl:col-span-9">
            {!selectedPlan ? (
              <EmptyState
                title="Aucun plan d'occupation sélectionné"
                description="Créez un nouveau plan d'occupation pour saisir vos objectifs de culture et lancer l'optimisation IA sur la serre."
                icon={<Sparkles className="h-5 w-5" />}
                action={
                  <Button
                    variant="violet"
                    loading={creatingPlan}
                    icon={<Plus className="h-4 w-4" />}
                    onClick={() => void handleNouveauPlan()}
                  >
                    Créer mon premier plan d&apos;occupation
                  </Button>
                }
              />
            ) : (
              <>
                {/* Bandeau d'état & actions de validation (F-PA-04) / Prolongation (F-PA-10) */}
                <Card padding="md">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-bold text-[var(--color-ink)]">
                          Plan d&apos;occupation #{selectedPlan.id}
                        </h2>
                        <span
                          className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${STATUT_VALIDATION_STYLES[selectedPlan.statutValidation].bg} ${STATUT_VALIDATION_STYLES[selectedPlan.statutValidation].text} ${STATUT_VALIDATION_STYLES[selectedPlan.statutValidation].border}`}
                        >
                          {
                            STATUT_VALIDATION_STYLES[
                              selectedPlan.statutValidation
                            ].label
                          }
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[var(--color-ink-muted)]">
                        Créé le {formatDateFr(selectedPlan.dateCreation)}
                        {selectedPlan.dateValidation &&
                          ` · ${selectedPlan.statutValidation === "validé" ? "Validé" : "Rejeté"} le ${formatDateFr(selectedPlan.dateValidation)}`}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {estEnAttente && (
                        <>
                          <Button
                            variant="violet"
                            loading={calculatingIA}
                            icon={<Sparkles className="h-4 w-4" />}
                            onClick={() => void handleCalculerIA()}
                          >
                            Calculer le plan avec l&apos;IA
                          </Button>
                          <Button
                            variant="primary"
                            icon={<CheckCircle2 className="h-4 w-4" />}
                            onClick={() => {
                              setDateValidation(todayIsoClient());
                              setValidationAction("validé");
                            }}
                          >
                            Valider le plan
                          </Button>
                          <Button
                            variant="danger"
                            icon={<XCircle className="h-4 w-4" />}
                            onClick={() => {
                              setDateValidation(todayIsoClient());
                              setValidationAction("rejeté");
                            }}
                          >
                            Rejeter
                          </Button>
                        </>
                      )}

                      {estValide && selectedPlan.affectations.length > 0 && (
                        <Button
                          variant="violet"
                          icon={<CalendarClock className="h-4 w-4" />}
                          onClick={() => ouvrirModaleProlongation()}
                        >
                          Prolonger pour production de graines
                        </Button>
                      )}
                    </div>
                  </div>

                  {/* Résultat du dernier calcul IA (justification + avertissements + provider) */}
                  {iaResult && (
                    <div className="mt-4 space-y-2.5 rounded-2xl border border-[var(--color-graine)]/35 bg-[var(--color-graine-light)] p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-sm font-bold text-[#5B21B6]">
                          <Sparkles className="h-4 w-4" aria-hidden="true" />
                          <span>Synthèse du calcul IA</span>
                        </div>
                        <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-semibold text-[#5B21B6] shadow-xs">
                          Fournisseur IA : {iaResult.providerUsed}
                        </span>
                      </div>
                      <p className="text-sm leading-relaxed text-[var(--color-ink)]">
                        {iaResult.justification}
                      </p>
                      {iaResult.avertissements.length > 0 && (
                        <div className="rounded-xl border border-[var(--color-ambre)]/40 bg-[var(--color-ambre-light)] p-3">
                          <div className="flex items-center gap-1.5 text-xs font-bold text-[#8A4F10]">
                            <AlertTriangle
                              className="h-4 w-4"
                              aria-hidden="true"
                            />
                            <span>
                              Avertissements post-validation (
                              {iaResult.avertissements.length})
                            </span>
                          </div>
                          <ul className="mt-1.5 list-disc space-y-1 pl-5 text-xs text-[#8A4F10]">
                            {iaResult.avertissements.map((warn, idx) => (
                              <li key={idx}>{warn}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Alerte de conflits suite à une prolongation F-PA-10 */}
                  {prolongResult && (
                    <div className="mt-4 rounded-2xl border border-[var(--color-graine)]/35 bg-[var(--color-graine-light)]/70 p-3.5 text-sm">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-[#5B21B6]">
                          Prolongation appliquée sur{" "}
                          {prolongResult.affectation.emplacementLibelle} :{" "}
                          {formatDateFr(prolongResult.ancienneDateFin)} →{" "}
                          {formatDateFr(prolongResult.nouvelleDateFin)}
                        </span>
                        <button
                          type="button"
                          onClick={() => setProlongResult(null)}
                          className="text-xs text-[var(--color-ink-muted)] hover:underline"
                        >
                          Masquer
                        </button>
                      </div>
                      {prolongResult.conflitsSuccesseurs.length > 0 && (
                        <div className="mt-2 rounded-xl border border-[var(--color-ambre)]/40 bg-[var(--color-ambre-light)] p-2.5 text-xs text-[#8A4F10]">
                          <p className="font-semibold">
                            Conflits avec des cultures successeures sur le même
                            emplacement :
                          </p>
                          <ul className="mt-1 list-disc pl-4">
                            {prolongResult.conflitsSuccesseurs.map((c) => (
                              <li key={c.id}>
                                {c.varieteNom} ({formatDateFr(c.dateDebut)} →{" "}
                                {formatDateFr(c.dateFin)})
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
                </Card>

                {/* Éditeur d'instructions d'occupation (F-PA-02) */}
                <Card padding="md">
                  <CardHeader>
                    <div>
                      <CardTitle>
                        Instructions d&apos;occupation (F-PA-02)
                      </CardTitle>
                      <CardDescription>
                        {estEnAttente
                          ? "Définissez les variétés souhaitées, quantités cibles, emplacements imposés et orientations libres pour guider l'IA."
                          : "Ce plan n'est plus en attente : les instructions sont en lecture seule."}
                      </CardDescription>
                    </div>
                    {estEnAttente && (
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          variant="secondary"
                          size="sm"
                          icon={<Plus className="h-4 w-4" />}
                          onClick={ajouterInstruction}
                        >
                          Ajouter une instruction
                        </Button>
                        <Button
                          variant="primary"
                          size="sm"
                          loading={savingInstructions}
                          disabled={!instructionsDirty}
                          icon={<Save className="h-4 w-4" />}
                          onClick={() => void sauvegarderInstructions()}
                        >
                          Enregistrer
                        </Button>
                      </div>
                    )}
                  </CardHeader>

                  <CardContent className="space-y-4">
                    {/* Liste dynamique des instructions structurées */}
                    {instructionsDraft.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-5 text-center text-xs text-[var(--color-ink-muted)]">
                        Aucune instruction structurée pour le moment.{" "}
                        {estEnAttente &&
                          "Cliquez sur « Ajouter une instruction » ou saisissez des orientations libres ci-dessous."}
                      </div>
                    ) : (
                      <div className="space-y-2.5">
                        {instructionsDraft.map((row, idx) => (
                          <div
                            key={row.key}
                            className="grid grid-cols-1 gap-2.5 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)]/60 p-3 sm:grid-cols-12 sm:items-end"
                          >
                            <div className="sm:col-span-3">
                              <label className="mb-1 block text-[11px] font-semibold text-[var(--color-ink-muted)]">
                                #{idx + 1} Variété *
                              </label>
                              <select
                                disabled={!estEnAttente}
                                value={row.varieteId}
                                onChange={(e) =>
                                  modifierInstructionChamp(
                                    row.key,
                                    "varieteId",
                                    e.target.value,
                                  )
                                }
                                className="w-full rounded-lg border border-[var(--color-border)] bg-white px-2.5 py-1.5 text-xs text-[var(--color-ink)] disabled:bg-gray-50"
                              >
                                <option value="">Choisir…</option>
                                {varietes.map((v) => (
                                  <option key={v.id} value={v.id}>
                                    {v.nom} ({v.cultureNom})
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="sm:col-span-3">
                              <label className="mb-1 block text-[11px] font-semibold text-[var(--color-ink-muted)]">
                                Emplacement imposé (optionnel)
                              </label>
                              <select
                                disabled={!estEnAttente}
                                value={row.emplacementImposeId}
                                onChange={(e) =>
                                  modifierInstructionChamp(
                                    row.key,
                                    "emplacementImposeId",
                                    e.target.value,
                                  )
                                }
                                className="w-full rounded-lg border border-[var(--color-border)] bg-white px-2.5 py-1.5 text-xs text-[var(--color-ink)] disabled:bg-gray-50"
                              >
                                <option value="">Libre (choix IA)</option>
                                {emplacements.map((emp) => (
                                  <option key={emp.id} value={emp.id}>
                                    {libelleEmplacementCroissance(emp)}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="sm:col-span-1">
                              <label className="mb-1 block text-[11px] font-semibold text-[var(--color-ink-muted)]">
                                Qté *
                              </label>
                              <input
                                type="number"
                                min={1}
                                step={1}
                                disabled={!estEnAttente}
                                value={row.quantiteCible}
                                onChange={(e) =>
                                  modifierInstructionChamp(
                                    row.key,
                                    "quantiteCible",
                                    e.target.value,
                                  )
                                }
                                className="w-full rounded-lg border border-[var(--color-border)] bg-white px-2 py-1.5 text-xs text-[var(--color-ink)] disabled:bg-gray-50"
                              />
                            </div>

                            <div className="sm:col-span-2">
                              <label className="mb-1 block text-[11px] font-semibold text-[var(--color-ink-muted)]">
                                Début *
                              </label>
                              <input
                                type="date"
                                disabled={!estEnAttente}
                                value={row.dateDebut}
                                onChange={(e) =>
                                  modifierInstructionChamp(
                                    row.key,
                                    "dateDebut",
                                    e.target.value,
                                  )
                                }
                                className="w-full rounded-lg border border-[var(--color-border)] bg-white px-2 py-1.5 text-xs text-[var(--color-ink)] disabled:bg-gray-50"
                              />
                            </div>

                            <div className="sm:col-span-2">
                              <label className="mb-1 block text-[11px] font-semibold text-[var(--color-ink-muted)]">
                                Fin *
                              </label>
                              <input
                                type="date"
                                disabled={!estEnAttente}
                                value={row.dateFin}
                                onChange={(e) =>
                                  modifierInstructionChamp(
                                    row.key,
                                    "dateFin",
                                    e.target.value,
                                  )
                                }
                                className="w-full rounded-lg border border-[var(--color-border)] bg-white px-2 py-1.5 text-xs text-[var(--color-ink)] disabled:bg-gray-50"
                              />
                            </div>

                            <div className="flex justify-end sm:col-span-1">
                              {estEnAttente && (
                                <Button
                                  variant="ghost"
                                  size="xs"
                                  aria-label={`Supprimer l'instruction #${idx + 1}`}
                                  icon={
                                    <Trash2 className="h-3.5 w-3.5 text-red-600" />
                                  }
                                  onClick={() => supprimerInstruction(row.key)}
                                />
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Orientations en texte libre */}
                    <div>
                      <label
                        htmlFor="instructions-texte"
                        className="mb-1 block text-xs font-semibold text-[var(--color-ink-muted)]"
                      >
                        Orientations libres pour l&apos;IA (associations
                        symbiotiques, regroupements, contraintes de saison…)
                      </label>
                      <textarea
                        id="instructions-texte"
                        rows={3}
                        disabled={!estEnAttente}
                        value={instructionsTexte}
                        onChange={(e) => {
                          setInstructionsTexte(e.target.value);
                          setInstructionsDirty(true);
                        }}
                        placeholder="Ex. : Regrouper les fraisiers sur T1 et T2, associer le basilic à proximité des tomates dans les seaux, privilégier les bacs pour les légumes-racines…"
                        className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)] focus:border-[var(--color-graine)] focus:outline-none disabled:bg-gray-50"
                      />
                    </div>
                  </CardContent>
                </Card>

                {/* Visualisation directe sur le plan 2D SVG (calque plan_ia + affectationsOverride) */}
                {occupation && (
                  <Card padding="md">
                    <CardHeader>
                      <div>
                        <CardTitle>
                          Visualisation sur le plan 2D de la serre
                        </CardTitle>
                        <CardDescription>
                          Le calque <strong>Plan IA</strong> projette en direct
                          les {selectedPlan.affectations.length} affectation(s)
                          du plan #{selectedPlan.id}. Cliquez sur une tour ou un
                          bac pour inspecter ses emplacements.
                        </CardDescription>
                      </div>
                    </CardHeader>

                    <CardContent className="space-y-3">
                      <GreenhouseSvgPlan
                        occupation={occupation}
                        calque={calque}
                        onCalqueChange={setCalque}
                        affectationsOverride={affectationsOverride}
                        selected={svgSelected}
                        onSelect={setSvgSelected}
                      />

                      {svgSelectionDetails && (
                        <div className="rounded-2xl border border-[var(--color-graine)]/35 bg-[var(--color-graine-light)]/50 p-3.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="text-sm font-bold text-[#5B21B6]">
                              {svgSelectionDetails.titre} —{" "}
                              {svgSelectionDetails.affectations.length}{" "}
                              affectation(s) dans le plan #{selectedPlan.id}
                            </div>
                            <div className="flex items-center gap-2">
                              {estEnAttente && (
                                <Button
                                  variant="violet"
                                  size="xs"
                                  icon={<Plus className="h-3.5 w-3.5" />}
                                  onClick={() =>
                                    ouvrirAjoutAffectation(
                                      svgSelectionDetails.defaultEmplacementId,
                                    )
                                  }
                                >
                                  Ajouter ici
                                </Button>
                              )}
                              <Button
                                variant="ghost"
                                size="xs"
                                onClick={() => setSvgSelected(null)}
                              >
                                Fermer
                              </Button>
                            </div>
                          </div>

                          {svgSelectionDetails.affectations.length === 0 ? (
                            <p className="mt-2 text-xs text-[var(--color-ink-muted)]">
                              Aucune affectation planifiée sur cet élément.
                            </p>
                          ) : (
                            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                              {svgSelectionDetails.affectations.map((aff) => (
                                <div
                                  key={aff.id}
                                  className="rounded-xl border border-[var(--color-graine)]/25 bg-white p-2.5 text-xs"
                                >
                                  <div className="flex items-center justify-between gap-1">
                                    <span className="font-bold text-[#5B21B6]">
                                      {aff.emplacementLibelle}
                                    </span>
                                    {estEnAttente && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          ouvrirEditionAffectation(aff)
                                        }
                                        className="text-[var(--color-ink-muted)] hover:text-[var(--color-graine)]"
                                        aria-label={`Modifier ${aff.emplacementLibelle}`}
                                      >
                                        <Pencil className="h-3.5 w-3.5" />
                                      </button>
                                    )}
                                  </div>
                                  <div className="mt-0.5 font-semibold text-[var(--color-ink)]">
                                    {aff.varieteNom}
                                  </div>
                                  <div className="text-[11px] text-[var(--color-ink-muted)]">
                                    {formatDateFr(aff.dateDebut)} →{" "}
                                    {formatDateFr(aff.dateFin)}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                )}

                {/* Table des affectations + Ajustement manuel (F-PA-08) */}
                <Card padding="md">
                  <CardHeader>
                    <div>
                      <CardTitle>
                        Affectations du plan ({selectedPlan.affectations.length}
                        )
                      </CardTitle>
                      <CardDescription>
                        {estEnAttente
                          ? "Ajustez manuellement les emplacements, dates ou variétés avant de valider le plan."
                          : estValide
                            ? "Plan validé — vous pouvez prolonger une affectation pour la production de graines."
                            : "Plan rejeté (consultation en lecture seule)."}
                      </CardDescription>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="search"
                        value={searchAff}
                        onChange={(e) => setSearchAff(e.target.value)}
                        placeholder="Filtrer variété ou emplacement…"
                        className="rounded-xl border border-[var(--color-border)] bg-white px-3 py-1.5 text-xs text-[var(--color-ink)] focus:border-[var(--color-foret)] focus:outline-none sm:text-sm"
                      />
                      {estEnAttente && (
                        <Button
                          variant="primary"
                          size="sm"
                          icon={<Plus className="h-4 w-4" />}
                          onClick={() => ouvrirAjoutAffectation(null)}
                        >
                          Ajouter une affectation
                        </Button>
                      )}
                    </div>
                  </CardHeader>

                  <CardContent>
                    {affectationsFiltrees.length === 0 ? (
                      <EmptyState
                        title="Aucune affectation dans ce plan"
                        description={
                          estEnAttente
                            ? "Lancez le calcul IA ou ajoutez manuellement une affectation pour commencer."
                            : "Ce plan ne comporte aucune affectation."
                        }
                        icon={<Sprout className="h-5 w-5" />}
                      />
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full min-w-[680px] border-collapse text-left text-sm">
                          <thead>
                            <tr className="border-b border-[var(--color-border)] text-xs font-semibold text-[var(--color-ink-muted)] uppercase">
                              <th className="py-2.5 pr-3">Emplacement</th>
                              <th className="px-3 py-2.5">Variété</th>
                              <th className="px-3 py-2.5">Période</th>
                              <th className="px-3 py-2.5">Justification</th>
                              <th className="py-2.5 pl-3 text-right">
                                Actions
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[var(--color-border)]">
                            {affectationsFiltrees.map((aff) => (
                              <tr
                                key={aff.id}
                                className="hover:bg-[var(--color-surface)]/70"
                              >
                                <td className="py-2.5 pr-3 align-top">
                                  <div className="font-semibold text-[var(--color-ink)]">
                                    {aff.emplacementLibelle}
                                  </div>
                                  <span className="inline-block rounded-md bg-[var(--color-surface)] px-1.5 py-0.5 text-[11px] text-[var(--color-ink-muted)]">
                                    {aff.emplacement.type}
                                  </span>
                                </td>
                                <td className="px-3 py-2.5 align-top">
                                  <div className="font-semibold text-[var(--color-ink)]">
                                    {aff.varieteNom}
                                  </div>
                                  <div className="text-xs text-[var(--color-ink-muted)]">
                                    {aff.cultureNom}
                                  </div>
                                </td>
                                <td className="px-3 py-2.5 align-top whitespace-nowrap text-xs text-[var(--color-ink)]">
                                  {formatDateFr(aff.dateDebut)} →{" "}
                                  {formatDateFr(aff.dateFin)}
                                </td>
                                <td className="max-w-xs px-3 py-2.5 align-top text-xs text-[var(--color-ink-muted)]">
                                  {aff.justification ?? "—"}
                                </td>
                                <td className="py-2.5 pl-3 text-right align-top">
                                  <div className="inline-flex items-center justify-end gap-1">
                                    {estEnAttente && (
                                      <>
                                        <Button
                                          variant="ghost"
                                          size="xs"
                                          aria-label={`Modifier l'affectation #${aff.id}`}
                                          icon={
                                            <Pencil className="h-3.5 w-3.5" />
                                          }
                                          onClick={() =>
                                            ouvrirEditionAffectation(aff)
                                          }
                                        >
                                          Modifier
                                        </Button>
                                        <Button
                                          variant="ghost"
                                          size="xs"
                                          loading={deletingAffId === aff.id}
                                          aria-label={`Supprimer l'affectation #${aff.id}`}
                                          icon={
                                            <Trash2 className="h-3.5 w-3.5 text-red-600" />
                                          }
                                          onClick={() =>
                                            void handleSupprimerAffectation(aff)
                                          }
                                        />
                                      </>
                                    )}
                                    {estValide && (
                                      <Button
                                        variant="secondary"
                                        size="xs"
                                        icon={
                                          <CalendarClock className="h-3.5 w-3.5 text-[var(--color-graine)]" />
                                        }
                                        onClick={() =>
                                          ouvrirModaleProlongation(aff)
                                        }
                                      >
                                        Prolonger graines
                                      </Button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </>
            )}
          </div>
        </div>
      )}

      {/* Modale F-PA-08 : Ajouter / Modifier une affectation */}
      <Modal
        open={affModalOpen}
        onClose={() => setAffModalOpen(false)}
        title={
          affForm.affectationId !== null
            ? `Modifier l'affectation #${affForm.affectationId}`
            : "Ajouter une affectation manuelle"
        }
        description="Les godets ont une capacité maximale d'un plant par période (aucun chevauchement temporel autorisé)."
        size="md"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setAffModalOpen(false)}
              disabled={affSubmitting}
            >
              Annuler
            </Button>
            <Button
              type="submit"
              form="affectation-form"
              variant="primary"
              loading={affSubmitting}
            >
              {affForm.affectationId !== null
                ? "Enregistrer"
                : "Ajouter l'affectation"}
            </Button>
          </>
        }
      >
        <form
          id="affectation-form"
          onSubmit={(e) => void handleSubmitAffectation(e)}
          className="space-y-4"
        >
          {affError && <ToastBanner type="error" message={affError} />}

          <div>
            <label
              htmlFor="aff-variete"
              className="mb-1 block text-sm font-medium text-[var(--color-ink)]"
            >
              Variété *
            </label>
            <select
              id="aff-variete"
              required
              value={affForm.varieteId}
              onChange={(e) =>
                setAffForm((prev) => ({ ...prev, varieteId: e.target.value }))
              }
              className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)]"
            >
              <option value="">Sélectionner une variété…</option>
              {varietes.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.nom} ({v.cultureNom})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="aff-emplacement"
              className="mb-1 block text-sm font-medium text-[var(--color-ink)]"
            >
              Emplacement de croissance (godet, seau, zone de bac) *
            </label>
            <select
              id="aff-emplacement"
              required
              value={affForm.emplacementId}
              onChange={(e) =>
                setAffForm((prev) => ({
                  ...prev,
                  emplacementId: e.target.value,
                }))
              }
              className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)]"
            >
              <option value="">Sélectionner un emplacement…</option>
              {emplacements.map((emp) => (
                <option key={emp.id} value={emp.id}>
                  {libelleEmplacementCroissance(emp)} — {emp.type}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="aff-debut"
                className="mb-1 block text-sm font-medium text-[var(--color-ink)]"
              >
                Date de début *
              </label>
              <input
                id="aff-debut"
                type="date"
                required
                value={affForm.dateDebut}
                onChange={(e) =>
                  setAffForm((prev) => ({ ...prev, dateDebut: e.target.value }))
                }
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)]"
              />
            </div>

            <div>
              <label
                htmlFor="aff-fin"
                className="mb-1 block text-sm font-medium text-[var(--color-ink)]"
              >
                Date de fin *
              </label>
              <input
                id="aff-fin"
                type="date"
                required
                value={affForm.dateFin}
                onChange={(e) =>
                  setAffForm((prev) => ({ ...prev, dateFin: e.target.value }))
                }
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)]"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="aff-justif"
              className="mb-1 block text-sm font-medium text-[var(--color-ink)]"
            >
              Justification / note (optionnel)
            </label>
            <textarea
              id="aff-justif"
              rows={2}
              value={affForm.justification}
              onChange={(e) =>
                setAffForm((prev) => ({
                  ...prev,
                  justification: e.target.value,
                }))
              }
              placeholder="Ex. : Ajustement manuel pour favoriser l'ensoleillement en haut de tour"
              className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)]"
            />
          </div>
        </form>
      </Modal>

      {/* Modale F-PA-04 : Validation / Rejet du plan */}
      <Modal
        open={validationAction !== null}
        onClose={() => setValidationAction(null)}
        title={
          validationAction === "validé"
            ? `Valider le plan d'occupation #${selectedPlan?.id ?? ""}`
            : `Rejeter le plan d'occupation #${selectedPlan?.id ?? ""}`
        }
        description={
          validationAction === "validé"
            ? "Une fois validé, le plan ne pourra plus être modifié librement (seule la prolongation pour production de graines reste disponible) et ses affectations apparaîtront sur le plan de la serre."
            : "Un plan rejeté est conservé dans l'historique en lecture seule."
        }
        size="sm"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setValidationAction(null)}
              disabled={validationSubmitting}
            >
              Annuler
            </Button>
            <Button
              type="submit"
              form="valider-plan-form"
              variant={validationAction === "validé" ? "primary" : "danger"}
              loading={validationSubmitting}
            >
              {validationAction === "validé"
                ? "Confirmer la validation"
                : "Confirmer le rejet"}
            </Button>
          </>
        }
      >
        <form
          id="valider-plan-form"
          onSubmit={(e) => void handleConfirmerValidation(e)}
          className="space-y-4"
        >
          <div>
            <label
              htmlFor="date-validation"
              className="mb-1 block text-sm font-medium text-[var(--color-ink)]"
            >
              Date de décision *
            </label>
            <input
              id="date-validation"
              type="date"
              required
              value={dateValidation}
              onChange={(e) => setDateValidation(e.target.value)}
              className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)]"
            />
          </div>
        </form>
      </Modal>

      {/* Modale F-PA-10 : Prolonger l'occupation pour production de graines */}
      <Modal
        open={prolongModalOpen}
        onClose={() => setProlongModalOpen(false)}
        title="Prolonger pour production de graines"
        description="Étend la date de fin d'une affectation sur un plan validé lorsque le plant est laissé monter en graines."
        size="md"
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() => setProlongModalOpen(false)}
              disabled={prolongSubmitting}
            >
              Annuler
            </Button>
            <Button
              type="submit"
              form="prolonger-graines-form"
              variant="violet"
              loading={prolongSubmitting}
              icon={<CalendarClock className="h-4 w-4" />}
            >
              Prolonger l&apos;occupation
            </Button>
          </>
        }
      >
        {selectedPlan && (
          <form
            id="prolonger-graines-form"
            onSubmit={(e) => void handleSubmitProlongation(e)}
            className="space-y-4"
          >
            {prolongError && (
              <ToastBanner type="error" message={prolongError} />
            )}

            <div>
              <label
                htmlFor="prolong-aff"
                className="mb-1 block text-sm font-medium text-[var(--color-ink)]"
              >
                Affectation à prolonger *
              </label>
              <select
                id="prolong-aff"
                required
                value={prolongAffId}
                onChange={(e) => {
                  const nextId = e.target.value;
                  setProlongAffId(nextId);
                  const found = selectedPlan.affectations.find(
                    (a) => a.id === Number(nextId),
                  );
                  if (found) {
                    setProlongNouvelleDateFin(addDaysIso(found.dateFin, 30));
                  }
                }}
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)]"
              >
                {selectedPlan.affectations.map((aff) => (
                  <option key={aff.id} value={aff.id}>
                    {aff.emplacementLibelle} — {aff.varieteNom} (fin actuelle :{" "}
                    {formatDateFr(aff.dateFin)})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="prolong-date-fin"
                className="mb-1 block text-sm font-medium text-[var(--color-ink)]"
              >
                Nouvelle date de fin *
              </label>
              <input
                id="prolong-date-fin"
                type="date"
                required
                value={prolongNouvelleDateFin}
                onChange={(e) => setProlongNouvelleDateFin(e.target.value)}
                className="w-full rounded-xl border border-[var(--color-border)] bg-white px-3 py-2 text-sm text-[var(--color-ink)]"
              />
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
