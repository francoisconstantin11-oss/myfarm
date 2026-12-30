import { and, eq, or } from "drizzle-orm";
import { z } from "zod";
import type { AppDatabase } from "@/db";
import {
  associationSymbiotique,
  culture,
  emplacementAdapte,
  variete,
} from "@/db/schema";
import {
  TYPES_EMPLACEMENT_ADAPTE,
  UNITES_RECOLTE,
} from "@/db/schema/00-enums";
import {
  extraireTexteDepuisUrl,
  getAIProvider,
  type AIProvider,
} from "@/shared/ai";
import { ValidationError } from "@/shared/errors";
import type {
  AssociationSymbiotiqueRecord,
  CultureRecord,
  EmplacementAdapteRecord,
  VarieteRecord,
} from "./queries";
import { plageDeMoisSchema } from "./schemas";

// ============================================================================
// Schémas Zod — F-CS-06 (Import de données de référence IA)
// ============================================================================

export const analyserFicheInputSchema = z
  .object({
    url: z.string().trim().min(1).optional(),
    texte: z.string().trim().min(1).optional(),
  })
  .refine((data) => Boolean(data.url || data.texte), {
    message:
      "Fournissez une URL ou le texte d'une fiche fournisseur à analyser.",
  });

export type AnalyserFicheInput = z.infer<typeof analyserFicheInputSchema>;

export const ImportReferenceDraftSchema = z
  .object({
    culture: z.object({
      nom: z.string().trim().min(1, "Le nom de la culture est obligatoire."),
      uniteRecolte: z.enum(UNITES_RECOLTE),
    }),
    variete: z.object({
      nom: z.string().trim().min(1, "Le nom de la variété est obligatoire."),
      periodeSemis: z.array(plageDeMoisSchema).default([]),
      periodeRecolte: z.array(plageDeMoisSchema).default([]),
      temperatureGerminationMin: z.number().min(-20).max(60).nullable().optional(),
      temperatureGerminationMax: z.number().min(-20).max(60).nullable().optional(),
      eclairageGermination: z.boolean().nullable().optional(),
      dureeGerminationMin: z.number().int().min(0).nullable().optional(),
      dureeGerminationMax: z.number().int().min(0).nullable().optional(),
    }),
    emplacementsAdaptes: z
      .array(
        z.object({
          typeEmplacement: z.enum(TYPES_EMPLACEMENT_ADAPTE, {
            errorMap: () => ({
              message:
                "Type d'emplacement adapté invalide : seuls « godet », « seau » et « zone de bac » sont autorisés (alvéole interdite).",
            }),
          }),
          preference: z.number().int().min(1),
        }),
      )
      .default([]),
    associationsSymbiotiques: z
      .array(
        z.object({
          cultureAssociee: z
            .string()
            .trim()
            .min(1, "Le nom de la culture associée est obligatoire."),
          benefice: z.string().trim().min(1).nullable().optional(),
        }),
      )
      .default([]),
    resumeExtraction: z
      .string()
      .trim()
      .min(1, "Le résumé d'extraction est obligatoire."),
  })
  .superRefine((data, ctx) => {
    const v = data.variete;
    if (
      v.temperatureGerminationMin != null &&
      v.temperatureGerminationMax != null &&
      v.temperatureGerminationMin > v.temperatureGerminationMax
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["variete", "temperatureGerminationMax"],
        message:
          "temperatureGerminationMin doit être inférieure ou égale à temperatureGerminationMax.",
      });
    }

    if (
      v.dureeGerminationMin != null &&
      v.dureeGerminationMax != null &&
      v.dureeGerminationMin > v.dureeGerminationMax
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["variete", "dureeGerminationMax"],
        message:
          "dureeGerminationMin doit être inférieure ou égale à dureeGerminationMax.",
      });
    }

    const typesVus = new Set<string>();
    const prefsVues = new Set<number>();
    for (const [idx, emp] of data.emplacementsAdaptes.entries()) {
      if (typesVus.has(emp.typeEmplacement)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["emplacementsAdaptes", idx, "typeEmplacement"],
          message: `Type d'emplacement en doublon : ${emp.typeEmplacement}.`,
        });
      }
      typesVus.add(emp.typeEmplacement);

      if (prefsVues.has(emp.preference)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["emplacementsAdaptes", idx, "preference"],
          message: `Ordre de préférence en doublon : ${emp.preference}.`,
        });
      }
      prefsVues.add(emp.preference);
    }
  });

export type ImportReferenceDraft = z.infer<typeof ImportReferenceDraftSchema>;
export type ImportReferenceDraftInput = z.input<typeof ImportReferenceDraftSchema>;

export interface ResultatAnalyseFiche {
  brouillon: ImportReferenceDraft;
  providerUsed: string;
  source: {
    type: "url" | "texte";
    url?: string;
    titre?: string;
  };
}

