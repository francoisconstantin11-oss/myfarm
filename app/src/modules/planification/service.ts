import { and, desc, eq, ne } from "drizzle-orm";
import {
  affectationOccupation,
  culture,
  emplacement,
  instructionOccupation,
  planOccupation,
  planSemis,
  plateauSemis,
  variete,
} from "@/db/schema";
import type { TypeEmplacement } from "@/db/schema/00-enums";
import {
  CapacityError,
  ConflictError,
  InvalidTransitionError,
  NotFoundError,
  ValidationError,
} from "@/shared/errors";
import {
  construireEmplacementsMap,
  enrichirAffectation,
  obtenirPlanOccupation,
  obtenirPlanSemis,
  todayIso,
  type AffectationOccupationEnrichie,
  type DbOrTx,
  type PlanOccupationDetail,
  type PlanSemisEnrichi,
} from "./queries";
import {
  ajusterAffectationsPlanSchema,
  changerStatutPlanSemisSchema,
  creerPlanOccupationSchema,
  creerPlanSemisSchema,
  modifierInstructionsOccupationSchema,
  modifierPlanSemisSchema,
  prolongerOccupationSchema,
  validerOuRejeterPlanOccupationSchema,
  type AjusterAffectationsPlanInput,
  type ChangerStatutPlanSemisInput,
  type CreerPlanOccupationInput,
  type CreerPlanSemisInput,
  type InstructionOccupationInput,
  type ModifierInstructionsOccupationInput,
  type ModifierPlanSemisInput,
  type ProlongerOccupationInput,
  type ValiderOuRejeterPlanOccupationInput,
} from "./schemas";

const TYPES_SEMIS_DIRECT_AUTORISES: readonly TypeEmplacement[] = [
  "zone de bac",
  "seau",
];

const TYPES_OCCUPATION_AUTORISES: readonly TypeEmplacement[] = [
  "godet",
  "seau",
  "zone de bac",
];

function verifierVarieteExiste(tx: DbOrTx, varieteId: number): void {
  const row = tx
    .select({ id: variete.id })
    .from(variete)
    .where(eq(variete.id, varieteId))
    .get();
  if (!row) {
    throw new NotFoundError(`Variété introuvable (id=${varieteId}).`);
  }
}

function verifierPlateauExiste(tx: DbOrTx, plateauId: number): void {
  const row = tx
    .select({ id: plateauSemis.id })
    .from(plateauSemis)
    .where(eq(plateauSemis.id, plateauId))
    .get();
  if (!row) {
    throw new NotFoundError(
      `Plateau de semis introuvable (id=${plateauId}).`,
    );
  }
}

function verifierEmplacementExisteEtType(
  tx: DbOrTx,
  emplacementId: number,
  typesAutorises: readonly TypeEmplacement[],
  contexte: string,
): typeof emplacement.$inferSelect {
  const row = tx
    .select()
    .from(emplacement)
    .where(eq(emplacement.id, emplacementId))
    .get();

  if (!row) {
    throw new NotFoundError(`Emplacement introuvable (id=${emplacementId}).`);
  }

  if (!typesAutorises.includes(row.type)) {
    throw new ValidationError(
      `L'emplacement #${emplacementId} de type « ${row.type} » n'est pas autorisé pour ${contexte} (types autorisés : ${typesAutorises.join(", ")}).`,
      { emplacementId, type: row.type, typesAutorises },
    );
  }

  return row;
}

function periodesSeChevauchentStrictement(
  debutA: string,
  finA: string,
  debutB: string,
  finB: string,
): boolean {
  if (debutA === debutB && finA === finB) return true;
  return debutA < finB && finA > debutB;
}

