import { z } from "zod";
import {
  ORIGINES_ACHAT,
  STATUTS_ACHAT,
  TYPES_ACHAT,
  TYPES_SEMENCE,
  UNITES_ACHAT,
} from "@/db/schema/00-enums";
import { isoDateSchema } from "@/modules/tracabilite";

const positiveIntSchema = z.number().int().positive();

// ============================================================================
// F-AC-01 — Créer un achat à réaliser
// ============================================================================

export const creerAchatARealiserSchema = z
  .object({
    type: z.enum(TYPES_ACHAT),
    varieteId: positiveIntSchema,
    quantite: z
      .number()
      .positive("La quantité à acheter doit être strictement positive."),
    unite: z.enum(UNITES_ACHAT),
    dateCible: isoDateSchema,
    origine: z.enum(ORIGINES_ACHAT),
    planSemisId: positiveIntSchema.nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.type === "graine") {
      if (data.unite !== "graines" && data.unite !== "grammes") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["unite"],
          message:
            "Pour un achat de type « graine », l'unité doit être « graines » ou « grammes ».",
        });
      }
    } else if (data.type === "plant") {
      if (data.unite !== "plants") {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["unite"],
          message:
            "Pour un achat de type « plant », l'unité doit être « plants ».",
        });
      }
    }

    if (data.origine === "planification") {
      if (data.planSemisId == null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["planSemisId"],
          message:
            "planSemisId est obligatoire lorsque l'origine de l'achat est « planification ».",
        });
      }
    } else if (data.origine === "manuel") {
      if (data.planSemisId != null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["planSemisId"],
          message:
            "planSemisId ne doit pas être renseigné pour un achat d'origine « manuel ».",
        });
      }
    }
  });

export type CreerAchatARealiserInput = z.input<typeof creerAchatARealiserSchema>;

// ============================================================================
// F-AC-02 — Enregistrer l'achat réalisé (statut → acheté)
// ============================================================================

export const enregistrerAchatRealiseSchema = z.object({
  fournisseurId: positiveIntSchema,
  dateAchat: isoDateSchema,
  referenceFournisseur: z.string().trim().min(1).max(200).nullable().optional(),
  typeSemence: z.enum(TYPES_SEMENCE).optional(),
  emplacementIds: z
    .array(positiveIntSchema)
    .min(1, "Au moins un emplacement doit être choisi pour les plants achetés.")
    .optional(),
  dateCibleRecolte: isoDateSchema.nullable().optional(),
});

export type EnregistrerAchatRealiseInput = z.input<
  typeof enregistrerAchatRealiseSchema
>;

// ============================================================================
// F-AC-03 — Filtres de consultation des achats
// ============================================================================

export const filtrerAchatsSchema = z
  .object({
    statut: z.enum(STATUTS_ACHAT).optional(),
    type: z.enum(TYPES_ACHAT).optional(),
    origine: z.enum(ORIGINES_ACHAT).optional(),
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

export type FiltrerAchatsInput = z.input<typeof filtrerAchatsSchema>;
export type FiltrerAchats = z.infer<typeof filtrerAchatsSchema>;
