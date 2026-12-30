import { eq, ne } from "drizzle-orm";
import { z } from "zod";
import type { AppDatabase } from "@/db";
import {
  affectationOccupation,
  associationSymbiotique,
  bac,
  culture,
  emplacement,
  emplacementAdapte,
  groupePlants,
  instructionOccupation,
  planOccupation,
  plant,
  tour,
  variete,
} from "@/db/schema";
import type {
  StatutValidation,
  TypeEmplacement,
  TypeEmplacementAdapte,
} from "@/db/schema/00-enums";
import { isoDateSchema } from "@/modules/tracabilite/schemas";
import { getAIProvider, type AIProvider } from "@/shared/ai";
import {
  InvalidTransitionError,
  NotFoundError,
  ValidationError,
} from "@/shared/errors";

// ============================================================================
// Schémas Zod — F-PA-03 (Calcul du plan d'occupation IA)
// ============================================================================

export const AffectationOccupationIASchema = z.object({
  varieteId: z.number().int().positive(),
  emplacementId: z.number().int().positive(),
  dateDebut: isoDateSchema,
  dateFin: isoDateSchema,
  justification: z.string().trim().min(1).nullable().optional(),
});

export const PlanOccupationIASchema = z.object({
  affectations: z.array(AffectationOccupationIASchema),
  justification: z.string().trim().min(1),
});

export type AffectationProposee = z.infer<typeof AffectationOccupationIASchema>;
export type PlanOccupationIAOutput = z.infer<typeof PlanOccupationIASchema>;
export type AffectationOccupationRecord =
  typeof affectationOccupation.$inferSelect;

// ============================================================================
// Validation pure des contraintes dures post-LLM
// ============================================================================

export interface EmplacementValidationInfo {
  id: number;
  type: TypeEmplacement;
  label?: string;
}

export interface VarieteValidationInfo {
  id: number;
  nom?: string;
  cultureId: number;
  typesEmplacementAdaptes: readonly TypeEmplacementAdapte[];
}

export interface OccupationExistanteInfo {
  emplacementId: number;
  dateDebut: string;
  dateFin: string;
}

export interface ContexteValidationAffectations {
  emplacements: readonly EmplacementValidationInfo[];
  varietes: readonly VarieteValidationInfo[];
  occupationsExistantes?: readonly OccupationExistanteInfo[];
}

export type CodeViolationContrainte =
  | "EMPLACEMENT_INTROUVABLE"
  | "VARIETE_INTROUVABLE"
  | "PERIODE_INVALIDE"
  | "ALVEOLE_INTERDITE"
  | "SUPPORT_INCOMPATIBLE"
  | "CHEVAUCHEMENT_GODET";

export interface ViolationContrainte {
  index: number;
  code: CodeViolationContrainte;
  message: string;
  affectation: AffectationProposee;
}

export interface ResultatValidationAffectations {
  valides: AffectationProposee[];
  rejetees: ViolationContrainte[];
  avertissements: string[];
}

function periodesSeChevauchent(
  aDebut: string,
  aFin: string,
  bDebut: string,
  bFin: string,
): boolean {
  return aDebut <= bFin && bDebut <= aFin;
}

/**
 * Vérifie les contraintes métier dures sur les affectations proposées par le LLM :
 * - existence de l'emplacement et de la variété ;
 * - validité calendaire et dateDebut <= dateFin ;
 * - interdiction des alvéoles (supports de semis uniquement) ;
 * - compatibilité avec les `Emplacement adapté` de la culture si définis ;
 * - capacité stricte godet = 1 (aucun chevauchement temporel sur un même godet).
 */
