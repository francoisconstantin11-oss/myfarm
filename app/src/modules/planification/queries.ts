import {
  and,
  asc,
  desc,
  eq,
  gte,
  inArray,
  lte,
  type SQL,
} from "drizzle-orm";
import {
  affectationOccupation,
  bac,
  culture,
  emplacement,
  groupePlants,
  historiqueEtatGroupe,
  historiqueEtatPlant,
  instructionOccupation,
  mouvement,
  planOccupation,
  planSemis,
  plant,
  plateauSemis,
  recolte,
  tour,
  variete,
} from "@/db/schema";
import type {
  EtatPlant,
  ModeSemis,
  StatutPlanSemis,
  StatutValidation,
  TypeEmplacement,
  TypeEmplacementAdapte,
  UniteRecolte,
} from "@/db/schema/00-enums";
import {
  compareNumeroNaturel,
  todayIso,
  type DbOrTx,
} from "@/modules/emplacements";
import { formaterLibelleEmplacement } from "@/modules/plants";
import { NotFoundError } from "@/shared/errors";
import {
  filtresCalendrierSemisSchema,
  filtresEcartsSchema,
  filtresPlansOccupationSchema,
  filtresSuccessionsSchema,
  type FiltresCalendrierSemisInput,
  type FiltresEcartsInput,
  type FiltresPlansOccupationInput,
  type FiltresSuccessionsInput,
} from "./schemas";

export { todayIso, type DbOrTx };

export type PlanSemisRecord = typeof planSemis.$inferSelect;
export type PlanOccupationRecord = typeof planOccupation.$inferSelect;
export type InstructionOccupationRecord =
  typeof instructionOccupation.$inferSelect;
export type AffectationOccupationRecord =
  typeof affectationOccupation.$inferSelect;

export interface EmplacementPlanResume {
  id: number;
  type: TypeEmplacement;
  tourId: number | null;
  tourNumero: string | null;
  bacId: number | null;
  bacNumero: string | null;
  plateauId: number | null;
  plateauNumero: string | null;
  position: number | null;
  nom: string | null;
  ordre: number | null;
  libelle: string;
}

export interface PlanSemisEnrichi extends PlanSemisRecord {
  varieteNom: string;
  cultureId: number;
  cultureNom: string;
  plateauCibleNumero: string | null;
  emplacementCible: EmplacementPlanResume | null;
}

export interface InstructionOccupationEnrichie
  extends InstructionOccupationRecord {
  varieteNom: string;
  cultureId: number;
  cultureNom: string;
  emplacementImpose: EmplacementPlanResume | null;
}

export interface AffectationOccupationEnrichie
  extends AffectationOccupationRecord {
  varieteNom: string;
  cultureId: number;
  cultureNom: string;
  emplacement: EmplacementPlanResume;
  emplacementLibelle: string;
}

export interface PlanOccupationDetail extends PlanOccupationRecord {
  instructions: InstructionOccupationEnrichie[];
  affectations: AffectationOccupationEnrichie[];
}

export interface EtapeSuccession {
  source: "plant" | "groupe";
  sourceId: number;
  varieteId: number;
  varieteNom: string;
  cultureId: number;
  cultureNom: string;
  dateDebut: string | null;
  dateFin: string | null;
  enCours: boolean;
  etat: EtatPlant;
}

export interface SuccessionCulturesEmplacement {
  emplacement: EmplacementPlanResume;
  etapes: EtapeSuccession[];
  enchainement: string;
  nombreCultures: number;
}

export interface EcartPlanSemis {
  planSemisId: number;
  varieteId: number;
  varieteNom: string;
  cultureId: number;
  cultureNom: string;
  mode: ModeSemis;
  statut: StatutPlanSemis;
  plateauCibleId: number | null;
  plateauCibleNumero: string | null;
  emplacementCible: EmplacementPlanResume | null;
  datePrevue: string;
  dateReelle: string | null;
  ecartJoursSemis: number | null;
  quantitePrevue: number;
  quantiteReelle: number;
  ecartQuantite: number;
  cibleConforme: boolean | null;
  dateCibleGermination: string | null;
  dateReelleGermination: string | null;
  ecartJoursGermination: number | null;
  dateCibleRecolte: string | null;
  dateReelleRecolte: string | null;
  ecartJoursRecolte: number | null;
}

export interface EcartRecolteResume {
  nombreRecoltes: number;
  quantiteTotale: number;
  uniteRecolte: UniteRecolte;
  premiereDate: string | null;
  derniereDate: string | null;
}

export interface EcartAffectationOccupation {
  affectationId: number;
  planOccupationId: number;
  varieteId: number;
  varieteNom: string;
  cultureId: number;
  cultureNom: string;
  emplacement: EmplacementPlanResume;
  dateDebutPrevue: string;
  dateFinPrevue: string;
  occupe: boolean;
  varieteConforme: boolean;
  statutConformite: "conforme" | "variete_differente" | "non_occupe";
  dateDebutReelle: string | null;
  dateFinReelle: string | null;
  ecartJoursDebut: number | null;
  ecartJoursFin: number | null;
  occupationsReelles: EtapeSuccession[];
  recoltes: EcartRecolteResume;
}

export interface SuiviEcartsResultat {
  ecartsSemis: EcartPlanSemis[];
  planOccupationReference: {
    id: number;
    dateCreation: string;
    statutValidation: StatutValidation;
    dateValidation: string | null;
  } | null;
  ecartsOccupation: EcartAffectationOccupation[];
  synthese: {
    totalPlansSemis: number;
    plansSemisRealises: number;
    plansSemisAvecReel: number;
    ecartMoyenJoursSemis: number | null;
    totalAffectations: number;
    affectationsConformes: number;
    affectationsVarieteDifferente: number;
    affectationsNonOccupees: number;
    totalRecoltesEnregistrees: number;
  };
}

// ============================================================================
// Helpers internes d'enrichissement et de calcul de dates
// ============================================================================

