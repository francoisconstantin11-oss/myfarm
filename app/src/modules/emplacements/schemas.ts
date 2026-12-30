import { z } from "zod";
import {
  EXPOSITIONS,
  LIEUX,
  STATUTS_PLACEMENT,
  TYPES_ELEMENT_AGENCEMENT,
  TYPES_EMPLACEMENT,
} from "@/db/schema/00-enums";

export const dateIsoSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Format de date attendu : AAAA-MM-JJ");

export const positiveIntIdSchema = z.coerce
  .number()
  .int("L'identifiant doit être un entier.")
  .positive("L'identifiant doit être strictement positif.");

// ============================================================================
// F-EM-01 — Structure physique (Bac, Tour, Plateau de semis)
// ============================================================================

export const creerBacSchema = z.object({
  numero: z
    .string()
    .trim()
    .min(1, "Le numéro du bac est obligatoire.")
    .max(30, "Le numéro du bac est trop long."),
});

export const modifierBacSchema = creerBacSchema;

export const creerTourSchema = z.object({
  numero: z
    .string()
    .trim()
    .min(1, "Le numéro de la tour est obligatoire.")
    .max(30, "Le numéro de la tour est trop long."),
  nomSeau: z
    .string()
    .trim()
    .min(1, "Le nom du seau ne peut pas être vide.")
    .max(30, "Le nom du seau est trop long.")
    .optional(),
});

export const modifierTourSchema = z.object({
  numero: z
    .string()
    .trim()
    .min(1, "Le numéro de la tour est obligatoire.")
    .max(30, "Le numéro de la tour est trop long."),
});

export const creerPlateauSchema = z.object({
  numero: z
    .string()
    .trim()
    .min(1, "Le numéro du plateau est obligatoire.")
    .max(30, "Le numéro du plateau est trop long."),
});

export const modifierPlateauSchema = creerPlateauSchema;

export const remplacerPlateauSchema = z.object({
  plateauId: positiveIntIdSchema,
});

export const creerStructureSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("bac"),
    numero: creerBacSchema.shape.numero,
  }),
  z.object({
    type: z.literal("tour"),
    numero: creerTourSchema.shape.numero,
    nomSeau: creerTourSchema.shape.nomSeau,
  }),
  z.object({
    type: z.literal("plateau"),
    numero: creerPlateauSchema.shape.numero,
  }),
]);

export const modifierStructureSchema = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("bac"),
    id: positiveIntIdSchema,
    numero: modifierBacSchema.shape.numero,
  }),
  z.object({
    type: z.literal("tour"),
    id: positiveIntIdSchema,
    numero: modifierTourSchema.shape.numero,
  }),
  z.object({
    type: z.literal("plateau"),
    id: positiveIntIdSchema,
    numero: modifierPlateauSchema.shape.numero,
  }),
]);

export const supprimerStructureSchema = z.object({
  type: z.enum(["bac", "tour", "plateau"]),
  id: positiveIntIdSchema,
});

// ============================================================================
// F-EM-02 — Emplacements & Zones dynamiques de bac
// ============================================================================

export const creerEmplacementSchema = z
  .object({
    type: z.enum(TYPES_EMPLACEMENT),
    tourId: positiveIntIdSchema.nullable().optional(),
    bacId: positiveIntIdSchema.nullable().optional(),
    plateauId: positiveIntIdSchema.nullable().optional(),
    position: z.number().int().positive().nullable().optional(),
    nom: z.string().trim().min(1).max(80).nullable().optional(),
    ordre: z.number().int().positive().nullable().optional(),
  })
  .superRefine((data, ctx) => {
    if (data.type === "godet") {
      if (!data.tourId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["tourId"],
          message: "Un godet doit être rattaché à une tour.",
        });
      }
      if (data.position == null || data.position < 1 || data.position > 9) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["position"],
          message: "La position d'un godet doit être comprise entre 1 et 9.",
        });
      }
      if (data.bacId || data.plateauId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["type"],
          message: "Un godet ne peut pas être rattaché à un bac ou un plateau.",
        });
      }
    } else if (data.type === "seau") {
      if (!data.tourId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["tourId"],
          message: "Un seau doit être rattaché à une tour.",
        });
      }
      if (data.bacId || data.plateauId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["type"],
          message: "Un seau ne peut pas être rattaché à un bac ou un plateau.",
        });
      }
    } else if (data.type === "alvéole") {
      if (!data.plateauId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["plateauId"],
          message: "Une alvéole doit être rattachée à un plateau de semis.",
        });
      }
      if (data.position == null || data.position < 1 || data.position > 24) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["position"],
          message: "La position d'une alvéole doit être comprise entre 1 et 24.",
        });
      }
      if (data.tourId || data.bacId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["type"],
          message: "Une alvéole ne peut pas être rattachée à une tour ou un bac.",
        });
      }
    } else if (data.type === "zone de bac") {
      if (!data.bacId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["bacId"],
          message: "Une zone de bac doit être rattachée à un bac.",
        });
      }
      if (!data.nom || data.nom.trim().length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["nom"],
          message: "Le nom d'une zone de bac est obligatoire.",
        });
      }
      if (data.tourId || data.plateauId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["type"],
          message:
            "Une zone de bac ne peut pas être rattachée à une tour ou un plateau.",
        });
      }
    }
  });