export function validerContraintesAffectations(
  affectations: readonly AffectationProposee[],
  contexte: ContexteValidationAffectations,
): ResultatValidationAffectations {
  const emplacementsById = new Map(
    contexte.emplacements.map((e) => [e.id, e]),
  );
  const varietesById = new Map(contexte.varietes.map((v) => [v.id, v]));

  const godetPeriodes = new Map<
    number,
    Array<{ dateDebut: string; dateFin: string }>
  >();

  for (const occ of contexte.occupationsExistantes ?? []) {
    const emp = emplacementsById.get(occ.emplacementId);
    if (emp?.type === "godet") {
      const existing = godetPeriodes.get(emp.id) ?? [];
      existing.push({ dateDebut: occ.dateDebut, dateFin: occ.dateFin });
      godetPeriodes.set(emp.id, existing);
    }
  }

  const valides: AffectationProposee[] = [];
  const rejetees: ViolationContrainte[] = [];
  const avertissements: string[] = [];

  const rejeter = (
    index: number,
    code: CodeViolationContrainte,
    message: string,
    affectation: AffectationProposee,
  ) => {
    rejetees.push({ index, code, message, affectation });
    avertissements.push(message);
  };

  for (const [index, aff] of affectations.entries()) {
    const emp = emplacementsById.get(aff.emplacementId);
    if (!emp) {
      rejeter(
        index,
        "EMPLACEMENT_INTROUVABLE",
        `Affectation #${index + 1} rejetée : emplacement introuvable (id=${aff.emplacementId}).`,
        aff,
      );
      continue;
    }

    const varInfo = varietesById.get(aff.varieteId);
    if (!varInfo) {
      rejeter(
        index,
        "VARIETE_INTROUVABLE",
        `Affectation #${index + 1} rejetée : variété introuvable (id=${aff.varieteId}).`,
        aff,
      );
      continue;
    }

    const debutOk = isoDateSchema.safeParse(aff.dateDebut).success;
    const finOk = isoDateSchema.safeParse(aff.dateFin).success;
    if (!debutOk || !finOk || aff.dateDebut > aff.dateFin) {
      rejeter(
        index,
        "PERIODE_INVALIDE",
        `Affectation #${index + 1} rejetée : période invalide (${aff.dateDebut} → ${aff.dateFin}).`,
        aff,
      );
      continue;
    }

    if (emp.type === "alvéole") {
      rejeter(
        index,
        "ALVEOLE_INTERDITE",
        `Affectation #${index + 1} rejetée : une alvéole (emplacement id=${emp.id}) ne peut pas être affectée dans un plan d'occupation de croissance.`,
        aff,
      );
      continue;
    }

    if (
      varInfo.typesEmplacementAdaptes.length > 0 &&
      !varInfo.typesEmplacementAdaptes.includes(emp.type)
    ) {
      rejeter(
        index,
        "SUPPORT_INCOMPATIBLE",
        `Affectation #${index + 1} rejetée : support « ${emp.type} » incompatible avec ${varInfo.nom ?? `variété #${varInfo.id}`} (supports adaptés : ${varInfo.typesEmplacementAdaptes.join(", ")}).`,
        aff,
      );
      continue;
    }

    if (emp.type === "godet") {
      const existantes = godetPeriodes.get(emp.id) ?? [];
      const conflit = existantes.find((p) =>
        periodesSeChevauchent(p.dateDebut, p.dateFin, aff.dateDebut, aff.dateFin),
      );
      if (conflit) {
        rejeter(
          index,
          "CHEVAUCHEMENT_GODET",
          `Affectation #${index + 1} rejetée : chevauchement sur le godet ${emp.label ?? `#${emp.id}`} (${aff.dateDebut}→${aff.dateFin} recoupe ${conflit.dateDebut}→${conflit.dateFin}, capacité max = 1).`,
          aff,
        );
        continue;
      }

      existantes.push({ dateDebut: aff.dateDebut, dateFin: aff.dateFin });
      godetPeriodes.set(emp.id, existantes);
    }

    valides.push(aff);
  }

  return { valides, rejetees, avertissements };
}

// ============================================================================
// Prompts système & assemblage du contexte DB — F-PA-03
// ============================================================================

const PLAN_OCCUPATION_SYSTEM_PROMPT = `Tu es un assistant agronome qui calcule le plan d'occupation d'une serre aquaponique familiale non chauffée (MyFarm Passion : tours à godets, seaux hollandais, bacs à billes d'argile).
À partir du contexte JSON fourni, propose une liste d'affectations optimales respectant impérativement :
1. CONTRAINTES DURES :
   - Utiliser uniquement des varieteId et emplacementId présents dans le contexte.
   - Ne JAMAIS utiliser une alvéole (seuls godet, seau, zone de bac sont autorisés).
   - Respecter les emplacementsAdaptes définis pour la culture de chaque variété.
   - Capacité d'un godet = 1 plant maximum : AUCUN chevauchement temporel sur un même godet.
   - dateDebut <= dateFin au format ISO YYYY-MM-DD.
2. OBJECTIFS D'OPTIMISATION :
   - Honorer les instructions structurées (quantiteCible, emplacementImposeId, dates) et les orientations en texte libre.
   - Organiser la succession des cultures dans le temps pour éviter les emplacements vides.
   - Regrouper les plants d'une même variété sur des emplacements voisins (même tour ou bac).
   - Rapprocher les cultures en association symbiotique.
Retourne strictement un objet JSON valide de la forme :
{
  "affectations": [
    { "varieteId": number, "emplacementId": number, "dateDebut": "YYYY-MM-DD", "dateFin": "YYYY-MM-DD", "justification": "string" }
  ],
  "justification": "synthèse globale des choix du plan"
}`;