function verifierCapaciteGodetPlan(
  tx: DbOrTx,
  planOccupationId: number,
  emplacementId: number,
  dateDebut: string,
  dateFin: string,
  excludeAffectationId?: number,
): void {
  const conditions = [
    eq(affectationOccupation.planOccupationId, planOccupationId),
    eq(affectationOccupation.emplacementId, emplacementId),
  ];
  if (excludeAffectationId !== undefined) {
    conditions.push(ne(affectationOccupation.id, excludeAffectationId));
  }

  const existantes = tx
    .select()
    .from(affectationOccupation)
    .where(and(...conditions))
    .all();

  const conflit = existantes.find((aff) =>
    periodesSeChevauchentStrictement(
      aff.dateDebut,
      aff.dateFin,
      dateDebut,
      dateFin,
    ),
  );

  if (conflit) {
    throw new CapacityError(
      `Le godet #${emplacementId} est déjà affecté sur une période chevauchante (${conflit.dateDebut} → ${conflit.dateFin}, affectation #${conflit.id}).`,
      {
        emplacementId,
        affectationEnConflitId: conflit.id,
        periodeExistante: { debut: conflit.dateDebut, fin: conflit.dateFin },
        periodeDemandee: { debut: dateDebut, fin: dateFin },
      },
    );
  }
}

function validerInstructions(
  tx: DbOrTx,
  instructions: readonly InstructionOccupationInput[],
): void {
  for (const instr of instructions) {
    verifierVarieteExiste(tx, instr.varieteId);
    if (instr.emplacementImposeId != null) {
      verifierEmplacementExisteEtType(
        tx,
        instr.emplacementImposeId,
        TYPES_OCCUPATION_AUTORISES,
        "une instruction d'occupation",
      );
    }
  }
}

function chargerVarietesInfoMap(tx: DbOrTx) {
  const rows = tx
    .select({
      id: variete.id,
      nom: variete.nom,
      cultureId: culture.id,
      cultureNom: culture.nom,
      uniteRecolte: culture.uniteRecolte,
    })
    .from(variete)
    .innerJoin(culture, eq(variete.cultureId, culture.id))
    .all();

  return new Map(rows.map((r) => [r.id, r]));
}

// ============================================================================
// F-PA-01 — Créer / modifier / supprimer un plan de semis
// ============================================================================

export function creerPlanSemis(
  dbOrTx: DbOrTx,
  input: CreerPlanSemisInput,
): PlanSemisEnrichi {
  const parsed = creerPlanSemisSchema.parse(input);

  return dbOrTx.transaction((tx) => {
    verifierVarieteExiste(tx, parsed.varieteId);

    let plateauCibleId: number | null = null;
    let emplacementCibleId: number | null = null;

    if (parsed.mode === "plateau") {
      plateauCibleId = parsed.plateauCibleId!;
      verifierPlateauExiste(tx, plateauCibleId);
    } else {
      emplacementCibleId = parsed.emplacementCibleId!;
      verifierEmplacementExisteEtType(
        tx,
        emplacementCibleId,
        TYPES_SEMIS_DIRECT_AUTORISES,
        "un plan de semis direct",
      );
    }

    const created = tx
      .insert(planSemis)
      .values({
        varieteId: parsed.varieteId,
        datePrevue: parsed.datePrevue,
        mode: parsed.mode,
        plateauCibleId,
        emplacementCibleId,
        quantite: parsed.quantite,
        dateCibleGermination: parsed.dateCibleGermination ?? null,
        dateCibleRecolte: parsed.dateCibleRecolte ?? null,
        statut: "planifié",
      })
      .returning()
      .get();

    return obtenirPlanSemis(tx, created.id);
  });
}

