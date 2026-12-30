import { z } from "zod";
import {
  ORIGINES_LOT,
  TYPES_CONSOMMABLE,
  TYPES_EMPLACEMENT_ADAPTE,
  TYPES_SEMENCE,
  UNITES_QUANTITE_GRAINES,
  UNITES_RECOLTE,
} from "@/db/schema/00-enums";
import { isoDateSchema } from "@/modules/tracabilite/schemas";

export const plageDeMoisSchema = z.object({
  debut_mois: z.number().int().min(1).max(12),
  fin_mois: z.number().int().min(1).max(12),
});

// ============================================================================
// F-CS-01 — Culture
// ============================================================================

export const creerCultureSchema = z.object({
  nom: z.string().trim().min(1, "Le nom de la culture est obligatoire."),
  uniteRecolte: z.enum(UNITES_RECOLTE),
});

export type CreerCultureInput = z.infer<typeof creerCultureSchema>;

export const modifierCultureSchema = z
  .object({
    nom: z
      .string()
      .trim()
      .min(1, "Le nom de la culture ne peut pas être vide.")
      .optional(),
    uniteRecolte: z.enum(UNITES_RECOLTE).optional(),
  })
  .refine(
    (data) => data.nom !== undefined || data.uniteRecolte !== undefined,
    { message: "Au moins un champ doit être fourni pour modifier la culture." },
  );

export type ModifierCultureInput = z.infer<typeof modifierCultureSchema>;

// ============================================================================
// F-CS-02 — Emplacement adapté
// ============================================================================

export const creerEmplacementAdapteSchema = z.object({
  cultureId: z.number().int().positive(),
  typeEmplacement: z.enum(TYPES_EMPLACEMENT_ADAPTE, {
    errorMap: () => ({
      message:
        "Type d'emplacement adapté invalide : seuls « godet », « seau » et « zone de bac » sont autorisés (alvéole interdite).",
    }),
  }),
  preference: z
    .number()
    .int()
    .min(1, "La préférence doit être un entier supérieur ou égal à 1."),
});

export type CreerEmplacementAdapteInput = z.infer<
  typeof creerEmplacementAdapteSchema
>;

export const modifierEmplacementAdapteSchema = z
  .object({
    typeEmplacement: z
      .enum(TYPES_EMPLACEMENT_ADAPTE, {
        errorMap: () => ({
          message:
            "Type d'emplacement adapté invalide : seuls « godet », « seau » et « zone de bac » sont autorisés (alvéole interdite).",
        }),
      })
      .optional(),
    preference: z
      .number()
      .int()
      .min(1, "La préférence doit être un entier supérieur ou égal à 1.")
      .optional(),
  })
  .refine(
    (data) =>
      data.typeEmplacement !== undefined || data.preference !== undefined,
    {
      message:
        "Au moins un champ doit être fourni pour modifier l'emplacement adapté.",
    },
  );

export type ModifierEmplacementAdapteInput = z.infer<
  typeof modifierEmplacementAdapteSchema
>;

export const remplacerEmplacementsAdaptesSchema = z.object({
  emplacements: z
    .array(
      z.object({
        typeEmplacement: z.enum(TYPES_EMPLACEMENT_ADAPTE, {
          errorMap: () => ({
            message:
              "Type d'emplacement adapté invalide : seuls « godet », « seau » et « zone de bac » sont autorisés (alvéole interdite).",
          }),
        }),
        preference: z
          .number()
          .int()
          .min(1, "La préférence doit être un entier supérieur ou égal à 1."),
      }),
    )
    .superRefine((items, ctx) => {
      const types = new Set<string>();
      const prefs = new Set<number>();
      for (const [idx, item] of items.entries()) {
        if (types.has(item.typeEmplacement)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [idx, "typeEmplacement"],
            message: `Type d'emplacement en doublon : ${item.typeEmplacement}.`,
          });
        }
        types.add(item.typeEmplacement);

        if (prefs.has(item.preference)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [idx, "preference"],
            message: `Ordre de préférence en doublon : ${item.preference}.`,
          });
        }
        prefs.add(item.preference);
      }
    }),
});

export type RemplacerEmplacementsAdaptesInput = z.infer<
  typeof remplacerEmplacementsAdaptesSchema
>;

// ============================================================================
// F-CS-03 — Variété
// ============================================================================