export interface ResultatCalculPlanOccupationIA {
  planId: number;
  statutValidation: StatutValidation;
  affectations: AffectationOccupationRecord[];
  justification: string;
  avertissements: string[];
  providerUsed: string;
}

function construireLabelEmplacement(
  emp: typeof emplacement.$inferSelect,
  toursById: Map<number, string>,
  bacsById: Map<number, string>,
): string {
  if (emp.type === "godet") {
    const tourNum = emp.tourId != null ? toursById.get(emp.tourId) : undefined;
    return `${tourNum ?? `Tour #${emp.tourId ?? "?"}`}-G${emp.position ?? emp.id}`;
  }
  if (emp.type === "seau") {
    const tourNum = emp.tourId != null ? toursById.get(emp.tourId) : undefined;
    return `${tourNum ?? `Tour #${emp.tourId ?? "?"}`}-Seau`;
  }
  if (emp.type === "zone de bac") {
    const bacNum = emp.bacId != null ? bacsById.get(emp.bacId) : undefined;
    return `${bacNum ?? `Bac #${emp.bacId ?? "?"}`}-${emp.nom ?? `Zone ${emp.ordre ?? emp.id}`}`;
  }
  return `Alvéole #${emp.id}`;
}

export async function calculerPlanOccupationIA(
  db: AppDatabase,
  planOccupationId: number,
  provider?: AIProvider,
): Promise<ResultatCalculPlanOccupationIA> {
  // 1. Vérifier existence et statut du plan
  const plan = db
    .select()
    .from(planOccupation)
    .where(eq(planOccupation.id, planOccupationId))
    .get();

  if (!plan) {
    throw new NotFoundError(
      `Plan d'occupation introuvable (id=${planOccupationId}).`,
    );
  }

  if (plan.statutValidation !== "en attente") {
    throw new InvalidTransitionError(
      `Le plan d'occupation #${planOccupationId} ne peut plus être recalculé par l'IA car son statut est « ${plan.statutValidation} » (seul le statut « en attente » est modifiable).`,
    );
  }

  // 2. Assembler le contexte DB complet
  const tousEmplacements = db.select().from(emplacement).all();
  const toutesTours = db.select().from(tour).all();
  const tousBacs = db.select().from(bac).all();
  const toursById = new Map(toutesTours.map((t) => [t.id, t.numero]));
  const bacsById = new Map(tousBacs.map((b) => [b.id, b.numero]));

  const emplacementsCroissance = tousEmplacements
    .filter((e) => e.type !== "alvéole")
    .map((e) => ({
      id: e.id,
      type: e.type,
      tourId: e.tourId,
      bacId: e.bacId,
      position: e.position,
      nom: e.nom,
      label: construireLabelEmplacement(e, toursById, bacsById),
    }));

  const toutesCultures = db.select().from(culture).all();
  const culturesById = new Map(toutesCultures.map((c) => [c.id, c]));

  const tousEmplacementsAdaptes = db.select().from(emplacementAdapte).all();
  const adaptesParCulture = new Map<
    number,
    Array<{ typeEmplacement: TypeEmplacementAdapte; preference: number }>
  >();
  for (const ea of tousEmplacementsAdaptes) {
    const list = adaptesParCulture.get(ea.cultureId) ?? [];
    list.push({
      typeEmplacement: ea.typeEmplacement,
      preference: ea.preference,
    });
    adaptesParCulture.set(ea.cultureId, list);
  }
  for (const list of adaptesParCulture.values()) {
    list.sort((a, b) => a.preference - b.preference);
  }

  const toutesVarietes = db.select().from(variete).all();
  const varietesContexte = toutesVarietes.map((v) => ({
    id: v.id,
    nom: v.nom,
    cultureId: v.cultureId,
    cultureNom: culturesById.get(v.cultureId)?.nom ?? `Culture #${v.cultureId}`,
    periodeSemis: v.periodeSemis ?? [],
    periodeRecolte: v.periodeRecolte ?? [],
    emplacementsAdaptes: adaptesParCulture.get(v.cultureId) ?? [],
  }));

  const symbioses = db.select().from(associationSymbiotique).all();

  const plantsActifs = db
    .select()
    .from(plant)
    .where(ne(plant.etat, "arraché"))
    .all();

  const groupesActifs = db
    .select()
    .from(groupePlants)
    .where(ne(groupePlants.etat, "arraché"))
    .all();

  // Historique récent (plants arrachés) pour éclairer les successions
  const plantsArraches = db
    .select()
    .from(plant)
    .where(eq(plant.etat, "arraché"))
    .all();

  const occupationsActuelles: OccupationExistanteInfo[] = [];
  for (const p of plantsActifs) {
    const debut = p.dateSemis ?? p.dateAchat;
    const fin = p.dateCibleRecolte;
    if (debut && fin && debut <= fin) {
      occupationsActuelles.push({
        emplacementId: p.emplacementId,
        dateDebut: debut,
        dateFin: fin,
      });
    }
  }

  const instructions = db
    .select()
    .from(instructionOccupation)
    .where(eq(instructionOccupation.planOccupationId, planOccupationId))
    .all();

  const contextePrompt = {
    planOccupationId,
    emplacements: emplacementsCroissance,
    varietes: varietesContexte,
    associationsSymbiotiques: symbioses.map((s) => ({
      cultureAId: s.cultureAId,
      cultureBId: s.cultureBId,
      benefice: s.benefice,
    })),
    plantsActuels: [
      ...plantsActifs.map((p) => ({
        type: "plant" as const,
        varieteId: p.varieteId,
        emplacementId: p.emplacementId,
        etat: p.etat,
        dateDebut: p.dateSemis ?? p.dateAchat ?? null,
        dateFinEstimee: p.dateCibleRecolte ?? null,
      })),
      ...groupesActifs.map((g) => ({
        type: "groupe" as const,
        varieteId: g.varieteId,
        emplacementId: g.emplacementId,
        etat: g.etat,
        dateDebut: g.dateSemis,
        dateFinEstimee: g.dateCibleRecolte ?? null,
      })),
    ],
    occupationsActuelles,
    historiqueSuccessions: plantsArraches.slice(-50).map((p) => ({
      emplacementId: p.emplacementId,
      varieteId: p.varieteId,
      dateArrachage: p.dateArrachage,
    })),
    instructions: instructions.map((i) => ({
      varieteId: i.varieteId,
      emplacementImposeId: i.emplacementImposeId,
      quantiteCible: i.quantiteCible,
      dateDebut: i.dateDebut,
      dateFin: i.dateFin,
    })),
    instructionsTexte: plan.instructionsTexte,
  };

  // 3. Appel au provider IA en Structured Output Zod
  const activeProvider = provider ?? getAIProvider();

  const resultatIA = await activeProvider.generateStructured({
    systemPrompt: PLAN_OCCUPATION_SYSTEM_PROMPT,
    userPrompt: `Calcule le plan d'occupation pour le contexte suivant.\n\nCONTEXTE_JSON:\n${JSON.stringify(contextePrompt)}`,
    schema: PlanOccupationIASchema,
    schemaName: "plan_occupation",
  });

  // 4. Validation post-LLM des contraintes métier dures
  const validation = validerContraintesAffectations(resultatIA.affectations, {
    emplacements: tousEmplacements.map((e) => ({
      id: e.id,
      type: e.type,
      label: construireLabelEmplacement(e, toursById, bacsById),
    })),
    varietes: varietesContexte.map((v) => ({
      id: v.id,
      nom: v.nom,
      cultureId: v.cultureId,
      typesEmplacementAdaptes: v.emplacementsAdaptes.map(
        (ea) => ea.typeEmplacement,
      ),
    })),
    occupationsExistantes: occupationsActuelles,
  });

  if (validation.valides.length === 0) {
    throw new ValidationError(
      "Aucune affectation valide n'a pu être retenue après vérification des contraintes dures du plan d'occupation.",
      {
        violations: validation.rejetees.map((r) => ({
          index: r.index,
          code: r.code,
          message: r.message,
        })),
      },
    );
  }

  // 5. Remplacement transactionnel des affectations (statut conservé à « en attente »)
  const affectationsEnregistrees = db.transaction((tx) => {
    tx.delete(affectationOccupation)
      .where(eq(affectationOccupation.planOccupationId, planOccupationId))
      .run();

    return validation.valides.map((aff) =>
      tx
        .insert(affectationOccupation)
        .values({
          planOccupationId,
          varieteId: aff.varieteId,
          emplacementId: aff.emplacementId,
          dateDebut: aff.dateDebut,
          dateFin: aff.dateFin,
          justification: aff.justification ?? resultatIA.justification,
        })
        .returning()
        .get(),
    );
  });

  return {
    planId: planOccupationId,
    statutValidation: "en attente",
    affectations: affectationsEnregistrees,
    justification: resultatIA.justification,
    avertissements: validation.avertissements,
    providerUsed: activeProvider.name,
  };
}
