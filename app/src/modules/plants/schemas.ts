import { z } from "zod";
import {
  ETATS_PLANT,
  EXPOSITIONS,
  LIEUX,
  ORIGINES_PLANT,
  STATUTS_PLACEMENT,
} from "@/db/schema/00-enums";
import { isoDateSchema } from "@/modules/tracabilite";

const positiveIntSchema = z.number().int().positive();

const booleanQueryParamSchema = z.preprocess((value) => {
  if (value === undefined || value === null || value === "") return undefined;
  if (typeof value === "boolean") return value;
  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (normalized === "true" || normalized === "1") return true;
    if (normalized === "false" || normalized === "0") return false;
  }
  return value;
}, z.boolean().optional());

// ============================================================================
// F-PL-01 — Enregistrer un semis en plateau
// ============================================================================

export const enregistrerSemisPlateauSchema = z.object({
  varieteId: positiveIntSchema,
  lotGrainesId: positiveIntSchema,
  alveoleIds: z
    .array(positiveIntSchema)
    .min(1, "Au moins une alvéole doit être sélectionnée.")
    .refine((ids) => new Set(ids).size === ids.length, {
      message: "La liste des alvéoles contient des doublons.",
    }),
  nombreGrainesParPlug: positiveIntSchema.default(1),
  dateSemis: isoDateSchema.optional(),
  dateCibleGermination: isoDateSchema.nullable().optional(),
  dateCibleRecolte: isoDateSchema.nullable().optional(),
  placementValide: z.boolean().optional(),
  placementOverride: z
    .object({
      lieu: z.enum(LIEUX).optional(),
      exposition: z.enum(EXPOSITIONS).optional(),
      statut: z.enum(STATUTS_PLACEMENT).optional(),
    })
    .optional(),
});

export type EnregistrerSemisPlateauInput = z.input<
  typeof enregistrerSemisPlateauSchema
>;

// ============================================================================
// F-PL-02 — Enregistrer un semis direct
// ============================================================================

export const enregistrerSemisDirectSchema = z.object({
  varieteId: positiveIntSchema,
  lotGrainesId: positiveIntSchema,
  emplacementId: positiveIntSchema,
  nombreGraines: positiveIntSchema,
  dateSemis: isoDateSchema.optional(),
  dateCibleGermination: isoDateSchema.nullable().optional(),
  dateCibleRecolte: isoDateSchema.nullable().optional(),
});

export type EnregistrerSemisDirectInput = z.input<
  typeof enregistrerSemisDirectSchema
>;

// ============================================================================
// F-PL-03 — Enregistrer la germination
// ============================================================================

export const enregistrerGerminationSchema = z.object({
  date: isoDateSchema.optional(),
  creerSuggestionPlacement: z.boolean().optional(),
});

export type EnregistrerGerminationInput = z.input<
  typeof enregistrerGerminationSchema
>;

// ============================================================================
// F-PL-04 — Scinder un plant (germination multiple)
// ============================================================================

export const scinderPlantSchema = z.object({
  alveoleDestinationIds: z
    .array(positiveIntSchema)
    .min(1, "Au moins une alvéole de destination doit être fournie.")
    .refine((ids) => new Set(ids).size === ids.length, {
      message: "La liste des alvéoles de destination contient des doublons.",
    }),
  date: isoDateSchema.optional(),
  consommerEasyplug: z.boolean().optional(),
});

export type ScinderPlantInput = z.input<typeof scinderPlantSchema>;

// ============================================================================
// F-PL-05 — Enregistrer un repiquage
// ============================================================================

export const enregistrerRepiquageSchema = z.object({
  emplacementDestinationId: positiveIntSchema,
  date: isoDateSchema.optional(),
});

export type EnregistrerRepiquageInput = z.input<
  typeof enregistrerRepiquageSchema
>;

// ============================================================================
// F-PL-06 — Changer manuellement l'état d'un plant ou d'un groupe
// ============================================================================

export const changerEtatSchema = z.object({
  nouvelEtat: z.enum(ETATS_PLANT),
  date: isoDateSchema.optional(),
  details: z.string().trim().min(1).max(500).nullable().optional(),
});

export type ChangerEtatInput = z.input<typeof changerEtatSchema>;

// ============================================================================
// F-PL-07 — Sélectionner un plant pour la production de graines
// ============================================================================

export const selectionnerProductionGrainesSchema = z.object({
  date: isoDateSchema.optional(),
  nouvelleDateFin: isoDateSchema.nullable().optional(),
  affectationId: positiveIntSchema.optional(),
});

export type SelectionnerProductionGrainesInput = z.input<
  typeof selectionnerProductionGrainesSchema
>;

// ============================================================================
// F-PL-08 — Enregistrer l'arrachage
// ============================================================================

export const enregistrerArrachageSchema = z.object({
  date: isoDateSchema.optional(),
  motif: z.string().trim().min(1).max(500).nullable().optional(),
});

export type EnregistrerArrachageInput = z.input<
  typeof enregistrerArrachageSchema
>;

// ============================================================================
// F-PL-09 — Enregistrer l'achat de plants (création directe en croissance)
// ============================================================================

export const enregistrerAchatPlantsSchema = z.object({
  varieteId: positiveIntSchema,
  fournisseurId: positiveIntSchema,
  referenceFournisseur: z.string().trim().min(1).max(200).nullable().optional(),
  dateAchat: isoDateSchema.optional(),
  emplacementIds: z
    .array(positiveIntSchema)
    .min(1, "Au moins un emplacement doit être choisi pour les plants achetés."),
  dateCibleRecolte: isoDateSchema.nullable().optional(),
});

export type EnregistrerAchatPlantsInput = z.input<
  typeof enregistrerAchatPlantsSchema
>;

// ============================================================================
// F-PL-10 — Filtres de consultation
// ============================================================================

export const filtrerPlantsSchema = z.object({
  etat: z.enum(ETATS_PLANT).optional(),
  actifsUniquement: booleanQueryParamSchema.optional(),
  varieteId: z.coerce.number().int().positive().optional(),
  cultureId: z.coerce.number().int().positive().optional(),
  emplacementId: z.coerce.number().int().positive().optional(),
  plateauId: z.coerce.number().int().positive().optional(),
  tourId: z.coerce.number().int().positive().optional(),
  bacId: z.coerce.number().int().positive().optional(),
  origine: z.enum(ORIGINES_PLANT).optional(),
  productionGraines: booleanQueryParamSchema.optional(),
});

export type FiltrerPlantsInput = z.input<typeof filtrerPlantsSchema>;

export const filtrerGroupesSchema = z.object({
  etat: z.enum(ETATS_PLANT).optional(),
  actifsUniquement: booleanQueryParamSchema.optional(),
  varieteId: z.coerce.number().int().positive().optional(),
  cultureId: z.coerce.number().int().positive().optional(),
  emplacementId: z.coerce.number().int().positive().optional(),
  bacId: z.coerce.number().int().positive().optional(),
  tourId: z.coerce.number().int().positive().optional(),
});

export type FiltrerGroupesInput = z.input<typeof filtrerGroupesSchema>;
