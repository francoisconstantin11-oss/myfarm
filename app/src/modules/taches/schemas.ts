import { z } from "zod";
import {
  CIBLES_TACHE,
  PARAMETRES_EAU,
  STATUTS_TACHE,
  TYPES_TEST_EAU,
} from "@/db/schema/00-enums";
import { isoDateSchema } from "@/modules/tracabilite";

export { isoDateSchema };

// ============================================================================
// F-TA-01 — Type de tâche
// ============================================================================

export const creerTypeTacheSchema = z.object({
  nom: z
    .string()
    .trim()
    .min(1, "Le nom du type de tâche est obligatoire."),
});
export type CreerTypeTacheInput = z.infer<typeof creerTypeTacheSchema>;

export const modifierTypeTacheSchema = z.object({
  nom: z
    .string()
    .trim()
    .min(1, "Le nom du type de tâche ne peut pas être vide."),
});
export type ModifierTypeTacheInput = z.infer<typeof modifierTypeTacheSchema>;

// ============================================================================
// F-TA-02 — Planifier / modifier une tâche
// ============================================================================

const tacheBaseSchema = z.object({
  typeId: z.coerce.number().int().positive("typeId doit être un entier positif."),
  cible: z.enum(CIBLES_TACHE),
  ciblePlantId: z.coerce.number().int().positive().nullable().optional(),
  cibleGroupeId: z.coerce.number().int().positive().nullable().optional(),
  datePrevue: isoDateSchema,
  observations: z.string().trim().min(1).nullable().optional(),
  recurrente: z.boolean().default(false),
  frequence: z.string().trim().min(1).nullable().optional(),
});

export function validerCoherenceTache(
  data: {
    cible: (typeof CIBLES_TACHE)[number];
    ciblePlantId?: number | null;
    cibleGroupeId?: number | null;
    recurrente: boolean;
    frequence?: string | null;
  },
  ctx: z.RefinementCtx,
): void {
  if (data.cible === "plant") {
    if (data.ciblePlantId == null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["ciblePlantId"],
        message: "ciblePlantId est obligatoire lorsque cible = 'plant'.",
      });
    }
    if (data.cibleGroupeId != null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["cibleGroupeId"],
        message: "cibleGroupeId doit être null lorsque cible = 'plant'.",
      });
    }
  } else if (data.cible === "groupe") {
    if (data.cibleGroupeId == null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["cibleGroupeId"],
        message: "cibleGroupeId est obligatoire lorsque cible = 'groupe'.",
      });
    }
    if (data.ciblePlantId != null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["ciblePlantId"],
        message: "ciblePlantId doit être null lorsque cible = 'groupe'.",
      });
    }
  } else {
    // cible === "système"
    if (data.ciblePlantId != null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["ciblePlantId"],
        message: "ciblePlantId doit être null lorsque cible = 'système'.",
      });
    }
    if (data.cibleGroupeId != null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["cibleGroupeId"],
        message: "cibleGroupeId doit être null lorsque cible = 'système'.",
      });
    }
  }

  if (data.recurrente && (!data.frequence || data.frequence.trim() === "")) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["frequence"],
      message: "La fréquence est obligatoire pour une tâche récurrente.",
    });
  }
}

export const planifierTacheSchema = tacheBaseSchema.superRefine(
  validerCoherenceTache,
);
export type PlanifierTacheInput = z.input<typeof planifierTacheSchema>;

export const modifierTacheSchema = z
  .object({
    typeId: z.coerce.number().int().positive().optional(),
    cible: z.enum(CIBLES_TACHE).optional(),
    ciblePlantId: z.coerce.number().int().positive().nullable().optional(),
    cibleGroupeId: z.coerce.number().int().positive().nullable().optional(),
    datePrevue: isoDateSchema.optional(),
    observations: z.string().trim().min(1).nullable().optional(),
    recurrente: z.boolean().optional(),
    frequence: z.string().trim().min(1).nullable().optional(),
  })
  .refine(
    (data) =>
      data.typeId !== undefined ||
      data.cible !== undefined ||
      data.ciblePlantId !== undefined ||
      data.cibleGroupeId !== undefined ||
      data.datePrevue !== undefined ||
      data.observations !== undefined ||
      data.recurrente !== undefined ||
      data.frequence !== undefined,
    {
      message: "Au moins un champ doit être fourni pour modifier la tâche.",
    },
  );
export type ModifierTacheInput = z.infer<typeof modifierTacheSchema>;

// ============================================================================
// F-TA-03 — Réaliser / annuler une tâche
// ============================================================================

export const realiserTacheSchema = z.object({
  dateRealisation: isoDateSchema,
  observations: z.string().trim().min(1).nullable().optional(),
});
export type RealiserTacheInput = z.infer<typeof realiserTacheSchema>;

export const annulerTacheSchema = z.object({
  date: isoDateSchema.optional(),
  observations: z.string().trim().min(1).nullable().optional(),
});
export type AnnulerTacheInput = z.infer<typeof annulerTacheSchema>;