export function modifierPlanSemis(
  dbOrTx: DbOrTx,
  id: number,
  input: ModifierPlanSemisInput,
): PlanSemisEnrichi {
  const parsed = modifierPlanSemisSchema.parse(input);

  return dbOrTx.transaction((tx) => {
    const existing = tx
      .select()
      .from(planSemis)
      .where(eq(planSemis.id, id))
      .get();

    if (!existing) {
      throw new NotFoundError(`Plan de semis introuvable (id=${id}).`);
    }

    const nextVarieteId = parsed.varieteId ?? existing.varieteId;
    const nextDatePrevue = parsed.datePrevue ?? existing.datePrevue;
    const nextMode = parsed.mode ?? existing.mode;
    const nextQuantite = parsed.quantite ?? existing.quantite;
    const nextDateCibleGermination =
      parsed.dateCibleGermination !== undefined
        ? parsed.dateCibleGermination
        : existing.dateCibleGermination;
    const nextDateCibleRecolte =
      parsed.dateCibleRecolte !== undefined
        ? parsed.dateCibleRecolte
        : existing.dateCibleRecolte;

    let nextPlateauCibleId: number | null;
    let nextEmplacementCibleId: number | null;

    if (parsed.mode !== undefined && parsed.mode !== existing.mode) {
      // Bascule de mode : effacer automatiquement l'ancienne cible sauf si explicitement passée non-nulle
      if (nextMode === "plateau") {
        if (parsed.emplacementCibleId != null) {
          throw new ValidationError(
            "emplacementCibleId doit être null lorsque le mode de semis est « plateau ».",
          );
        }
        nextEmplacementCibleId = null;
        nextPlateauCibleId = parsed.plateauCibleId ?? null;
      } else {
        if (parsed.plateauCibleId != null) {
          throw new ValidationError(
            "plateauCibleId doit être null lorsque le mode de semis est « direct ».",
          );
        }
        nextPlateauCibleId = null;
        nextEmplacementCibleId = parsed.emplacementCibleId ?? null;
      }
    } else {
      nextPlateauCibleId =
        parsed.plateauCibleId !== undefined
          ? parsed.plateauCibleId
          : existing.plateauCibleId;
      nextEmplacementCibleId =
        parsed.emplacementCibleId !== undefined
          ? parsed.emplacementCibleId
          : existing.emplacementCibleId;
    }

    if (nextMode === "plateau") {
      if (nextPlateauCibleId == null) {
        throw new ValidationError(
          "plateauCibleId est obligatoire lorsque le mode de semis est « plateau ».",
        );
      }
      if (nextEmplacementCibleId != null) {
        throw new ValidationError(
          "emplacementCibleId doit être null lorsque le mode de semis est « plateau ».",
        );
      }
    } else {
      if (nextEmplacementCibleId == null) {
        throw new ValidationError(
          "emplacementCibleId est obligatoire lorsque le mode de semis est « direct ».",
        );
      }
      if (nextPlateauCibleId != null) {
        throw new ValidationError(
          "plateauCibleId doit être null lorsque le mode de semis est « direct ».",
        );
      }
    }

    if (
      nextDateCibleGermination &&
      nextDateCibleGermination < nextDatePrevue
    ) {
      throw new ValidationError(
        "La date cible de germination ne peut pas être antérieure à la date prévue du semis.",
      );
    }
    if (nextDateCibleRecolte && nextDateCibleRecolte < nextDatePrevue) {
      throw new ValidationError(
        "La date cible de récolte ne peut pas être antérieure à la date prévue du semis.",
      );
    }
    if (
      nextDateCibleGermination &&
      nextDateCibleRecolte &&
      nextDateCibleRecolte < nextDateCibleGermination
    ) {
      throw new ValidationError(
        "La date cible de récolte ne peut pas être antérieure à la date cible de germination.",
      );
    }

    verifierVarieteExiste(tx, nextVarieteId);
    if (nextMode === "plateau") {
      verifierPlateauExiste(tx, nextPlateauCibleId!);
    } else {
      verifierEmplacementExisteEtType(
        tx,
        nextEmplacementCibleId!,
        TYPES_SEMIS_DIRECT_AUTORISES,
        "un plan de semis direct",
      );
    }

    tx.update(planSemis)
      .set({
        varieteId: nextVarieteId,
        datePrevue: nextDatePrevue,
        mode: nextMode,
        plateauCibleId: nextPlateauCibleId,
        emplacementCibleId: nextEmplacementCibleId,
        quantite: nextQuantite,
        dateCibleGermination: nextDateCibleGermination,
        dateCibleRecolte: nextDateCibleRecolte,
      })
      .where(eq(planSemis.id, id))
      .run();

    return obtenirPlanSemis(tx, id);
  });
}

export function supprimerPlanSemis(
  dbOrTx: DbOrTx,
  id: number,
): PlanSemisEnrichi {
  return dbOrTx.transaction((tx) => {
    const existing = obtenirPlanSemis(tx, id);
    tx.delete(planSemis).where(eq(planSemis.id, id)).run();
    return existing;
  });
}