const MOIS_ABREGES_FR = [
  "janv.",
  "févr.",
  "mars",
  "avr.",
  "mai",
  "juin",
  "juil.",
  "août",
  "sept.",
  "oct.",
  "nov.",
  "déc.",
] as const;

const TYPES_EMPLACEMENT_CULTIVABLES: readonly TypeEmplacementAdapte[] = [
  "godet",
  "seau",
  "zone de bac",
];

function isTypeCultivable(
  type: TypeEmplacement,
): type is TypeEmplacementAdapte {
  return (TYPES_EMPLACEMENT_CULTIVABLES as readonly string[]).includes(type);
}

export function diffJoursIso(datePrevue: string, dateReelle: string): number {
  const [y1, m1, d1] = datePrevue.split("-").map(Number);
  const [y2, m2, d2] = dateReelle.split("-").map(Number);
  const t1 = Date.UTC(y1!, m1! - 1, d1!);
  const t2 = Date.UTC(y2!, m2! - 1, d2!);
  return Math.round((t2 - t1) / 86_400_000);
}

function formaterMoisAnnee(dateIso: string): { mois: string; annee: string } {
  const annee = dateIso.slice(0, 4);
  const moisIndex = Number(dateIso.slice(5, 7)) - 1;
  const mois = MOIS_ABREGES_FR[moisIndex] ?? dateIso.slice(5, 7);
  return { mois, annee };
}

export function formaterPeriodeSuccession(
  dateDebut: string | null,
  dateFin: string | null,
): string {
  if (!dateDebut && !dateFin) {
    return "dates inconnues";
  }
  if (dateDebut && !dateFin) {
    const d = formaterMoisAnnee(dateDebut);
    return `${d.mois} ${d.annee}–en cours`;
  }
  if (!dateDebut && dateFin) {
    const f = formaterMoisAnnee(dateFin);
    return `?–${f.mois} ${f.annee}`;
  }
  const d = formaterMoisAnnee(dateDebut!);
  const f = formaterMoisAnnee(dateFin!);
  if (d.annee === f.annee) {
    if (d.mois === f.mois) {
      return `${d.mois} ${d.annee}`;
    }
    return `${d.mois}–${f.mois} ${d.annee}`;
  }
  return `${d.mois} ${d.annee}–${f.mois} ${f.annee}`;
}

interface VarieteInfo {
  id: number;
  nom: string;
  cultureId: number;
  cultureNom: string;
  uniteRecolte: UniteRecolte;
}

function construireVarietesMap(dbOrTx: DbOrTx): Map<number, VarieteInfo> {
  const rows = dbOrTx
    .select({
      id: variete.id,
      nom: variete.nom,
      cultureId: culture.id,
      cultureNom: culture.nom,
      uniteRecolte: culture.uniteRecolte,
    })
    .from(variete)
    .innerJoin(culture, eq(variete.cultureId, culture.id))
    .all();

  return new Map(rows.map((r) => [r.id, r]));
}

export function construireEmplacementsMap(
  dbOrTx: DbOrTx,
  emplacementIds?: number[],
): Map<number, EmplacementPlanResume> {
  if (emplacementIds && emplacementIds.length === 0) {
    return new Map();
  }

  const empRows = emplacementIds
    ? dbOrTx
        .select()
        .from(emplacement)
        .where(inArray(emplacement.id, emplacementIds))
        .all()
    : dbOrTx.select().from(emplacement).all();

  const toursMap = new Map(
    dbOrTx
      .select()
      .from(tour)
      .all()
      .map((t) => [t.id, t.numero]),
  );
  const bacsMap = new Map(
    dbOrTx
      .select()
      .from(bac)
      .all()
      .map((b) => [b.id, b.numero]),
  );
  const plateauxMap = new Map(
    dbOrTx
      .select()
      .from(plateauSemis)
      .all()
      .map((p) => [p.id, p.numero]),
  );

  const result = new Map<number, EmplacementPlanResume>();
  for (const row of empRows) {
    const tourNumero = row.tourId ? (toursMap.get(row.tourId) ?? null) : null;
    const bacNumero = row.bacId ? (bacsMap.get(row.bacId) ?? null) : null;
    const plateauNumero = row.plateauId
      ? (plateauxMap.get(row.plateauId) ?? null)
      : null;

    result.set(row.id, {
      id: row.id,
      type: row.type,
      tourId: row.tourId,
      tourNumero,
      bacId: row.bacId,
      bacNumero,
      plateauId: row.plateauId,
      plateauNumero,
      position: row.position,
      nom: row.nom,
      ordre: row.ordre,
      libelle: formaterLibelleEmplacement({
        id: row.id,
        type: row.type,
        tourNumero,
        bacNumero,
        plateauNumero,
        position: row.position,
        nom: row.nom,
      }),
    });
  }

  return result;
}

function comparerEmplacementsNaturel(
  a: EmplacementPlanResume,
  b: EmplacementPlanResume,
): number {
  const ordreType: Record<TypeEmplacement, number> = {
    godet: 1,
    seau: 2,
    "zone de bac": 3,
    alvéole: 4,
  };
  if (ordreType[a.type] !== ordreType[b.type]) {
    return ordreType[a.type] - ordreType[b.type];
  }
  if (a.tourNumero && b.tourNumero && a.tourNumero !== b.tourNumero) {
    return compareNumeroNaturel(a.tourNumero, b.tourNumero);
  }
  if (a.bacNumero && b.bacNumero && a.bacNumero !== b.bacNumero) {
    return compareNumeroNaturel(a.bacNumero, b.bacNumero);
  }
  if (a.ordre !== null && b.ordre !== null && a.ordre !== b.ordre) {
    return a.ordre - b.ordre;
  }
  if (a.position !== null && b.position !== null && a.position !== b.position) {
    return a.position - b.position;
  }
  return a.id - b.id;
}

// ============================================================================
// F-PA-05 — Consulter le calendrier de semis
// ============================================================================