// ============================================================================
// F-TA-04 — Filtres tâches & rappels
// ============================================================================

const booleanQuerySchema = z.union([
  z.boolean(),
  z.enum(["true", "false"]).transform((v) => v === "true"),
]);

export const filtresTachesSchema = z
  .object({
    statut: z.enum(STATUTS_TACHE).optional(),
    cible: z.enum(CIBLES_TACHE).optional(),
    typeId: z.coerce.number().int().positive().optional(),
    ciblePlantId: z.coerce.number().int().positive().optional(),
    cibleGroupeId: z.coerce.number().int().positive().optional(),
    recurrente: booleanQuerySchema.optional(),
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
export type FiltresTachesInput = z.input<typeof filtresTachesSchema>;

export const optionsRappelsSchema = z.object({
  dateRef: isoDateSchema.optional(),
  inclureAVenirJours: z.coerce.number().int().min(0).max(365).optional(),
});
export type OptionsRappelsInput = z.input<typeof optionsRappelsSchema>;

// ============================================================================
// F-TA-05 — Distribution d'alimentation
// ============================================================================

export const enregistrerDistributionAlimentationSchema = z.object({
  date: isoDateSchema,
  quantiteChargee: z.coerce
    .number()
    .finite()
    .min(0, "La quantité chargée doit être positive ou nulle."),
  quantiteDistribuee: z.coerce
    .number()
    .finite()
    .min(0, "La quantité distribuée doit être positive ou nulle.")
    .nullable()
    .optional(),
  reglageId: z.coerce.number().int().positive().nullable().optional(),
});
export type EnregistrerDistributionAlimentationInput = z.input<
  typeof enregistrerDistributionAlimentationSchema
>;

// ============================================================================
// F-TA-06 — Réglage du distributeur
// ============================================================================

export const enregistrerReglageDistributeurSchema = z.object({
  date: isoDateSchema,
  valeur: z.coerce
    .number()
    .finite()
    .min(0, "La valeur du réglage doit être positive ou nulle."),
});
export type EnregistrerReglageDistributeurInput = z.input<
  typeof enregistrerReglageDistributeurSchema
>;

// ============================================================================
// F-TA-07 — Apport de sels minéraux
// ============================================================================

export const enregistrerApportSelsSchema = z.object({
  date: isoDateSchema,
  quantiteK: z.coerce
    .number()
    .finite()
    .min(0, "La quantité de potassium (K) doit être positive ou nulle."),
  quantiteMg: z.coerce
    .number()
    .finite()
    .min(0, "La quantité de magnésium (Mg) doit être positive ou nulle."),
  quantiteFe: z.coerce
    .number()
    .finite()
    .min(0, "La quantité de fer (Fe) doit être positive ou nulle."),
});
export type EnregistrerApportSelsInput = z.input<
  typeof enregistrerApportSelsSchema
>;

// ============================================================================
// F-TA-08 — Mesure d'eau
// ============================================================================

export const enregistrerMesureEauSchema = z.object({
  date: isoDateSchema,
  parametre: z.enum(PARAMETRES_EAU),
  valeur: z.coerce
    .number()
    .finite("La valeur mesurée doit être un nombre fini."),
  typeTest: z.enum(TYPES_TEST_EAU),
});
export type EnregistrerMesureEauInput = z.input<
  typeof enregistrerMesureEauSchema
>;

// ============================================================================
// F-TA-09 — Filtres consultation maintenance
// ============================================================================

export const filtresMaintenanceSchema = z
  .object({
    dateDebut: isoDateSchema.optional(),
    dateFin: isoDateSchema.optional(),
    parametre: z.enum(PARAMETRES_EAU).optional(),
    limit: z.coerce.number().int().min(1).max(500).optional(),
  })
  .refine(
    (data) =>
      !data.dateDebut || !data.dateFin || data.dateDebut <= data.dateFin,
    {
      message: "dateDebut doit être antérieure ou égale à dateFin.",
      path: ["dateFin"],
    },
  );
export type FiltresMaintenanceInput = z.input<typeof filtresMaintenanceSchema>;

// ============================================================================
// F-TA-10 — Valeur cible de paramètre d'eau
// ============================================================================

export const upsertCibleEauSchema = z
  .object({
    parametre: z.enum(PARAMETRES_EAU),
    valeurMin: z.coerce.number().finite().nullable().optional(),
    valeurMax: z.coerce.number().finite().nullable().optional(),
    unite: z.string().trim().min(1).nullable().optional(),
  })
  .superRefine((data, ctx) => {
    const min = data.valeurMin ?? null;
    const max = data.valeurMax ?? null;
    if (min === null && max === null) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["valeurMin"],
        message: "Au moins une borne (valeurMin ou valeurMax) doit être définie.",
      });
    }
    if (min !== null && max !== null && min > max) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["valeurMax"],
        message: "valeurMin doit être inférieure ou égale à valeurMax.",
      });
    }
  });
export type UpsertCibleEauInput = z.input<typeof upsertCibleEauSchema>;
