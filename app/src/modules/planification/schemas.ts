import { z } from "zod";
import {
  MODES_SEMIS,
  STATUTS_PLAN_SEMIS,
  STATUTS_VALIDATION,
  TYPES_EMPLACEMENT_ADAPTE,
} from "@/db/schema/00-enums";

export const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Format de date attendu : YYYY-MM-DD")
  .refine((value) => {
    const [year, month, day] = value.split("-").map(Number);
    if (!year || !month || !day) return false;
    const date = new Date(Date.UTC(year, month - 1, day));
    return (
      date.getUTCFullYear() === year &&
      date.getUTCMonth() === month - 1 &&
      date.getUTCDate() === day
    );
  }, "Date calendaire invalide");

const optionalNullableText = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .optional();

// ============================================================================
// F-PA-01 / F-PA-05 / F-PA-07 — Plan de semis
// ============================================================================

export const creerPlanSemisSchema = z
  .object({
    varieteId: z.number().int().positive("La variété est obligatoire."),
    datePrevue: isoDateSchema,
    mode: z.enum(MODES_SEMIS),
    plateauCibleId: z.number().int().positive().nullable().optional(),
    emplacementCibleId: z.number().int().positive().nullable().optional(),
    quantite: z
      .number()
      .int("La quantité doit être un entier.")
      .positive("La quantité doit être strictement positive."),
    dateCibleGermination: isoDateSchema.nullable().optional(),
    dateCibleRecolte: isoDateSchema.nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.mode === "plateau") {
      if (data.plateauCibleId == null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["plateauCibleId"],
          message:
            "plateauCibleId est obligatoire lorsque le mode de semis est « plateau ».",
        });
      }
      if (data.emplacementCibleId != null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["emplacementCibleId"],
          message:
            "emplacementCibleId doit être null lorsque le mode de semis est « plateau ».",
        });
      }
    } else if (data.mode === "direct") {
      if (data.emplacementCibleId == null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["emplacementCibleId"],
          message:
            "emplacementCibleId est obligatoire lorsque le mode de semis est « direct ».",
        });
      }
      if (data.plateauCibleId != null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["plateauCibleId"],
          message:
            "plateauCibleId doit être null lorsque le mode de semis est « direct ».",
        });
      }
    }

    if (
      data.dateCibleGermination &&
      data.dateCibleGermination < data.datePrevue
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["dateCibleGermination"],
        message:
          "La date cible de germination ne peut pas être antérieure à la date prévue du semis.",
      });
    }

    if (data.dateCibleRecolte && data.dateCibleRecolte < data.datePrevue) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["dateCibleRecolte"],
        message:
          "La date cible de récolte ne peut pas être antérieure à la date prévue du semis.",
      });
    }

    if (
      data.dateCibleGermination &&
      data.dateCibleRecolte &&
      data.dateCibleRecolte < data.dateCibleGermination
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["dateCibleRecolte"],
        message:
          "La date cible de récolte ne peut pas être antérieure à la date cible de germination.",
      });
    }
  });

export type CreerPlanSemisInput = z.input<typeof creerPlanSemisSchema>;

export const modifierPlanSemisSchema = z
  .object({
    varieteId: z.number().int().positive().optional(),
    datePrevue: isoDateSchema.optional(),
    mode: z.enum(MODES_SEMIS).optional(),
    plateauCibleId: z.number().int().positive().nullable().optional(),
    emplacementCibleId: z.number().int().positive().nullable().optional(),
    quantite: z
      .number()
      .int("La quantité doit être un entier.")
      .positive("La quantité doit être strictement positive.")
      .optional(),
    dateCibleGermination: isoDateSchema.nullable().optional(),
    dateCibleRecolte: isoDateSchema.nullable().optional(),
  })
  .refine(
    (data) =>
      data.varieteId !== undefined ||
      data.datePrevue !== undefined ||
      data.mode !== undefined ||
      data.plateauCibleId !== undefined ||
      data.emplacementCibleId !== undefined ||
      data.quantite !== undefined ||
      data.dateCibleGermination !== undefined ||
      data.dateCibleRecolte !== undefined,
    {
      message:
        "Au moins un champ doit être fourni pour modifier le plan de semis.",
    },
  );