// ============================================================================
// F-PA-07 — Mettre à jour le statut d'un plan de semis
// ============================================================================

export function changerStatutPlanSemis(
  dbOrTx: DbOrTx,
  id: number,
  input: ChangerStatutPlanSemisInput,
): PlanSemisEnrichi {
  const parsed = changerStatutPlanSemisSchema.parse(input);

  return dbOrTx.transaction((tx) => {
    const existing = tx
      .select()
      .from(planSemis)
      .where(eq(planSemis.id, id))
      .get();

    if (!existing) {
      throw new NotFoundError(`Plan de semis introuvable (id=${id}).`);
    }

    const transitionValide =
      existing.statut === "planifié" &&
      (parsed.statut === "réalisé" || parsed.statut === "annulé");

    if (!transitionValide) {
      throw new InvalidTransitionError(
        `Transition interdite pour le plan de semis #${id} : « ${existing.statut} » → « ${parsed.statut} ». Seule la transition planifié → réalisé | annulé est autorisée.`,
        { planSemisId: id, de: existing.statut, vers: parsed.statut },
      );
    }

    tx.update(planSemis)
      .set({ statut: parsed.statut })
      .where(eq(planSemis.id, id))
      .run();

    return obtenirPlanSemis(tx, id);
  });
}

// ============================================================================
// F-PA-02 — Saisir / modifier les instructions d'occupation
// ============================================================================

export function creerPlanOccupation(
  dbOrTx: DbOrTx,
  input: CreerPlanOccupationInput = {},
): PlanOccupationDetail {
  const parsed = creerPlanOccupationSchema.parse(input);

  return dbOrTx.transaction((tx) => {
    validerInstructions(tx, parsed.instructions);

    const createdPlan = tx
      .insert(planOccupation)
      .values({
        dateCreation: parsed.dateCreation ?? todayIso(),
        instructionsTexte: parsed.instructionsTexte ?? null,
        statutValidation: "en attente",
        dateValidation: null,
      })
      .returning()
      .get();

    for (const instr of parsed.instructions) {
      tx.insert(instructionOccupation)
        .values({
          planOccupationId: createdPlan.id,
          varieteId: instr.varieteId,
          emplacementImposeId: instr.emplacementImposeId ?? null,
          quantiteCible: instr.quantiteCible,
          dateDebut: instr.dateDebut,
          dateFin: instr.dateFin,
        })
        .run();
    }

    return obtenirPlanOccupation(tx, createdPlan.id);
  });
}

export function modifierInstructionsOccupation(
  dbOrTx: DbOrTx,
  planId: number,
  input: ModifierInstructionsOccupationInput,
): PlanOccupationDetail {
  const parsed = modifierInstructionsOccupationSchema.parse(input);

  return dbOrTx.transaction((tx) => {
    const existing = tx
      .select()
      .from(planOccupation)
      .where(eq(planOccupation.id, planId))
      .get();

    if (!existing) {
      throw new NotFoundError(`Plan d'occupation introuvable (id=${planId}).`);
    }

    if (existing.statutValidation !== "en attente") {
      throw new ConflictError(
        `Impossible de modifier les instructions du plan d'occupation #${planId} : statut actuel « ${existing.statutValidation} » (doit être « en attente »).`,
        { planOccupationId: planId, statutValidation: existing.statutValidation },
      );
    }

    if (parsed.instructionsTexte !== undefined) {
      tx.update(planOccupation)
        .set({ instructionsTexte: parsed.instructionsTexte })
        .where(eq(planOccupation.id, planId))
        .run();
    }

    if (parsed.instructions !== undefined) {
      validerInstructions(tx, parsed.instructions);

      tx.delete(instructionOccupation)
        .where(eq(instructionOccupation.planOccupationId, planId))
        .run();

      for (const instr of parsed.instructions) {
        tx.insert(instructionOccupation)
          .values({
            planOccupationId: planId,
            varieteId: instr.varieteId,
            emplacementImposeId: instr.emplacementImposeId ?? null,
            quantiteCible: instr.quantiteCible,
            dateDebut: instr.dateDebut,
            dateFin: instr.dateFin,
          })
          .run();
      }
    }

    return obtenirPlanOccupation(tx, planId);
  });
}