export const modifierEmplacementSchema = z.object({
  nom: z.string().trim().min(1).max(80).nullable().optional(),
  ordre: z.number().int().positive().nullable().optional(),
  position: z.number().int().positive().nullable().optional(),
});

export const creerZoneBacSchema = z.object({
  bacId: positiveIntIdSchema,
  nom: z
    .string()
    .trim()
    .min(1, "Le nom de la zone est obligatoire.")
    .max(80, "Le nom de la zone est trop long."),
  ordre: z.number().int().positive().optional(),
});

export const modifierZoneBacSchema = z
  .object({
    zoneId: positiveIntIdSchema,
    nom: z
      .string()
      .trim()
      .min(1, "Le nom de la zone ne peut pas être vide.")
      .max(80, "Le nom de la zone est trop long.")
      .optional(),
    ordre: z.number().int().positive().optional(),
  })
  .refine((data) => data.nom !== undefined || data.ordre !== undefined, {
    message: "Au moins un champ (nom ou ordre) doit être fourni.",
  });

export const reordonnerZonesBacSchema = z.object({
  bacId: positiveIntIdSchema,
  zoneIds: z
    .array(positiveIntIdSchema)
    .min(1, "La liste des zones à réordonner ne peut pas être vide.")
    .refine(
      (ids) => new Set(ids).size === ids.length,
      "La liste des zones contient des doublons.",
    ),
});

export const supprimerZoneBacSchema = z.object({
  zoneId: positiveIntIdSchema,
});

export const filtrerEmplacementsSchema = z.object({
  type: z.enum(TYPES_EMPLACEMENT).optional(),
  tourId: positiveIntIdSchema.optional(),
  bacId: positiveIntIdSchema.optional(),
  plateauId: positiveIntIdSchema.optional(),
});

// ============================================================================
// F-EM-03 — Placement des plateaux
// ============================================================================

export const enregistrerPlacementPlateauSchema = z.object({
  plateauId: positiveIntIdSchema,
  date: dateIsoSchema.optional(),
  lieu: z.enum(LIEUX),
  exposition: z.enum(EXPOSITIONS),
  statut: z.enum(STATUTS_PLACEMENT).default("suggéré"),
});

export const validerPlacementPlateauSchema = z.object({
  placementId: positiveIntIdSchema,
  lieu: z.enum(LIEUX).optional(),
  exposition: z.enum(EXPOSITIONS).optional(),
  date: dateIsoSchema.optional(),
});

// ============================================================================
// Agencement visuel (Plan 2D SVG)
// ============================================================================

export const agencementItemSchema = z.object({
  typeElement: z.enum(TYPES_ELEMENT_AGENCEMENT),
  codeElement: z
    .string()
    .trim()
    .min(1, "Le code d'élément est obligatoire.")
    .max(30, "Le code d'élément est trop long."),
  tourId: positiveIntIdSchema.nullable().optional(),
  bacId: positiveIntIdSchema.nullable().optional(),
  x: z.number().finite(),
  y: z.number().finite(),
  largeur: z.number().positive("La largeur doit être strictement positive."),
  hauteur: z.number().positive("La hauteur doit être strictement positive."),
  orientation: z.number().finite().default(0),
  label: z.string().trim().max(80).nullable().optional(),
});

export const mettreAJourAgencementSchema = z
  .array(agencementItemSchema)
  .min(1, "Au moins un élément d'agencement doit être fourni.")
  .refine(
    (items) =>
      new Set(items.map((item) => item.codeElement)).size === items.length,
    "Deux éléments d'agencement ne peuvent pas partager le même codeElement.",
  );

// Types inférés
export type CreerBacInput = z.infer<typeof creerBacSchema>;
export type ModifierBacInput = z.infer<typeof modifierBacSchema>;
export type CreerTourInput = z.infer<typeof creerTourSchema>;
export type ModifierTourInput = z.infer<typeof modifierTourSchema>;
export type CreerPlateauInput = z.infer<typeof creerPlateauSchema>;
export type ModifierPlateauInput = z.infer<typeof modifierPlateauSchema>;
export type CreerEmplacementInput = z.infer<typeof creerEmplacementSchema>;
export type ModifierEmplacementInput = z.infer<typeof modifierEmplacementSchema>;
export type CreerZoneBacInput = z.infer<typeof creerZoneBacSchema>;
export type ModifierZoneBacInput = z.infer<typeof modifierZoneBacSchema>;
export type ReordonnerZonesBacInput = z.infer<typeof reordonnerZonesBacSchema>;
export type FiltrerEmplacementsInput = z.infer<typeof filtrerEmplacementsSchema>;
export type EnregistrerPlacementPlateauInput = z.input<
  typeof enregistrerPlacementPlateauSchema
>;
export type ValiderPlacementPlateauInput = z.infer<
  typeof validerPlacementPlateauSchema
>;
export type AgencementItemInput = z.input<typeof agencementItemSchema>;