export type ModifierPlanSemisInput = z.input<typeof modifierPlanSemisSchema>;

export const changerStatutPlanSemisSchema = z.object({
  statut: z.enum(STATUTS_PLAN_SEMIS),
});

export type ChangerStatutPlanSemisInput = z.input<
  typeof changerStatutPlanSemisSchema
>;

export const filtresCalendrierSemisSchema = z
  .object({
    statut: z.enum(STATUTS_PLAN_SEMIS).optional(),
    varieteId: z.coerce.number().int().positive().optional(),
    mode: z.enum(MODES_SEMIS).optional(),
    dateDebut: isoDateSchema.optional(),
    dateFin: isoDateSchema.optional(),
  })
  .refine(
    (data) =>
      !data.dateDebut || !data.dateFin || data.dateDebut <= data.dateFin,
    {
      message: "dateDebut doit être antérieure ou égale à dateFin.",
      path: ["dateFin"],
    },
  );

export type FiltresCalendrierSemisInput = z.input<
  typeof filtresCalendrierSemisSchema
>;

// ============================================================================
// F-PA-02 / F-PA-04 / F-PA-08 / F-PA-09 / F-PA-10 — Plan d'occupation
// ============================================================================

export const instructionOccupationInputSchema = z
  .object({
    varieteId: z.number().int().positive("La variété est obligatoire."),
    emplacementImposeId: z.number().int().positive().nullable().optional(),
    quantiteCible: z
      .number()
      .int("La quantité cible doit être un entier.")
      .positive("La quantité cible doit être strictement positive."),
    dateDebut: isoDateSchema,
    dateFin: isoDateSchema,
  })
  .refine((data) => data.dateDebut <= data.dateFin, {
    message: "dateDebut doit être antérieure ou égale à dateFin.",
    path: ["dateFin"],
  });

export type InstructionOccupationInput = z.input<
  typeof instructionOccupationInputSchema
>;

export const creerPlanOccupationSchema = z.object({
  dateCreation: isoDateSchema.optional(),
  instructionsTexte: optionalNullableText,
  instructions: z.array(instructionOccupationInputSchema).default([]),
});

export type CreerPlanOccupationInput = z.input<
  typeof creerPlanOccupationSchema
>;

export const modifierInstructionsOccupationSchema = z
  .object({
    instructionsTexte: optionalNullableText,
    instructions: z.array(instructionOccupationInputSchema).optional(),
  })
  .refine(
    (data) =>
      data.instructionsTexte !== undefined || data.instructions !== undefined,
    {
      message:
        "Au moins instructionsTexte ou instructions doit être fourni pour modifier le plan d'occupation.",
    },
  );

export type ModifierInstructionsOccupationInput = z.input<
  typeof modifierInstructionsOccupationSchema
>;

const creerAffectationPlanBaseSchema = z.object({
  action: z.literal("creer"),
  varieteId: z.number().int().positive("La variété est obligatoire."),
  emplacementId: z.number().int().positive("L'emplacement est obligatoire."),
  dateDebut: isoDateSchema,
  dateFin: isoDateSchema,
  justification: optionalNullableText,
});

export const creerAffectationPlanSchema = creerAffectationPlanBaseSchema.refine(
  (data) => data.dateDebut <= data.dateFin,
  {
    message: "dateDebut doit être antérieure ou égale à dateFin.",
    path: ["dateFin"],
  },
);

const modifierAffectationPlanBaseSchema = z.object({
  action: z.literal("modifier"),
  affectationId: z
    .number()
    .int()
    .positive("L'identifiant d'affectation est obligatoire."),
  varieteId: z.number().int().positive().optional(),
  emplacementId: z.number().int().positive().optional(),
  dateDebut: isoDateSchema.optional(),
  dateFin: isoDateSchema.optional(),
  justification: optionalNullableText,
});