// ============================================================================
// F-PA-08 — Ajuster manuellement les affectations (uniquement si "en attente")
// ============================================================================

export interface AjusterAffectationResult {
  affectation: AffectationOccupationEnrichie;
  plan: PlanOccupationDetail;
}

export function ajusterAffectationsPlan(
  dbOrTx: DbOrTx,
  planId: number,
  input: AjusterAffectationsPlanInput,
): AjusterAffectationResult {
  const parsed = ajusterAffectationsPlanSchema.parse(input);

  return dbOrTx.transaction((tx) => {
    const plan = tx
      .select()
      .from(planOccupation)
      .where(eq(planOccupation.id, planId))
      .get();

    if (!plan) {
      throw new NotFoundError(`Plan d'occupation introuvable (id=${planId}).`);
    }

    if (plan.statutValidation !== "en attente") {
      throw new ConflictError(
        `Ajustement interdit sur le plan d'occupation #${planId} : le plan est « ${plan.statutValidation} » (l'ajustement n'est autorisé qu'en statut « en attente »).`,
        { planOccupationId: planId, statutValidation: plan.statutValidation },
      );
    }

    if (parsed.action === "creer") {
      verifierVarieteExiste(tx, parsed.varieteId);
      const emp = verifierEmplacementExisteEtType(
        tx,
        parsed.emplacementId,
        TYPES_OCCUPATION_AUTORISES,
        "une affectation d'occupation",
      );

      if (emp.type === "godet") {
        verifierCapaciteGodetPlan(
          tx,
          planId,
          emp.id,
          parsed.dateDebut,
          parsed.dateFin,
        );
      }

      const created = tx
        .insert(affectationOccupation)
        .values({
          planOccupationId: planId,
          varieteId: parsed.varieteId,
          emplacementId: parsed.emplacementId,
          dateDebut: parsed.dateDebut,
          dateFin: parsed.dateFin,
          justification: parsed.justification ?? null,
        })
        .returning()
        .get();

      const updatedPlan = obtenirPlanOccupation(tx, planId);
      const enrichedAff = updatedPlan.affectations.find(
        (a) => a.id === created.id,
      )!;
      return { affectation: enrichedAff, plan: updatedPlan };
    }

    if (parsed.action === "modifier") {
      const existingAff = tx
        .select()
        .from(affectationOccupation)
        .where(
          and(
            eq(affectationOccupation.id, parsed.affectationId),
            eq(affectationOccupation.planOccupationId, planId),
          ),
        )
        .get();

      if (!existingAff) {
        throw new NotFoundError(
          `Affectation #${parsed.affectationId} introuvable dans le plan d'occupation #${planId}.`,
        );
      }

      const nextVarieteId = parsed.varieteId ?? existingAff.varieteId;
      const nextEmplacementId =
        parsed.emplacementId ?? existingAff.emplacementId;
      const nextDateDebut = parsed.dateDebut ?? existingAff.dateDebut;
      const nextDateFin = parsed.dateFin ?? existingAff.dateFin;
      const nextJustification =
        parsed.justification !== undefined
          ? parsed.justification
          : existingAff.justification;

      if (nextDateDebut > nextDateFin) {
        throw new ValidationError(
          "dateDebut doit être antérieure ou égale à dateFin.",
          { dateDebut: nextDateDebut, dateFin: nextDateFin },
        );
      }

      verifierVarieteExiste(tx, nextVarieteId);
      const emp = verifierEmplacementExisteEtType(
        tx,
        nextEmplacementId,
        TYPES_OCCUPATION_AUTORISES,
        "une affectation d'occupation",
      );

      if (emp.type === "godet") {
        verifierCapaciteGodetPlan(
          tx,
          planId,
          emp.id,
          nextDateDebut,
          nextDateFin,
          existingAff.id,
        );
      }

      tx.update(affectationOccupation)
        .set({
          varieteId: nextVarieteId,
          emplacementId: nextEmplacementId,
          dateDebut: nextDateDebut,
          dateFin: nextDateFin,
          justification: nextJustification,
        })
        .where(eq(affectationOccupation.id, existingAff.id))
        .run();

      const updatedPlan = obtenirPlanOccupation(tx, planId);
      const enrichedAff = updatedPlan.affectations.find(
        (a) => a.id === existingAff.id,
      )!;
      return { affectation: enrichedAff, plan: updatedPlan };
    }

    // action === "supprimer"
    const existingAff = tx
      .select()
      .from(affectationOccupation)
      .where(
        and(
          eq(affectationOccupation.id, parsed.affectationId),
          eq(affectationOccupation.planOccupationId, planId),
        ),
      )
      .get();

    if (!existingAff) {
      throw new NotFoundError(
        `Affectation #${parsed.affectationId} introuvable dans le plan d'occupation #${planId}.`,
      );
    }

    const varietesMap = chargerVarietesInfoMap(tx);
    const empMap = construireEmplacementsMap(tx, [existingAff.emplacementId]);
    const deletedEnriched = enrichirAffectation(
      existingAff,
      varietesMap,
      empMap,
    );

    tx.delete(affectationOccupation)
      .where(eq(affectationOccupation.id, existingAff.id))
      .run();

    const updatedPlan = obtenirPlanOccupation(tx, planId);
    return { affectation: deletedEnriched, plan: updatedPlan };
  });
}