const varieteChampsBase = {
  nom: z.string().trim().min(1, "Le nom de la variété est obligatoire."),
  cultureId: z.number().int().positive(),
  periodeSemis: z.array(plageDeMoisSchema).nullable().optional(),
  periodeRecolte: z.array(plageDeMoisSchema).nullable().optional(),
  temperatureGerminationMin: z.number().min(-20).max(60).nullable().optional(),
  temperatureGerminationMax: z.number().min(-20).max(60).nullable().optional(),
  eclairageGermination: z.boolean().nullable().optional(),
  dureeGerminationMin: z.number().int().min(0).nullable().optional(),
  dureeGerminationMax: z.number().int().min(0).nullable().optional(),
};

export const creerVarieteSchema = z
  .object(varieteChampsBase)
  .superRefine((data, ctx) => {
    if (
      data.temperatureGerminationMin != null &&
      data.temperatureGerminationMax != null &&
      data.temperatureGerminationMin > data.temperatureGerminationMax
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["temperatureGerminationMax"],
        message:
          "temperatureGerminationMin doit être inférieure ou égale à temperatureGerminationMax.",
      });
    }
    if (
      data.dureeGerminationMin != null &&
      data.dureeGerminationMax != null &&
      data.dureeGerminationMin > data.dureeGerminationMax
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["dureeGerminationMax"],
        message:
          "dureeGerminationMin doit être inférieure ou égale à dureeGerminationMax.",
      });
    }
  });

export type CreerVarieteInput = z.infer<typeof creerVarieteSchema>;

export const modifierVarieteSchema = z
  .object({
    nom: z
      .string()
      .trim()
      .min(1, "Le nom de la variété ne peut pas être vide.")
      .optional(),
    cultureId: z.number().int().positive().optional(),
    periodeSemis: z.array(plageDeMoisSchema).nullable().optional(),
    periodeRecolte: z.array(plageDeMoisSchema).nullable().optional(),
    temperatureGerminationMin: z
      .number()
      .min(-20)
      .max(60)
      .nullable()
      .optional(),
    temperatureGerminationMax: z
      .number()
      .min(-20)
      .max(60)
      .nullable()
      .optional(),
    eclairageGermination: z.boolean().nullable().optional(),
    dureeGerminationMin: z.number().int().min(0).nullable().optional(),
    dureeGerminationMax: z.number().int().min(0).nullable().optional(),
  })
  .refine(
    (data) => Object.values(data).some((v) => v !== undefined),
    { message: "Au moins un champ doit être fourni pour modifier la variété." },
  );

export type ModifierVarieteInput = z.infer<typeof modifierVarieteSchema>;

// ============================================================================
// F-CS-04 — Association symbiotique
// ============================================================================

export const creerAssociationSymbiotiqueSchema = z
  .object({
    cultureAId: z.number().int().positive(),
    cultureBId: z.number().int().positive(),
    benefice: z.string().trim().min(1).nullable().optional(),
  })
  .refine((data) => data.cultureAId !== data.cultureBId, {
    message:
      "Une association symbiotique doit relier deux cultures différentes (cultureAId !== cultureBId).",
    path: ["cultureBId"],
  });

export type CreerAssociationSymbiotiqueInput = z.infer<
  typeof creerAssociationSymbiotiqueSchema
>;

export const modifierAssociationSymbiotiqueSchema = z
  .object({
    cultureAId: z.number().int().positive().optional(),
    cultureBId: z.number().int().positive().optional(),
    benefice: z.string().trim().min(1).nullable().optional(),
  })
  .refine(
    (data) =>
      data.cultureAId !== undefined ||
      data.cultureBId !== undefined ||
      data.benefice !== undefined,
    {
      message:
        "Au moins un champ doit être fourni pour modifier l'association symbiotique.",
    },
  );

export type ModifierAssociationSymbiotiqueInput = z.infer<
  typeof modifierAssociationSymbiotiqueSchema
>;

// ============================================================================
// F-CS-05 — Fournisseur
// ============================================================================

export const creerFournisseurSchema = z.object({
  nom: z.string().trim().min(1, "Le nom du fournisseur est obligatoire."),
});

export type CreerFournisseurInput = z.infer<typeof creerFournisseurSchema>;

export const modifierFournisseurSchema = z.object({
  nom: z.string().trim().min(1, "Le nom du fournisseur est obligatoire."),
});

export type ModifierFournisseurInput = z.infer<
  typeof modifierFournisseurSchema
>;

// ============================================================================
// F-CS-07 & F-CS-08 — Lot de graines
// ============================================================================