export interface ResultatConfirmationImport {
  culture: CultureRecord;
  cultureCreee: boolean;
  variete: VarieteRecord;
  varieteCreee: boolean;
  emplacementsAdaptes: EmplacementAdapteRecord[];
  associationsSymbiotiques: AssociationSymbiotiqueRecord[];
  culturesAssocieesCreees: CultureRecord[];
}

// ============================================================================
// Prompts système / utilisateur
// ============================================================================

const IMPORT_REFERENCE_SYSTEM_PROMPT = `Tu es un assistant agronome spécialisé en culture sous serre aquaponique familiale non chauffée (tours à godets, seaux hollandais, bacs à billes d'argile).
À partir du texte d'une fiche fournisseur, extrais les données de référence strictement au format JSON demandé :
- culture: { nom (string), uniteRecolte ("g" | "kg" | "pièce") }
- variete: { nom (string), periodeSemis: [{ debut_mois: 1..12, fin_mois: 1..12 }], periodeRecolte: [{ debut_mois: 1..12, fin_mois: 1..12 }], temperatureGerminationMin (number|null), temperatureGerminationMax (number|null), eclairageGermination (boolean|null), dureeGerminationMin (integer jours|null), dureeGerminationMax (integer jours|null) }
- emplacementsAdaptes: [{ typeEmplacement ("godet" | "seau" | "zone de bac"), preference (entier >= 1, unique) }] — n'inclus JAMAIS "alvéole".
- associationsSymbiotiques: [{ cultureAssociee (string), benefice (string|null) }]
- resumeExtraction: court résumé en français des informations extraites et points à vérifier.
Réponds uniquement avec un objet JSON valide, sans texte hors JSON.`;

// ============================================================================
// Étape 1 — Analyse sans aucune écriture en base
// ============================================================================

export async function analyserFicheFournisseur(
  input: { url?: string; texte?: string },
  provider?: AIProvider,
  options?: { fetchImpl?: typeof fetch },
): Promise<ResultatAnalyseFiche> {
  const parsed = analyserFicheInputSchema.parse(input);

  let contenuTexte = "";
  let source: ResultatAnalyseFiche["source"];

  if (parsed.url) {
    const extraction = await extraireTexteDepuisUrl(
      parsed.url,
      options?.fetchImpl,
    );
    contenuTexte = [
      extraction.titre ? `Titre : ${extraction.titre}` : null,
      extraction.texte,
      parsed.texte ? `Complément utilisateur :\n${parsed.texte}` : null,
    ]
      .filter(Boolean)
      .join("\n\n");
    source = {
      type: "url",
      url: parsed.url,
      titre: extraction.titre,
    };
  } else {
    contenuTexte = parsed.texte ?? "";
    source = {
      type: "texte",
    };
  }

  if (!contenuTexte.trim()) {
    throw new ValidationError(
      "Aucun texte exploitable n'a pu être extrait pour l'analyse.",
    );
  }

  const activeProvider = provider ?? getAIProvider();

  const brouillon = await activeProvider.generateStructured({
    systemPrompt: IMPORT_REFERENCE_SYSTEM_PROMPT,
    userPrompt: `Analyse la fiche fournisseur suivante et retourne le JSON structuré :\n\n${contenuTexte}`,
    schema: ImportReferenceDraftSchema,
    schemaName: "import_reference",
  });

  return {
    brouillon,
    providerUsed: activeProvider.name,
    source,
  };
}

// ============================================================================
// Étape 2 — Persistance transactionnelle après validation explicite humaine
// ============================================================================

function normaliserCle(nom: string): string {
  return nom.trim().toLocaleLowerCase("fr-FR");
}