// ============================================================================
// F-PA-04 — Valider ou rejeter un plan d'occupation
// ============================================================================

export function validerOuRejeterPlanOccupation(
  dbOrTx: DbOrTx,
  planId: number,
  input: ValiderOuRejeterPlanOccupationInput,
): PlanOccupationDetail {
  const parsed = validerOuRejeterPlanOccupationSchema.parse(input);

  return dbOrTx.transaction((tx) => {
    const existing = tx
      .select()
      .from(planOccupation)
      .where(eq(planOccupation.id, planId))
      .get();

    if (!existing) {
      throw new NotFoundError(`Plan d'occupation introuvable (id=${planId}).`);
    }

    if (existing.statutValidation !== "en attente") {
      throw new InvalidTransitionError(
        `Transition interdite pour le plan d'occupation #${planId} : « ${existing.statutValidation} » → « ${parsed.statutValidation} ». Seul un plan « en attente » peut être validé ou rejeté.`,
        {
          planOccupationId: planId,
          de: existing.statutValidation,
          vers: parsed.statutValidation,
        },
      );
    }

    tx.update(planOccupation)
      .set({
        statutValidation: parsed.statutValidation,
        dateValidation: parsed.dateValidation,
      })
      .where(eq(planOccupation.id, planId))
      .run();

    return obtenirPlanOccupation(tx, planId);
  });
}

// ============================================================================
// F-PA-10 — Prolonger l'occupation pour la production de graines
// ============================================================================

export interface ProlongerOccupationResult {
  planOccupationId: number;
  ancienneDateFin: string;
  nouvelleDateFin: string;
  affectation: AffectationOccupationEnrichie;
  conflitsSuccesseurs: AffectationOccupationEnrichie[];
}