export const modifierAffectationPlanSchema =
  modifierAffectationPlanBaseSchema.refine(
    (data) =>
      data.varieteId !== undefined ||
      data.emplacementId !== undefined ||
      data.dateDebut !== undefined ||
      data.dateFin !== undefined ||
      data.justification !== undefined,
    {
      message:
        "Au moins un champ doit être fourni pour modifier l'affectation.",
    },
  );

export const supprimerAffectationPlanSchema = z.object({
  action: z.literal("supprimer"),
  affectationId: z
    .number()
    .int()
    .positive("L'identifiant d'affectation est obligatoire."),
});

export const ajusterAffectationsPlanSchema = z
  .discriminatedUnion("action", [
    creerAffectationPlanBaseSchema,
    modifierAffectationPlanBaseSchema,
    supprimerAffectationPlanSchema,
  ])
  .superRefine((data, ctx) => {
    if (data.action === "creer" && data.dateDebut > data.dateFin) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["dateFin"],
        message: "dateDebut doit être antérieure ou égale à dateFin.",
      });
    }
    if (
      data.action === "modifier" &&
      data.varieteId === undefined &&
      data.emplacementId === undefined &&
      data.dateDebut === undefined &&
      data.dateFin === undefined &&
      data.justification === undefined
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          "Au moins un champ doit être fourni pour modifier l'affectation.",
      });
    }
  });

export type AjusterAffectationsPlanInput = z.input<
  typeof ajusterAffectationsPlanSchema
>;

export const validerOuRejeterPlanOccupationSchema = z.object({
  statutValidation: z.enum(["validé", "rejeté"]),
  dateValidation: isoDateSchema,
});

export type ValiderOuRejeterPlanOccupationInput = z.input<
  typeof validerOuRejeterPlanOccupationSchema
>;

export const prolongerOccupationSchema = z.object({
  emplacementId: z.number().int().positive("L'emplacement est obligatoire."),
  nouvelleDateFin: isoDateSchema,
  planOccupationId: z.number().int().positive().optional(),
  varieteId: z.number().int().positive().optional(),
  affectationId: z.number().int().positive().optional(),
});

export type ProlongerOccupationInput = z.input<
  typeof prolongerOccupationSchema
>;

export const filtresPlansOccupationSchema = z.object({
  statutValidation: z.enum(STATUTS_VALIDATION).optional(),
});

export type FiltresPlansOccupationInput = z.input<
  typeof filtresPlansOccupationSchema
>;

// ============================================================================
// F-PA-06 / F-PA-11 — Successions & Écarts planifié/réel
// ============================================================================

const booleanFromQuerySchema = z.preprocess((val) => {
  if (val === undefined || val === null || val === "") return undefined;
  if (typeof val === "boolean") return val;
  if (val === "true" || val === "1") return true;
  if (val === "false" || val === "0") return false;
  return val;
}, z.boolean().optional());

export const filtresSuccessionsSchema = z.object({
  emplacementId: z.coerce.number().int().positive().optional(),
  type: z.enum(TYPES_EMPLACEMENT_ADAPTE).optional(),
  tourId: z.coerce.number().int().positive().optional(),
  bacId: z.coerce.number().int().positive().optional(),
  inclureVides: booleanFromQuerySchema.default(true),
});

export type FiltresSuccessionsInput = z.input<typeof filtresSuccessionsSchema>;

export const filtresEcartsSchema = z
  .object({
    planOccupationId: z.coerce.number().int().positive().optional(),
    varieteId: z.coerce.number().int().positive().optional(),
    dateDebut: isoDateSchema.optional(),
    dateFin: isoDateSchema.optional(),
  })
  .refine(
    (data) =>
      !data.dateDebut || !data.dateFin || data.dateDebut <= data.dateFin,
    {
      message: "dateDebut doit être antérieure ou égale à dateFin.",
      path: ["dateFin"],
    },
  );

export type FiltresEcartsInput = z.input<typeof filtresEcartsSchema>;
