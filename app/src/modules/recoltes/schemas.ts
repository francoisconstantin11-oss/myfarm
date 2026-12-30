import { z } from "zod";
import { TYPES_RECOLTE } from "@/db/schema/00-enums";
import { isoDateSchema } from "@/modules/tracabilite";

const positiveIntSchema = z.number().int().positive();

// ============================================================================
// F-RE-01 — Enregistrer une récolte (XOR strict plantId vs groupeId)
// ============================================================================

export const enregistrerRecolteSchema = z
  .object({
    plantId: positiveIntSchema.nullable().optional(),
    groupeId: positiveIntSchema.nullable().optional(),
    date: isoDateSchema.optional(),
    quantite: z
      .number()
      .positive("La quantité récoltée doit être strictement positive."),
    type: z.enum(TYPES_RECOLTE),
    arracherApres: z.boolean().optional(),
  })
  .refine(
    (data) => {
      const hasPlant = data.plantId != null;
      const hasGroupe = data.groupeId != null;
      return hasPlant !== hasGroupe;
    },
    {
      message:
        "Une récolte doit cibler exactement un plant (plantId) OU un groupe de plants (groupeId), jamais les deux ni aucun.",
      path: ["plantId"],
    },
  );

export type EnregistrerRecolteInput = z.input<typeof enregistrerRecolteSchema>;

// ============================================================================
// F-RE-02 — Enregistrer un gaspillage
// ============================================================================

export const enregistrerGaspillageSchema = z.object({
  date: isoDateSchema.optional(),
  varieteId: positiveIntSchema,
  quantite: z
    .number()
    .positive("La quantité gaspillée doit être strictement positive."),
  motifId: positiveIntSchema,
  plantId: positiveIntSchema.nullable().optional(),
});

export type EnregistrerGaspillageInput = z.input<
  typeof enregistrerGaspillageSchema
>;

// ============================================================================
// F-RE-03 — CRUD Motif de gaspillage
// ============================================================================

export const creerMotifGaspillageSchema = z.object({
  nom: z
    .string()
    .trim()
    .min(1, "Le nom du motif de gaspillage est obligatoire.")
    .max(200),
});

export type CreerMotifGaspillageInput = z.input<
  typeof creerMotifGaspillageSchema
>;

export const modifierMotifGaspillageSchema = z.object({
  nom: z
    .string()
    .trim()
    .min(1, "Le nom du motif de gaspillage ne peut pas être vide.")
    .max(200),
});

export type ModifierMotifGaspillageInput = z.input<
  typeof modifierMotifGaspillageSchema
>;

// ============================================================================
// F-RE-04 — Filtres de consultation
// ============================================================================

export const filtresRecoltesSchema = z
  .object({
    varieteId: z.coerce.number().int().positive().optional(),
    cultureId: z.coerce.number().int().positive().optional(),
    plantId: z.coerce.number().int().positive().optional(),
    groupeId: z.coerce.number().int().positive().optional(),
    type: z.enum(TYPES_RECOLTE).optional(),
    dateDebut: isoDateSchema.optional(),
    dateFin: isoDateSchema.optional(),
    campagneId: z.coerce.number().int().positive().optional(),
  })
  .refine(
    (data) =>
      !data.dateDebut || !data.dateFin || data.dateDebut <= data.dateFin,
    {
      message: "dateDebut doit être antérieure ou égale à dateFin.",
      path: ["dateFin"],
    },
  );

export type FiltresRecoltesInput = z.input<typeof filtresRecoltesSchema>;

export const filtresGaspillagesSchema = z
  .object({
    varieteId: z.coerce.number().int().positive().optional(),
    cultureId: z.coerce.number().int().positive().optional(),
    motifId: z.coerce.number().int().positive().optional(),
    plantId: z.coerce.number().int().positive().optional(),
    dateDebut: isoDateSchema.optional(),
    dateFin: isoDateSchema.optional(),
    campagneId: z.coerce.number().int().positive().optional(),
  })
  .refine(
    (data) =>
      !data.dateDebut || !data.dateFin || data.dateDebut <= data.dateFin,
    {
      message: "dateDebut doit être antérieure ou égale à dateFin.",
      path: ["dateFin"],
    },
  );

export type FiltresGaspillagesInput = z.input<typeof filtresGaspillagesSchema>;