export function prolongerOccupationProductionGraines(
  dbOrTx: DbOrTx,
  input: ProlongerOccupationInput,
): ProlongerOccupationResult {
  const parsed = prolongerOccupationSchema.parse(input);

  return dbOrTx.transaction((tx) => {
    verifierEmplacementExisteEtType(
      tx,
      parsed.emplacementId,
      TYPES_OCCUPATION_AUTORISES,
      "une prolongation d'occupation",
    );

    let cibleAff: typeof affectationOccupation.$inferSelect | undefined;
    let planCible: typeof planOccupation.$inferSelect | undefined;

    if (parsed.affectationId !== undefined) {
      cibleAff = tx
        .select()
        .from(affectationOccupation)
        .where(eq(affectationOccupation.id, parsed.affectationId))
        .get();

      if (!cibleAff) {
        throw new NotFoundError(
          `Affectation d'occupation introuvable (id=${parsed.affectationId}).`,
        );
      }

      if (cibleAff.emplacementId !== parsed.emplacementId) {
        throw new ValidationError(
          `L'affectation #${cibleAff.id} ne correspond pas à l'emplacement #${parsed.emplacementId}.`,
        );
      }

      if (
        parsed.planOccupationId !== undefined &&
        cibleAff.planOccupationId !== parsed.planOccupationId
      ) {
        throw new ValidationError(
          `L'affectation #${cibleAff.id} n'appartient pas au plan d'occupation #${parsed.planOccupationId}.`,
        );
      }

      planCible = tx
        .select()
        .from(planOccupation)
        .where(eq(planOccupation.id, cibleAff.planOccupationId))
        .get();

      if (!planCible || planCible.statutValidation !== "validé") {
        throw new ConflictError(
          `Impossible de prolonger une affectation sur un plan d'occupation non validé (statut actuel : « ${planCible?.statutValidation ?? "inconnu"} »).`,
        );
      }
    } else {
      if (parsed.planOccupationId !== undefined) {
        planCible = tx
          .select()
          .from(planOccupation)
          .where(eq(planOccupation.id, parsed.planOccupationId))
          .get();

        if (!planCible) {
          throw new NotFoundError(
            `Plan d'occupation introuvable (id=${parsed.planOccupationId}).`,
          );
        }

        if (planCible.statutValidation !== "validé") {
          throw new ConflictError(
            `Le plan d'occupation #${planCible.id} n'est pas validé (statut actuel : « ${planCible.statutValidation} »).`,
          );
        }
      } else {
        planCible = tx
          .select()
          .from(planOccupation)
          .where(eq(planOccupation.statutValidation, "validé"))
          .orderBy(desc(planOccupation.dateValidation), desc(planOccupation.id))
          .limit(1)
          .get();

        if (!planCible) {
          throw new NotFoundError(
            "Aucun plan d'occupation validé trouvé pour prolonger l'occupation.",
          );
        }
      }

      const affConditions = [
        eq(affectationOccupation.planOccupationId, planCible.id),
        eq(affectationOccupation.emplacementId, parsed.emplacementId),
      ];
      if (parsed.varieteId !== undefined) {
        affConditions.push(
          eq(affectationOccupation.varieteId, parsed.varieteId),
        );
      }

      cibleAff = tx
        .select()
        .from(affectationOccupation)
        .where(and(...affConditions))
        .orderBy(
          desc(affectationOccupation.dateFin),
          desc(affectationOccupation.id),
        )
        .limit(1)
        .get();

      if (!cibleAff) {
        throw new NotFoundError(
          `Aucune affectation trouvée pour l'emplacement #${parsed.emplacementId} dans le plan d'occupation validé #${planCible.id}.`,
        );
      }
    }

    if (parsed.nouvelleDateFin <= cibleAff.dateFin) {
      throw new ValidationError(
        `La nouvelle date de fin (${parsed.nouvelleDateFin}) doit être strictement postérieure à la date de fin actuelle (${cibleAff.dateFin}).`,
        {
          affectationId: cibleAff.id,
          dateFinActuelle: cibleAff.dateFin,
          nouvelleDateFin: parsed.nouvelleDateFin,
        },
      );
    }

    const ancienneDateFin = cibleAff.dateFin;

    tx.update(affectationOccupation)
      .set({ dateFin: parsed.nouvelleDateFin })
      .where(eq(affectationOccupation.id, cibleAff.id))
      .run();

    const planDetail = obtenirPlanOccupation(tx, planCible.id);
    const affEnrichie = planDetail.affectations.find(
      (a) => a.id === cibleAff!.id,
    )!;

    const conflitsSuccesseurs = planDetail.affectations.filter(
      (a) =>
        a.id !== affEnrichie.id &&
        a.emplacementId === affEnrichie.emplacementId &&
        periodesSeChevauchentStrictement(
          a.dateDebut,
          a.dateFin,
          affEnrichie.dateDebut,
          affEnrichie.dateFin,
        ),
    );

    return {
      planOccupationId: planCible.id,
      ancienneDateFin,
      nouvelleDateFin: parsed.nouvelleDateFin,
      affectation: affEnrichie,
      conflitsSuccesseurs,
    };
  });
}