export function confirmerImportReference(
  db: AppDatabase,
  draft: ImportReferenceDraftInput,
): ResultatConfirmationImport {
  const parsed = ImportReferenceDraftSchema.parse(draft);

  return db.transaction((tx) => {
    // 1. Culture : recherche insensible à la casse ou création/mise à jour
    const toutesCultures = tx.select().from(culture).all();
    const cultureExistante = toutesCultures.find(
      (c) => normaliserCle(c.nom) === normaliserCle(parsed.culture.nom),
    );

    let cultureEnregistree: CultureRecord;
    let cultureCreee = false;

    if (cultureExistante) {
      cultureEnregistree = tx
        .update(culture)
        .set({
          uniteRecolte: parsed.culture.uniteRecolte,
        })
        .where(eq(culture.id, cultureExistante.id))
        .returning()
        .get();
    } else {
      cultureEnregistree = tx
        .insert(culture)
        .values({
          nom: parsed.culture.nom,
          uniteRecolte: parsed.culture.uniteRecolte,
        })
        .returning()
        .get();
      cultureCreee = true;
      toutesCultures.push(cultureEnregistree);
    }

    // 2. Variété : recherche dans la culture ou création/mise à jour
    const varietesDeLaCulture = tx
      .select()
      .from(variete)
      .where(eq(variete.cultureId, cultureEnregistree.id))
      .all();

    const varieteExistante = varietesDeLaCulture.find(
      (v) => normaliserCle(v.nom) === normaliserCle(parsed.variete.nom),
    );

    const champsVariete = {
      nom: parsed.variete.nom,
      cultureId: cultureEnregistree.id,
      periodeSemis:
        parsed.variete.periodeSemis.length > 0
          ? parsed.variete.periodeSemis
          : null,
      periodeRecolte:
        parsed.variete.periodeRecolte.length > 0
          ? parsed.variete.periodeRecolte
          : null,
      temperatureGerminationMin:
        parsed.variete.temperatureGerminationMin ?? null,
      temperatureGerminationMax:
        parsed.variete.temperatureGerminationMax ?? null,
      eclairageGermination: parsed.variete.eclairageGermination ?? null,
      dureeGerminationMin: parsed.variete.dureeGerminationMin ?? null,
      dureeGerminationMax: parsed.variete.dureeGerminationMax ?? null,
    };

    let varieteEnregistree: VarieteRecord;
    let varieteCreee = false;

    if (varieteExistante) {
      varieteEnregistree = tx
        .update(variete)
        .set(champsVariete)
        .where(eq(variete.id, varieteExistante.id))
        .returning()
        .get();
    } else {
      varieteEnregistree = tx
        .insert(variete)
        .values(champsVariete)
        .returning()
        .get();
      varieteCreee = true;
    }

    // 3. Emplacements adaptés : remplacement propre si la fiche validée en définit
    let emplacementsEnregistres: EmplacementAdapteRecord[];
    if (parsed.emplacementsAdaptes.length > 0) {
      tx.delete(emplacementAdapte)
        .where(eq(emplacementAdapte.cultureId, cultureEnregistree.id))
        .run();

      const tries = [...parsed.emplacementsAdaptes].sort(
        (a, b) => a.preference - b.preference,
      );
      emplacementsEnregistres = tries.map((item) =>
        tx
          .insert(emplacementAdapte)
          .values({
            cultureId: cultureEnregistree.id,
            typeEmplacement: item.typeEmplacement,
            preference: item.preference,
          })
          .returning()
          .get(),
      );
    } else {
      emplacementsEnregistres = tx
        .select()
        .from(emplacementAdapte)
        .where(eq(emplacementAdapte.cultureId, cultureEnregistree.id))
        .all();
    }

    // 4. Associations symbiotiques : création des cultures associées si absentes + upsert de la paire
    const associationsEnregistrees: AssociationSymbiotiqueRecord[] = [];
    const culturesAssocieesCreees: CultureRecord[] = [];
    const assocVues = new Set<number>();

    for (const assoc of parsed.associationsSymbiotiques) {
      if (
        normaliserCle(assoc.cultureAssociee) ===
        normaliserCle(cultureEnregistree.nom)
      ) {
        continue;
      }

      let cultureAssoc = toutesCultures.find(
        (c) => normaliserCle(c.nom) === normaliserCle(assoc.cultureAssociee),
      );

      if (!cultureAssoc) {
        cultureAssoc = tx
          .insert(culture)
          .values({
            nom: assoc.cultureAssociee,
            uniteRecolte: "g",
          })
          .returning()
          .get();
        toutesCultures.push(cultureAssoc);
        culturesAssocieesCreees.push(cultureAssoc);
      }

      if (assocVues.has(cultureAssoc.id)) {
        continue;
      }
      assocVues.add(cultureAssoc.id);

      const paireExistante = tx
        .select()
        .from(associationSymbiotique)
        .where(
          or(
            and(
              eq(associationSymbiotique.cultureAId, cultureEnregistree.id),
              eq(associationSymbiotique.cultureBId, cultureAssoc.id),
            ),
            and(
              eq(associationSymbiotique.cultureAId, cultureAssoc.id),
              eq(associationSymbiotique.cultureBId, cultureEnregistree.id),
            ),
          ),
        )
        .get();

      if (paireExistante) {
        const miseAJour =
          assoc.benefice !== undefined
            ? tx
                .update(associationSymbiotique)
                .set({ benefice: assoc.benefice ?? null })
                .where(eq(associationSymbiotique.id, paireExistante.id))
                .returning()
                .get()
            : paireExistante;
        associationsEnregistrees.push(miseAJour);
      } else {
        const creee = tx
          .insert(associationSymbiotique)
          .values({
            cultureAId: cultureEnregistree.id,
            cultureBId: cultureAssoc.id,
            benefice: assoc.benefice ?? null,
          })
          .returning()
          .get();
        associationsEnregistrees.push(creee);
      }
    }

    return {
      culture: cultureEnregistree,
      cultureCreee,
      variete: varieteEnregistree,
      varieteCreee,
      emplacementsAdaptes: emplacementsEnregistres,
      associationsSymbiotiques: associationsEnregistrees,
      culturesAssocieesCreees,
    };
  });
}