function enrichirPlansSemis(
  dbOrTx: DbOrTx,
  rows: PlanSemisRecord[],
): PlanSemisEnrichi[] {
  if (rows.length === 0) return [];

  const varietesMap = construireVarietesMap(dbOrTx);
  const plateauxMap = new Map(
    dbOrTx
      .select()
      .from(plateauSemis)
      .all()
      .map((p) => [p.id, p.numero]),
  );

  const empIds = Array.from(
    new Set(
      rows
        .map((r) => r.emplacementCibleId)
        .filter((id): id is number => id !== null),
    ),
  );
  const empMap = construireEmplacementsMap(dbOrTx, empIds);

  return rows.map((row) => {
    const vInfo = varietesMap.get(row.varieteId);
    return {
      ...row,
      varieteNom: vInfo?.nom ?? `Variété #${row.varieteId}`,
      cultureId: vInfo?.cultureId ?? 0,
      cultureNom: vInfo?.cultureNom ?? "Culture inconnue",
      plateauCibleNumero: row.plateauCibleId
        ? (plateauxMap.get(row.plateauCibleId) ?? null)
        : null,
      emplacementCible: row.emplacementCibleId
        ? (empMap.get(row.emplacementCibleId) ?? null)
        : null,
    };
  });
}

export function consulterCalendrierSemis(
  dbOrTx: DbOrTx,
  filtresInput: FiltresCalendrierSemisInput = {},
): PlanSemisEnrichi[] {
  const filtres = filtresCalendrierSemisSchema.parse(filtresInput);
  const conditions: SQL[] = [];

  if (filtres.statut !== undefined) {
    conditions.push(eq(planSemis.statut, filtres.statut));
  }
  if (filtres.varieteId !== undefined) {
    conditions.push(eq(planSemis.varieteId, filtres.varieteId));
  }
  if (filtres.mode !== undefined) {
    conditions.push(eq(planSemis.mode, filtres.mode));
  }
  if (filtres.dateDebut !== undefined) {
    conditions.push(gte(planSemis.datePrevue, filtres.dateDebut));
  }
  if (filtres.dateFin !== undefined) {
    conditions.push(lte(planSemis.datePrevue, filtres.dateFin));
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;
  const rows = dbOrTx
    .select()
    .from(planSemis)
    .where(whereClause)
    .orderBy(asc(planSemis.datePrevue), asc(planSemis.id))
    .all();

  return enrichirPlansSemis(dbOrTx, rows);
}

export function obtenirPlanSemis(
  dbOrTx: DbOrTx,
  id: number,
): PlanSemisEnrichi {
  const row = dbOrTx
    .select()
    .from(planSemis)
    .where(eq(planSemis.id, id))
    .get();

  if (!row) {
    throw new NotFoundError(`Plan de semis introuvable (id=${id}).`);
  }

  return enrichirPlansSemis(dbOrTx, [row])[0]!;
}

// ============================================================================
// F-PA-09 — Consulter le plan d'occupation
// ============================================================================

export function enrichirAffectation(
  aff: AffectationOccupationRecord,
  varietesMap: Map<number, VarieteInfo>,
  empMap: Map<number, EmplacementPlanResume>,
): AffectationOccupationEnrichie {
  const vInfo = varietesMap.get(aff.varieteId);
  const emp = empMap.get(aff.emplacementId) ?? {
    id: aff.emplacementId,
    type: "godet" as TypeEmplacement,
    tourId: null,
    tourNumero: null,
    bacId: null,
    bacNumero: null,
    plateauId: null,
    plateauNumero: null,
    position: null,
    nom: null,
    ordre: null,
    libelle: `Emplacement #${aff.emplacementId}`,
  };

  return {
    ...aff,
    varieteNom: vInfo?.nom ?? `Variété #${aff.varieteId}`,
    cultureId: vInfo?.cultureId ?? 0,
    cultureNom: vInfo?.cultureNom ?? "Culture inconnue",
    emplacement: emp,
    emplacementLibelle: emp.libelle,
  };
}

function enrichirPlansOccupation(
  dbOrTx: DbOrTx,
  plans: PlanOccupationRecord[],
): PlanOccupationDetail[] {
  if (plans.length === 0) return [];

  const planIds = plans.map((p) => p.id);
  const instructionsRows = dbOrTx
    .select()
    .from(instructionOccupation)
    .where(inArray(instructionOccupation.planOccupationId, planIds))
    .orderBy(asc(instructionOccupation.dateDebut), asc(instructionOccupation.id))
    .all();

  const affectationsRows = dbOrTx
    .select()
    .from(affectationOccupation)
    .where(inArray(affectationOccupation.planOccupationId, planIds))
    .orderBy(
      asc(affectationOccupation.dateDebut),
      asc(affectationOccupation.emplacementId),
      asc(affectationOccupation.id),
    )
    .all();

  const varietesMap = construireVarietesMap(dbOrTx);
  const empIds = Array.from(
    new Set([
      ...instructionsRows
        .map((i) => i.emplacementImposeId)
        .filter((id): id is number => id !== null),
      ...affectationsRows.map((a) => a.emplacementId),
    ]),
  );
  const empMap = construireEmplacementsMap(dbOrTx, empIds);

  const instructionsByPlan = new Map<number, InstructionOccupationEnrichie[]>();
  for (const instr of instructionsRows) {
    const vInfo = varietesMap.get(instr.varieteId);
    const enriched: InstructionOccupationEnrichie = {
      ...instr,
      varieteNom: vInfo?.nom ?? `Variété #${instr.varieteId}`,
      cultureId: vInfo?.cultureId ?? 0,
      cultureNom: vInfo?.cultureNom ?? "Culture inconnue",
      emplacementImpose: instr.emplacementImposeId
        ? (empMap.get(instr.emplacementImposeId) ?? null)
        : null,
    };
    const list = instructionsByPlan.get(instr.planOccupationId) ?? [];
    list.push(enriched);
    instructionsByPlan.set(instr.planOccupationId, list);
  }

  const affectationsByPlan = new Map<number, AffectationOccupationEnrichie[]>();
  for (const aff of affectationsRows) {
    const enriched = enrichirAffectation(aff, varietesMap, empMap);
    const list = affectationsByPlan.get(aff.planOccupationId) ?? [];
    list.push(enriched);
    affectationsByPlan.set(aff.planOccupationId, list);
  }

  return plans.map((plan) => ({
    ...plan,
    instructions: instructionsByPlan.get(plan.id) ?? [],
    affectations: affectationsByPlan.get(plan.id) ?? [],
  }));
}

export function listerPlansOccupation(
  dbOrTx: DbOrTx,
  filtresInput: FiltresPlansOccupationInput = {},
): PlanOccupationDetail[] {
  const filtres = filtresPlansOccupationSchema.parse(filtresInput);

  const whereClause =
    filtres.statutValidation !== undefined
      ? eq(planOccupation.statutValidation, filtres.statutValidation)
      : undefined;

  const plans = dbOrTx
    .select()
    .from(planOccupation)
    .where(whereClause)
    .orderBy(desc(planOccupation.dateCreation), desc(planOccupation.id))
    .all();

  return enrichirPlansOccupation(dbOrTx, plans);
}

export function obtenirPlanOccupation(
  dbOrTx: DbOrTx,
  id: number,
): PlanOccupationDetail {
  const plan = dbOrTx
    .select()
    .from(planOccupation)
    .where(eq(planOccupation.id, id))
    .get();

  if (!plan) {
    throw new NotFoundError(`Plan d'occupation introuvable (id=${id}).`);
  }

  return enrichirPlansOccupation(dbOrTx, [plan])[0]!;
}

// ============================================================================
// Reconstruction de l'historique d'occupation par emplacement (F-PA-06 & F-PA-11)
// ============================================================================

function reconstruireOccupationsParEmplacement(
  dbOrTx: DbOrTx,
  empMap: Map<number, EmplacementPlanResume>,
  varietesMap: Map<number, VarieteInfo>,
): Map<number, EtapeSuccession[]> {
  const etapesByEmp = new Map<number, EtapeSuccession[]>();

  const ajouterEtape = (emplacementId: number, etape: EtapeSuccession) => {
    const emp = empMap.get(emplacementId);
    if (!emp || !isTypeCultivable(emp.type)) return;
    const list = etapesByEmp.get(emplacementId) ?? [];
    list.push(etape);
    etapesByEmp.set(emplacementId, list);
  };

  // 1. Plants individuels + mouvements + historique d'état
  const plantsRows = dbOrTx.select().from(plant).all();
  const mouvementsRows = dbOrTx
    .select()
    .from(mouvement)
    .orderBy(asc(mouvement.date), asc(mouvement.id))
    .all();
  const histPlantRows = dbOrTx
    .select()
    .from(historiqueEtatPlant)
    .orderBy(
      asc(historiqueEtatPlant.date),
      asc(historiqueEtatPlant.ordre),
      asc(historiqueEtatPlant.id),
    )
    .all();

  const mouvementsByPlant = new Map<number, (typeof mouvementsRows)[number][]>();
  for (const m of mouvementsRows) {
    const list = mouvementsByPlant.get(m.plantId) ?? [];
    list.push(m);
    mouvementsByPlant.set(m.plantId, list);
  }

  const premiereDateHistByPlant = new Map<number, string>();
  for (const h of histPlantRows) {
    if (!premiereDateHistByPlant.has(h.plantId)) {
      premiereDateHistByPlant.set(h.plantId, h.date);
    }
  }

  for (const p of plantsRows) {
    const vInfo = varietesMap.get(p.varieteId);
    const varieteNom = vInfo?.nom ?? `Variété #${p.varieteId}`;
    const cultureId = vInfo?.cultureId ?? 0;
    const cultureNom = vInfo?.cultureNom ?? "Culture inconnue";

    const dateInitiale =
      p.dateAchat ?? p.dateSemis ?? premiereDateHistByPlant.get(p.id) ?? null;
    const dateFinFinale = p.etat === "arraché" ? p.dateArrachage : null;

    const mvts = mouvementsByPlant.get(p.id) ?? [];

    if (mvts.length === 0) {
      ajouterEtape(p.emplacementId, {
        source: "plant",
        sourceId: p.id,
        varieteId: p.varieteId,
        varieteNom,
        cultureId,
        cultureNom,
        dateDebut: dateInitiale,
        dateFin: dateFinFinale,
        enCours: dateFinFinale === null && p.etat !== "arraché",
        etat: p.etat,
      });
    } else {
      // Avant le premier mouvement : emplacement d'origine (capturé si cultivable)
      const premierMvt = mvts[0]!;
      ajouterEtape(premierMvt.emplacementOrigineId, {
        source: "plant",
        sourceId: p.id,
        varieteId: p.varieteId,
        varieteNom,
        cultureId,
        cultureNom,
        dateDebut: dateInitiale,
        dateFin: premierMvt.date,
        enCours: false,
        etat: p.etat,
      });

      // Intervalles entre mouvements successifs
      for (let i = 0; i < mvts.length; i++) {
        const courant = mvts[i]!;
        const suivant = mvts[i + 1];
        const estDernier = suivant === undefined;
        const dateFinSegment = estDernier ? dateFinFinale : suivant.date;

        ajouterEtape(courant.emplacementDestinationId, {
          source: "plant",
          sourceId: p.id,
          varieteId: p.varieteId,
          varieteNom,
          cultureId,
          cultureNom,
          dateDebut: courant.date,
          dateFin: dateFinSegment,
          enCours: estDernier && dateFinFinale === null && p.etat !== "arraché",
          etat: p.etat,
        });
      }

      // Cas défensif si emplacementId courant diffère de la dernière destination
      const dernierMvt = mvts[mvts.length - 1]!;
      if (p.emplacementId !== dernierMvt.emplacementDestinationId) {
        ajouterEtape(p.emplacementId, {
          source: "plant",
          sourceId: p.id,
          varieteId: p.varieteId,
          varieteNom,
          cultureId,
          cultureNom,
          dateDebut: dernierMvt.date,
          dateFin: dateFinFinale,
          enCours: dateFinFinale === null && p.etat !== "arraché",
          etat: p.etat,
        });
      }
    }
  }

  // 2. Groupes de plants (semis direct)
  const groupesRows = dbOrTx.select().from(groupePlants).all();
  for (const g of groupesRows) {
    const vInfo = varietesMap.get(g.varieteId);
    const varieteNom = vInfo?.nom ?? `Variété #${g.varieteId}`;
    const cultureId = vInfo?.cultureId ?? 0;
    const cultureNom = vInfo?.cultureNom ?? "Culture inconnue";
    const dateFin = g.etat === "arraché" ? g.dateArrachage : null;

    ajouterEtape(g.emplacementId, {
      source: "groupe",
      sourceId: g.id,
      varieteId: g.varieteId,
      varieteNom,
      cultureId,
      cultureNom,
      dateDebut: g.dateSemis,
      dateFin,
      enCours: dateFin === null && g.etat !== "arraché",
      etat: g.etat,
    });
  }

  // Tri chronologique par emplacement
  for (const list of etapesByEmp.values()) {
    list.sort((a, b) => {
      const da = a.dateDebut ?? "9999-12-31";
      const db = b.dateDebut ?? "9999-12-31";
      if (da !== db) return da.localeCompare(db);
      const fa = a.dateFin ?? "9999-12-31";
      const fb = b.dateFin ?? "9999-12-31";
      if (fa !== fb) return fa.localeCompare(fb);
      return a.sourceId - b.sourceId;
    });
  }

  return etapesByEmp;
}

// ============================================================================
// F-PA-06 — Consulter la succession des cultures (vue dérivée)
// ============================================================================

export function consulterSuccessionCultures(
  dbOrTx: DbOrTx,
  filtresInput: FiltresSuccessionsInput = {},
): SuccessionCulturesEmplacement[] {
  const filtres = filtresSuccessionsSchema.parse(filtresInput);

  const empMap = construireEmplacementsMap(dbOrTx);
  const varietesMap = construireVarietesMap(dbOrTx);
  const etapesByEmp = reconstruireOccupationsParEmplacement(
    dbOrTx,
    empMap,
    varietesMap,
  );

  const emplacementsCultivables = Array.from(empMap.values())
    .filter((emp) => isTypeCultivable(emp.type))
    .filter((emp) => {
      if (
        filtres.emplacementId !== undefined &&
        emp.id !== filtres.emplacementId
      ) {
        return false;
      }
      if (filtres.type !== undefined && emp.type !== filtres.type) {
        return false;
      }
      if (filtres.tourId !== undefined && emp.tourId !== filtres.tourId) {
        return false;
      }
      if (filtres.bacId !== undefined && emp.bacId !== filtres.bacId) {
        return false;
      }
      return true;
    })
    .sort(comparerEmplacementsNaturel);

  const result: SuccessionCulturesEmplacement[] = [];
  for (const emp of emplacementsCultivables) {
    const etapes = etapesByEmp.get(emp.id) ?? [];
    if (!filtres.inclureVides && etapes.length === 0) {
      continue;
    }

    const enchainement = etapes
      .map(
        (e) =>
          `${e.cultureNom} — ${e.varieteNom} (${formaterPeriodeSuccession(e.dateDebut, e.dateFin)})`,
      )
      .join(" → ");

    result.push({
      emplacement: emp,
      etapes,
      enchainement,
      nombreCultures: etapes.length,
    });
  }

  return result;
}

// ============================================================================
// F-PA-11 — Suivre les écarts planifié / réel
// ============================================================================

interface LotSemisPlateauReel {
  cle: string;
  varieteId: number;
  plateauOrigineId: number | null;
  dateSemis: string;
  plantIds: number[];
  dateReelleGermination: string | null;
  dateReelleRecolte: string | null;
}

function periodesSeChevauchent(
  debutA: string,
  finA: string,
  debutB: string,
  finB: string,
): boolean {
  return debutA <= finB && finA >= debutB;
}

export function suivreEcartsPlanifieReel(
  dbOrTx: DbOrTx,
  filtresInput: FiltresEcartsInput = {},
): SuiviEcartsResultat {
  const filtres = filtresEcartsSchema.parse(filtresInput);

  const varietesMap = construireVarietesMap(dbOrTx);
  const empMap = construireEmplacementsMap(dbOrTx);
  const plateauxMap = new Map(
    dbOrTx
      .select()
      .from(plateauSemis)
      .all()
      .map((p) => [p.id, p.numero]),
  );

  // Données communes : récoltes, historiques d'état, mouvements, plants, groupes
  const recoltesRows = dbOrTx.select().from(recolte).all();
  const recoltesByPlant = new Map<number, (typeof recoltesRows)[number][]>();
  const recoltesByGroupe = new Map<number, (typeof recoltesRows)[number][]>();
  for (const r of recoltesRows) {
    if (r.plantId !== null) {
      const list = recoltesByPlant.get(r.plantId) ?? [];
      list.push(r);
      recoltesByPlant.set(r.plantId, list);
    }
    if (r.groupeId !== null) {
      const list = recoltesByGroupe.get(r.groupeId) ?? [];
      list.push(r);
      recoltesByGroupe.set(r.groupeId, list);
    }
  }

  const histPlantRows = dbOrTx
    .select()
    .from(historiqueEtatPlant)
    .orderBy(asc(historiqueEtatPlant.date), asc(historiqueEtatPlant.ordre))
    .all();
  const dateGermByPlant = new Map<number, string>();
  for (const h of histPlantRows) {
    if (h.etat === "germé" && !dateGermByPlant.has(h.plantId)) {
      dateGermByPlant.set(h.plantId, h.date);
    }
  }

  const histGroupeRows = dbOrTx
    .select()
    .from(historiqueEtatGroupe)
    .orderBy(asc(historiqueEtatGroupe.date), asc(historiqueEtatGroupe.ordre))
    .all();
  const dateGermByGroupe = new Map<number, string>();
  for (const h of histGroupeRows) {
    if (h.etat === "germé" && !dateGermByGroupe.has(h.groupeId)) {
      dateGermByGroupe.set(h.groupeId, h.date);
    }
  }

  // --------------------------------------------------------------------------
  // Partie 1 : Plan de semis vs semis / plants réels
  // --------------------------------------------------------------------------
  const planSemisConditions: SQL[] = [];
  if (filtres.varieteId !== undefined) {
    planSemisConditions.push(eq(planSemis.varieteId, filtres.varieteId));
  }
  if (filtres.dateDebut !== undefined) {
    planSemisConditions.push(gte(planSemis.datePrevue, filtres.dateDebut));
  }
  if (filtres.dateFin !== undefined) {
    planSemisConditions.push(lte(planSemis.datePrevue, filtres.dateFin));
  }

  const plansSemisRows = dbOrTx
    .select()
    .from(planSemis)
    .where(
      planSemisConditions.length > 0 ? and(...planSemisConditions) : undefined,
    )
    .orderBy(asc(planSemis.datePrevue), asc(planSemis.id))
    .all();

  const plantsSemisRows = dbOrTx
    .select()
    .from(plant)
    .where(eq(plant.origine, "semis"))
    .all();
  const mouvementsRows = dbOrTx
    .select()
    .from(mouvement)
    .orderBy(asc(mouvement.date), asc(mouvement.id))
    .all();

  const premierMouvementByPlant = new Map<
    number,
    (typeof mouvementsRows)[number]
  >();
  for (const m of mouvementsRows) {
    if (!premierMouvementByPlant.has(m.plantId)) {
      premierMouvementByPlant.set(m.plantId, m);
    }
  }

  // Grouper les plants issus de semis en lots réels (varieteId, plateauOrigineId, dateSemis)
  const lotsReelsMap = new Map<string, LotSemisPlateauReel>();
  for (const p of plantsSemisRows) {
    if (!p.dateSemis) continue;
    const premierMvt = premierMouvementByPlant.get(p.id);
    const empOrigineId = premierMvt
      ? premierMvt.emplacementOrigineId
      : p.emplacementId;
    const empOrigine = empMap.get(empOrigineId);
    const plateauOrigineId = empOrigine?.plateauId ?? null;
    const cle = `${p.varieteId}:${plateauOrigineId ?? "none"}:${p.dateSemis}`;

    let lot = lotsReelsMap.get(cle);
    if (!lot) {
      lot = {
        cle,
        varieteId: p.varieteId,
        plateauOrigineId,
        dateSemis: p.dateSemis,
        plantIds: [],
        dateReelleGermination: null,
        dateReelleRecolte: null,
      };
      lotsReelsMap.set(cle, lot);
    }
    lot.plantIds.push(p.id);

    const dg = dateGermByPlant.get(p.id);
    if (
      dg &&
      (lot.dateReelleGermination === null || dg < lot.dateReelleGermination)
    ) {
      lot.dateReelleGermination = dg;
    }

    const recs = recoltesByPlant.get(p.id) ?? [];
    for (const r of recs) {
      if (
        lot.dateReelleRecolte === null ||
        r.date < lot.dateReelleRecolte
      ) {
        lot.dateReelleRecolte = r.date;
      }
    }
  }
  const tousLotsPlateauReels = Array.from(lotsReelsMap.values());
  const groupesReels = dbOrTx.select().from(groupePlants).all();

  const lotsPlateauUtilises = new Set<string>();
  const groupesUtilises = new Set<number>();

  const ecartsSemis: EcartPlanSemis[] = plansSemisRows.map((ps) => {
    const vInfo = varietesMap.get(ps.varieteId);
    const varieteNom = vInfo?.nom ?? `Variété #${ps.varieteId}`;
    const cultureId = vInfo?.cultureId ?? 0;
    const cultureNom = vInfo?.cultureNom ?? "Culture inconnue";
    const plateauCibleNumero = ps.plateauCibleId
      ? (plateauxMap.get(ps.plateauCibleId) ?? null)
      : null;
    const emplacementCible = ps.emplacementCibleId
      ? (empMap.get(ps.emplacementCibleId) ?? null)
      : null;

    if (ps.mode === "plateau") {
      const candidatsVariete = tousLotsPlateauReels.filter(
        (l) => l.varieteId === ps.varieteId && !lotsPlateauUtilises.has(l.cle),
      );
      const candidatsPlateau = candidatsVariete.filter(
        (l) => l.plateauOrigineId === ps.plateauCibleId,
      );
      const pool =
        candidatsPlateau.length > 0 ? candidatsPlateau : candidatsVariete;

      let meilleur: LotSemisPlateauReel | null = null;
      let meilleurDelta = Number.POSITIVE_INFINITY;
      for (const candidat of pool) {
        const delta = Math.abs(diffJoursIso(ps.datePrevue, candidat.dateSemis));
        if (delta < meilleurDelta) {
          meilleurDelta = delta;
          meilleur = candidat;
        }
      }

      if (meilleur) {
        lotsPlateauUtilises.add(meilleur.cle);
      }

      const dateReelle = meilleur?.dateSemis ?? null;
      const quantiteReelle = meilleur?.plantIds.length ?? 0;
      const dateReelleGerm = meilleur?.dateReelleGermination ?? null;
      const dateReelleRec = meilleur?.dateReelleRecolte ?? null;

      return {
        planSemisId: ps.id,
        varieteId: ps.varieteId,
        varieteNom,
        cultureId,
        cultureNom,
        mode: ps.mode,
        statut: ps.statut,
        plateauCibleId: ps.plateauCibleId,
        plateauCibleNumero,
        emplacementCible,
        datePrevue: ps.datePrevue,
        dateReelle,
        ecartJoursSemis:
          dateReelle !== null ? diffJoursIso(ps.datePrevue, dateReelle) : null,
        quantitePrevue: ps.quantite,
        quantiteReelle,
        ecartQuantite: quantiteReelle - ps.quantite,
        cibleConforme:
          meilleur !== null
            ? meilleur.plateauOrigineId === ps.plateauCibleId
            : null,
        dateCibleGermination: ps.dateCibleGermination,
        dateReelleGermination: dateReelleGerm,
        ecartJoursGermination:
          ps.dateCibleGermination && dateReelleGerm
            ? diffJoursIso(ps.dateCibleGermination, dateReelleGerm)
            : null,
        dateCibleRecolte: ps.dateCibleRecolte,
        dateReelleRecolte: dateReelleRec,
        ecartJoursRecolte:
          ps.dateCibleRecolte && dateReelleRec
            ? diffJoursIso(ps.dateCibleRecolte, dateReelleRec)
            : null,
      };
    }

    // Mode direct -> groupe_plants
    const candidatsVariete = groupesReels.filter(
      (g) => g.varieteId === ps.varieteId && !groupesUtilises.has(g.id),
    );
    const candidatsEmplacement = candidatsVariete.filter(
      (g) => g.emplacementId === ps.emplacementCibleId,
    );
    const pool =
      candidatsEmplacement.length > 0 ? candidatsEmplacement : candidatsVariete;

    let meilleurGroupe: (typeof groupesReels)[number] | null = null;
    let meilleurDelta = Number.POSITIVE_INFINITY;
    for (const g of pool) {
      const delta = Math.abs(diffJoursIso(ps.datePrevue, g.dateSemis));
      if (delta < meilleurDelta) {
        meilleurDelta = delta;
        meilleurGroupe = g;
      }
    }

    if (meilleurGroupe) {
      groupesUtilises.add(meilleurGroupe.id);
    }

    const dateReelle = meilleurGroupe?.dateSemis ?? null;
    const quantiteReelle = meilleurGroupe?.nombreGraines ?? 0;
    const dateReelleGerm = meilleurGroupe
      ? (dateGermByGroupe.get(meilleurGroupe.id) ?? null)
      : null;

    let dateReelleRec: string | null = null;
    if (meilleurGroupe) {
      for (const r of recoltesByGroupe.get(meilleurGroupe.id) ?? []) {
        if (dateReelleRec === null || r.date < dateReelleRec) {
          dateReelleRec = r.date;
        }
      }
    }

    return {
      planSemisId: ps.id,
      varieteId: ps.varieteId,
      varieteNom,
      cultureId,
      cultureNom,
      mode: ps.mode,
      statut: ps.statut,
      plateauCibleId: ps.plateauCibleId,
      plateauCibleNumero,
      emplacementCible,
      datePrevue: ps.datePrevue,
      dateReelle,
      ecartJoursSemis:
        dateReelle !== null ? diffJoursIso(ps.datePrevue, dateReelle) : null,
      quantitePrevue: ps.quantite,
      quantiteReelle,
      ecartQuantite: quantiteReelle - ps.quantite,
      cibleConforme:
        meilleurGroupe !== null
          ? meilleurGroupe.emplacementId === ps.emplacementCibleId
          : null,
      dateCibleGermination: ps.dateCibleGermination,
      dateReelleGermination: dateReelleGerm,
      ecartJoursGermination:
        ps.dateCibleGermination && dateReelleGerm
          ? diffJoursIso(ps.dateCibleGermination, dateReelleGerm)
          : null,
      dateCibleRecolte: ps.dateCibleRecolte,
      dateReelleRecolte: dateReelleRec,
      ecartJoursRecolte:
        ps.dateCibleRecolte && dateReelleRec
          ? diffJoursIso(ps.dateCibleRecolte, dateReelleRec)
          : null,
    };
  });

  // --------------------------------------------------------------------------
  // Partie 2 : Affectations du dernier plan d'occupation validé vs occupation réelle + récoltes
  // --------------------------------------------------------------------------
  let planRef: PlanOccupationRecord | undefined;
  if (filtres.planOccupationId !== undefined) {
    planRef = dbOrTx
      .select()
      .from(planOccupation)
      .where(eq(planOccupation.id, filtres.planOccupationId))
      .get();
    if (!planRef) {
      throw new NotFoundError(
        `Plan d'occupation introuvable (id=${filtres.planOccupationId}).`,
      );
    }
  } else {
    planRef = dbOrTx
      .select()
      .from(planOccupation)
      .where(eq(planOccupation.statutValidation, "validé"))
      .orderBy(desc(planOccupation.dateValidation), desc(planOccupation.id))
      .limit(1)
      .get();
  }

  const ecartsOccupation: EcartAffectationOccupation[] = [];

  if (planRef) {
    const affectationsRows = dbOrTx
      .select()
      .from(affectationOccupation)
      .where(eq(affectationOccupation.planOccupationId, planRef.id))
      .orderBy(
        asc(affectationOccupation.dateDebut),
        asc(affectationOccupation.emplacementId),
        asc(affectationOccupation.id),
      )
      .all();

    const occupationsByEmp = reconstruireOccupationsParEmplacement(
      dbOrTx,
      empMap,
      varietesMap,
    );

    for (const aff of affectationsRows) {
      if (
        filtres.varieteId !== undefined &&
        aff.varieteId !== filtres.varieteId
      ) {
        continue;
      }
      if (
        filtres.dateDebut !== undefined &&
        aff.dateFin < filtres.dateDebut
      ) {
        continue;
      }
      if (filtres.dateFin !== undefined && aff.dateDebut > filtres.dateFin) {
        continue;
      }

      const vInfo = varietesMap.get(aff.varieteId);
      const varieteNom = vInfo?.nom ?? `Variété #${aff.varieteId}`;
      const cultureId = vInfo?.cultureId ?? 0;
      const cultureNom = vInfo?.cultureNom ?? "Culture inconnue";
      const uniteRecolte: UniteRecolte = vInfo?.uniteRecolte ?? "g";
      const emp = empMap.get(aff.emplacementId) ?? {
        id: aff.emplacementId,
        type: "godet" as TypeEmplacement,
        tourId: null,
        tourNumero: null,
        bacId: null,
        bacNumero: null,
        plateauId: null,
        plateauNumero: null,
        position: null,
        nom: null,
        ordre: null,
        libelle: `Emplacement #${aff.emplacementId}`,
      };

      const toutesOccupationsEmp = occupationsByEmp.get(aff.emplacementId) ?? [];
      const occupationsChevauchantes = toutesOccupationsEmp.filter((etape) =>
        periodesSeChevauchent(
          etape.dateDebut ?? "0000-01-01",
          etape.dateFin ?? "9999-12-31",
          aff.dateDebut,
          aff.dateFin,
        ),
      );

      const occupationsMemeVariete = occupationsChevauchantes.filter(
        (etape) => etape.varieteId === aff.varieteId,
      );

      const occupe = occupationsChevauchantes.length > 0;
      const varieteConforme = occupationsMemeVariete.length > 0;
      const statutConformite: EcartAffectationOccupation["statutConformite"] =
        varieteConforme
          ? "conforme"
          : occupe
            ? "variete_differente"
            : "non_occupe";

      const occupationsReference = varieteConforme
        ? occupationsMemeVariete
        : occupationsChevauchantes;

      let dateDebutReelle: string | null = null;
      let dateFinReelle: string | null = null;
      const toutesTerminees =
        occupationsReference.length > 0 &&
        occupationsReference.every((e) => e.dateFin !== null);

      for (const etape of occupationsReference) {
        if (
          etape.dateDebut &&
          (dateDebutReelle === null || etape.dateDebut < dateDebutReelle)
        ) {
          dateDebutReelle = etape.dateDebut;
        }
        if (
          toutesTerminees &&
          etape.dateFin &&
          (dateFinReelle === null || etape.dateFin > dateFinReelle)
        ) {
          dateFinReelle = etape.dateFin;
        }
      }

      // Agréger les récoltes enregistrées pour les plants/groupes correspondants
      const recoltesAssociees: (typeof recoltesRows)[number][] = [];
      const plantIdsVus = new Set<number>();
      const groupeIdsVus = new Set<number>();
      for (const etape of occupationsReference) {
        if (etape.source === "plant" && !plantIdsVus.has(etape.sourceId)) {
          plantIdsVus.add(etape.sourceId);
          recoltesAssociees.push(...(recoltesByPlant.get(etape.sourceId) ?? []));
        } else if (
          etape.source === "groupe" &&
          !groupeIdsVus.has(etape.sourceId)
        ) {
          groupeIdsVus.add(etape.sourceId);
          recoltesAssociees.push(
            ...(recoltesByGroupe.get(etape.sourceId) ?? []),
          );
        }
      }

      let quantiteTotale = 0;
      let premiereDate: string | null = null;
      let derniereDate: string | null = null;
      for (const r of recoltesAssociees) {
        quantiteTotale += r.quantite;
        if (premiereDate === null || r.date < premiereDate) {
          premiereDate = r.date;
        }
        if (derniereDate === null || r.date > derniereDate) {
          derniereDate = r.date;
        }
      }

      ecartsOccupation.push({
        affectationId: aff.id,
        planOccupationId: aff.planOccupationId,
        varieteId: aff.varieteId,
        varieteNom,
        cultureId,
        cultureNom,
        emplacement: emp,
        dateDebutPrevue: aff.dateDebut,
        dateFinPrevue: aff.dateFin,
        occupe,
        varieteConforme,
        statutConformite,
        dateDebutReelle,
        dateFinReelle,
        ecartJoursDebut:
          dateDebutReelle !== null
            ? diffJoursIso(aff.dateDebut, dateDebutReelle)
            : null,
        ecartJoursFin:
          dateFinReelle !== null
            ? diffJoursIso(aff.dateFin, dateFinReelle)
            : null,
        occupationsReelles: occupationsChevauchantes,
        recoltes: {
          nombreRecoltes: recoltesAssociees.length,
          quantiteTotale,
          uniteRecolte,
          premiereDate,
          derniereDate,
        },
      });
    }
  }

  // Synthèse globale
  const ecartsJoursValides = ecartsSemis
    .map((e) => e.ecartJoursSemis)
    .filter((v): v is number => v !== null);
  const ecartMoyenJoursSemis =
    ecartsJoursValides.length > 0
      ? Math.round(
          (ecartsJoursValides.reduce((acc, n) => acc + n, 0) /
            ecartsJoursValides.length) *
            10,
        ) / 10
      : null;

  return {
    ecartsSemis,
    planOccupationReference: planRef
      ? {
          id: planRef.id,
          dateCreation: planRef.dateCreation,
          statutValidation: planRef.statutValidation,
          dateValidation: planRef.dateValidation,
        }
      : null,
    ecartsOccupation,
    synthese: {
      totalPlansSemis: ecartsSemis.length,
      plansSemisRealises: ecartsSemis.filter((e) => e.statut === "réalisé")
        .length,
      plansSemisAvecReel: ecartsSemis.filter((e) => e.dateReelle !== null)
        .length,
      ecartMoyenJoursSemis,
      totalAffectations: ecartsOccupation.length,
      affectationsConformes: ecartsOccupation.filter(
        (e) => e.statutConformite === "conforme",
      ).length,
      affectationsVarieteDifferente: ecartsOccupation.filter(
        (e) => e.statutConformite === "variete_differente",
      ).length,
      affectationsNonOccupees: ecartsOccupation.filter(
        (e) => e.statutConformite === "non_occupe",
      ).length,
      totalRecoltesEnregistrees: ecartsOccupation.reduce(
        (acc, e) => acc + e.recoltes.nombreRecoltes,
        0,
      ),
    },
  };
}
