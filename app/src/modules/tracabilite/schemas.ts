import { z } from "zod";
import { TYPES_OPERATION } from "@/db/schema/00-enums";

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

export const enregistrerOperationSchema = z.object({
  date: isoDateSchema,
  typeOperation: z.enum(TYPES_OPERATION),
  details: z.string().trim().min(1).nullable().optional(),
  resultat: z.string().trim().min(1).nullable().optional(),
  operationSource: z.string().trim().min(1).nullable().optional(),
});

export type EnregistrerOperationInput = z.infer<
  typeof enregistrerOperationSchema
>;

export const ajouterNoteLibreSchema = z.object({
  date: isoDateSchema,
  details: z
    .string()
    .trim()
    .min(1, "Le contenu de la note libre est obligatoire."),
  resultat: z.string().trim().min(1).nullable().optional(),
});

export type AjouterNoteLibreInput = z.infer<typeof ajouterNoteLibreSchema>;

export const filtresJournalSchema = z
  .object({
    campagneId: z.coerce.number().int().positive().optional(),
    typeOperation: z.enum(TYPES_OPERATION).optional(),
    dateDebut: isoDateSchema.optional(),
    dateFin: isoDateSchema.optional(),
    recherche: z.string().trim().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(500).default(50),
    offset: z.coerce.number().int().min(0).default(0),
  })
  .refine(
    (data) =>
      !data.dateDebut || !data.dateFin || data.dateDebut <= data.dateFin,
    {
      message: "dateDebut doit être antérieure ou égale à dateFin.",
      path: ["dateFin"],
    },
  );

export type FiltresJournalInput = z.input<typeof filtresJournalSchema>;
export type FiltresJournal = z.infer<typeof filtresJournalSchema>;

export const creerCampagneSchema = z
  .object({
    nom: z
      .string()
      .trim()
      .min(1, "Le nom de la campagne est obligatoire."),
    dateDebut: isoDateSchema.optional(),
    dateFin: isoDateSchema.optional(),
  })
  .transform((data) => {
    const anneeCourante = new Date().getUTCFullYear();
    const anneeRef = data.dateDebut
      ? data.dateDebut.slice(0, 4)
      : data.dateFin
        ? data.dateFin.slice(0, 4)
        : String(anneeCourante);
    return {
      nom: data.nom,
      dateDebut: data.dateDebut ?? `${anneeRef}-01-01`,
      dateFin: data.dateFin ?? `${anneeRef}-12-31`,
    };
  })
  .refine((data) => data.dateDebut <= data.dateFin, {
    message: "dateDebut doit être antérieure ou égale à dateFin.",
    path: ["dateFin"],
  });

export type CreerCampagneInput = z.input<typeof creerCampagneSchema>;

export const modifierCampagneSchema = z
  .object({
    nom: z
      .string()
      .trim()
      .min(1, "Le nom de la campagne ne peut pas être vide.")
      .optional(),
    dateDebut: isoDateSchema.optional(),
    dateFin: isoDateSchema.optional(),
  })
  .refine(
    (data) =>
      data.nom !== undefined ||
      data.dateDebut !== undefined ||
      data.dateFin !== undefined,
    {
      message: "Au moins un champ doit être fourni pour modifier la campagne.",
    },
  );

export type ModifierCampagneInput = z.infer<typeof modifierCampagneSchema>;