export function validerContraintesOrigineLot(
  data: {
    origine: (typeof ORIGINES_LOT)[number];
    fournisseurId?: number | null;
    dateAchat?: string | null;
    plantProductionId?: number | null;
    dateRecolteGraines?: string | null;
  },
  ctx: z.RefinementCtx,
): void {
  if (data.origine === "achat") {
    if (data.fournisseurId == null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["fournisseurId"],
        message: "fournisseurId est obligatoire pour un lot d'origine « achat ».",
      });
    }
    if (data.dateAchat == null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["dateAchat"],
        message: "dateAchat est obligatoire pour un lot d'origine « achat ».",
      });
    }
    if (data.plantProductionId != null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["plantProductionId"],
        message:
          "plantProductionId ne doit pas être renseigné pour un lot d'origine « achat ».",
      });
    }
    if (data.dateRecolteGraines != null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["dateRecolteGraines"],
        message:
          "dateRecolteGraines ne doit pas être renseignée pour un lot d'origine « achat ».",
      });
    }
  } else if (data.origine === "production interne") {
    if (data.plantProductionId == null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["plantProductionId"],
        message:
          "plantProductionId est obligatoire pour un lot d'origine « production interne ».",
      });
    }
    if (data.dateRecolteGraines == null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["dateRecolteGraines"],
        message:
          "dateRecolteGraines est obligatoire pour un lot d'origine « production interne ».",
      });
    }
    if (data.fournisseurId != null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["fournisseurId"],
        message:
          "fournisseurId ne doit pas être renseigné pour un lot d'origine « production interne ».",
      });
    }
    if (data.dateAchat != null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["dateAchat"],
        message:
          "dateAchat ne doit pas être renseignée pour un lot d'origine « production interne ».",
      });
    }
  }
}

export const creerLotGrainesSchema = z
  .object({
    varieteId: z.number().int().positive(),
    typeSemence: z.enum(TYPES_SEMENCE),
    origine: z.enum(ORIGINES_LOT),
    fournisseurId: z.number().int().positive().nullable().optional(),
    referenceFournisseur: z.string().trim().min(1).nullable().optional(),
    dateAchat: isoDateSchema.nullable().optional(),
    plantProductionId: z.number().int().positive().nullable().optional(),
    dateRecolteGraines: isoDateSchema.nullable().optional(),
    quantiteInitiale: z
      .number()
      .positive("La quantité initiale doit être strictement positive."),
    unite: z.enum(UNITES_QUANTITE_GRAINES),
  })
  .superRefine(validerContraintesOrigineLot);

export type CreerLotGrainesInput = z.infer<typeof creerLotGrainesSchema>;

export const modifierLotGrainesSchema = z
  .object({
    varieteId: z.number().int().positive().optional(),
    typeSemence: z.enum(TYPES_SEMENCE).optional(),
    origine: z.enum(ORIGINES_LOT).optional(),
    fournisseurId: z.number().int().positive().nullable().optional(),
    referenceFournisseur: z.string().trim().min(1).nullable().optional(),
    dateAchat: isoDateSchema.nullable().optional(),
    plantProductionId: z.number().int().positive().nullable().optional(),
    dateRecolteGraines: isoDateSchema.nullable().optional(),
    quantiteInitiale: z
      .number()
      .positive("La quantité initiale doit être strictement positive.")
      .optional(),
    unite: z.enum(UNITES_QUANTITE_GRAINES).optional(),
  })
  .refine(
    (data) => Object.values(data).some((v) => v !== undefined),
    {
      message:
        "Au moins un champ doit être fourni pour modifier le lot de graines.",
    },
  );

export type ModifierLotGrainesInput = z.infer<typeof modifierLotGrainesSchema>;

export const creerLotProductionInterneSchema = z.object({
  plantId: z.number().int().positive(),
  quantiteInitiale: z
    .number()
    .positive("La quantité initiale doit être strictement positive."),
  unite: z.enum(UNITES_QUANTITE_GRAINES),
  dateRecolteGraines: isoDateSchema,
  typeSemence: z.enum(TYPES_SEMENCE).default("fertile"),
});

export type CreerLotProductionInterneInput = z.input<
  typeof creerLotProductionInterneSchema
>;

// ============================================================================
// F-CS-09 — Consommable de semis
// ============================================================================

export const creerConsommableSchema = z.object({
  type: z.enum(TYPES_CONSOMMABLE),
  stock: z.number().int().min(0).default(0),
  seuilAlerte: z.number().int().min(0).default(0),
});

export type CreerConsommableInput = z.input<typeof creerConsommableSchema>;

export const modifierConsommableSchema = z
  .object({
    stock: z.number().int().min(0).optional(),
    seuilAlerte: z.number().int().min(0).optional(),
  })
  .refine(
    (data) => data.stock !== undefined || data.seuilAlerte !== undefined,
    {
      message:
        "Au moins un champ (stock ou seuilAlerte) doit être fourni pour modifier le consommable.",
    },
  );

export type ModifierConsommableInput = z.infer<
  typeof modifierConsommableSchema
>;
