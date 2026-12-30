import { and, asc, desc, eq, inArray, ne, type SQL } from "drizzle-orm";
import {
  affectationOccupation,
  bac,
  culture,
  emplacement,
  fournisseur,
  groupePlants,
  historiqueEtatGroupe,
  historiqueEtatPlant,
  mouvement,
  planOccupation,
  plant,
  plateauSemis,
  tour,
  variete,
} from "@/db/schema";
import type {
  EtatPlant,
  TypeEmplacement,
  UniteRecolte,
} from "@/db/schema/00-enums";
import type { DbOrTx } from "@/modules/emplacements";
import { STRUCTURE_MYFARM_PASSION } from "@/shared/domain/constants";
import { NotFoundError } from "@/shared/errors";
import {
  filtrerGroupesSchema,
  filtrerPlantsSchema,
  type FiltrerGroupesInput,
  type FiltrerPlantsInput,
} from "./schemas";
import {
  transitionsAutoriseesGroupe,
  transitionsAutoriseesPlant,
} from "./transitions";

export type PlantRecord = typeof plant.$inferSelect;
export type HistoriqueEtatPlantRecord = typeof historiqueEtatPlant.$inferSelect;
export type GroupePlantsRecord = typeof groupePlants.$inferSelect;
export type HistoriqueEtatGroupeRecord =
  typeof historiqueEtatGroupe.$inferSelect;
export type MouvementRecord = typeof mouvement.$inferSelect;

export interface EmplacementResume {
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

export interface MouvementEnrichi extends MouvementRecord {
  emplacementOrigineLibelle: string;
  emplacementDestinationLibelle: string;
}

export interface PlantEnrichi extends PlantRecord {
  varieteNom: string;
  cultureId: number;
  cultureNom: string;
  uniteRecolte: UniteRecolte;
  fournisseurNom: string | null;
  emplacement: EmplacementResume;
  historique: HistoriqueEtatPlantRecord[];
  mouvements: MouvementEnrichi[];
  transitionsAutorisees: readonly EtatPlant[];
}

export interface GroupeEnrichi extends GroupePlantsRecord {
  varieteNom: string;
  cultureId: number;
  cultureNom: string;
  uniteRecolte: UniteRecolte;
  emplacement: EmplacementResume;
  historique: HistoriqueEtatGroupeRecord[];
  transitionsAutorisees: readonly EtatPlant[];
}

export interface SuggestionEmplacementRepiquageItem {
  affectationId: number;
  planOccupationId: number;
  emplacement: EmplacementResume;
  dateDebut: string;
  dateFin: string;
  justification: string | null;
  disponible: boolean;
  nbPlantsActifs: number;
  nbGroupesActifs: number;
}

export interface SuggestionEmplacementRepiquageResult {
  varieteId: number;
  planOccupationId: number | null;
  suggestions: SuggestionEmplacementRepiquageItem[];
  emplacementRecommande: SuggestionEmplacementRepiquageItem | null;
}

export function formaterLibelleEmplacement(emp: {
  id: number;
  type: TypeEmplacement;
  tourNumero: string | null;
  bacNumero: string | null;
  plateauNumero: string | null;
  position: number | null;
  nom: string | null;
}): string {
  if (emp.type === "godet") {
    const prefix = emp.tourNumero ?? "Tour";
    return `${prefix} · G${emp.position ?? "?"}`;
  }
  if (emp.type === "seau") {
    if (emp.tourNumero && emp.nom) return `${emp.tourNumero} · ${emp.nom}`;
    return emp.nom ?? emp.tourNumero ?? `Seau #${emp.id}`;
  }
  if (emp.type === "alvéole") {
    const prefix = emp.plateauNumero ?? "Plateau";
    return `${prefix} · A${emp.position ?? "?"}`;
  }
  // zone de bac
  const prefix = emp.bacNumero ?? "Bac";
  return emp.nom ? `${prefix} · ${emp.nom}` : `${prefix} · Zone #${emp.id}`;
}

function construireEmplacementsMap(
  dbOrTx: DbOrTx,
  emplacementIds?: number[],
): Map<number, EmplacementResume> {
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

  const map = new Map<number, EmplacementResume>();
  for (const row of empRows) {
    const tourNumero = row.tourId ? (toursMap.get(row.tourId) ?? null) : null;
    const bacNumero = row.bacId ? (bacsMap.get(row.bacId) ?? null) : null;
    const plateauNumero = row.plateauId
      ? (plateauxMap.get(row.plateauId) ?? null)
      : null;

    map.set(row.id, {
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
  return map;
}

// ============================================================================
// F-PL-10 — Consultation des plants
// ============================================================================

export function listerPlants(
  dbOrTx: DbOrTx,
  filtresInput?: FiltrerPlantsInput,
): PlantEnrichi[] {
  const filtres = filtresInput ? filtrerPlantsSchema.parse(filtresInput) : {};

  const conditions: SQL[] = [];
  if (filtres.etat) conditions.push(eq(plant.etat, filtres.etat));
  if (filtres.actifsUniquement) conditions.push(ne(plant.etat, "arraché"));
  if (filtres.varieteId) conditions.push(eq(plant.varieteId, filtres.varieteId));
  if (filtres.cultureId) conditions.push(eq(variete.cultureId, filtres.cultureId));
  if (filtres.emplacementId) {
    conditions.push(eq(plant.emplacementId, filtres.emplacementId));
  }
  if (filtres.plateauId) {
    conditions.push(eq(emplacement.plateauId, filtres.plateauId));
  }
  if (filtres.tourId) {
    conditions.push(eq(emplacement.tourId, filtres.tourId));
  }
  if (filtres.bacId) {
    conditions.push(eq(emplacement.bacId, filtres.bacId));
  }
  if (filtres.origine) {
    conditions.push(eq(plant.origine, filtres.origine));
  }
  if (filtres.productionGraines !== undefined) {
    conditions.push(eq(plant.productionGraines, filtres.productionGraines));
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const rows = dbOrTx
    .select({
      plant,
      varieteNom: variete.nom,
      cultureId: culture.id,
      cultureNom: culture.nom,
      uniteRecolte: culture.uniteRecolte,
      fournisseurNom: fournisseur.nom,
    })
    .from(plant)
    .innerJoin(variete, eq(plant.varieteId, variete.id))
    .innerJoin(culture, eq(variete.cultureId, culture.id))
    .innerJoin(emplacement, eq(plant.emplacementId, emplacement.id))
    .leftJoin(fournisseur, eq(plant.fournisseurId, fournisseur.id))
    .where(whereClause)
    .orderBy(desc(plant.id))
    .all();

  if (rows.length === 0) {
    return [];
  }

  const plantIds = rows.map((r) => r.plant.id);

  const histRows = dbOrTx
    .select()
    .from(historiqueEtatPlant)
    .where(inArray(historiqueEtatPlant.plantId, plantIds))
    .orderBy(asc(historiqueEtatPlant.ordre), asc(historiqueEtatPlant.id))
    .all();

  const mouvRows = dbOrTx
    .select()
    .from(mouvement)
    .where(inArray(mouvement.plantId, plantIds))
    .orderBy(asc(mouvement.date), asc(mouvement.id))
    .all();

  const empIdSet = new Set<number>();
  for (const r of rows) empIdSet.add(r.plant.emplacementId);
  for (const m of mouvRows) {
    empIdSet.add(m.emplacementOrigineId);
    empIdSet.add(m.emplacementDestinationId);
  }
  const empMap = construireEmplacementsMap(dbOrTx, Array.from(empIdSet));

  const histByPlant = new Map<number, HistoriqueEtatPlantRecord[]>();
  for (const h of histRows) {
    const list = histByPlant.get(h.plantId) ?? [];
    list.push(h);
    histByPlant.set(h.plantId, list);
  }

  const mouvByPlant = new Map<number, MouvementEnrichi[]>();
  for (const m of mouvRows) {
    const list = mouvByPlant.get(m.plantId) ?? [];
    list.push({
      ...m,
      emplacementOrigineLibelle:
        empMap.get(m.emplacementOrigineId)?.libelle ??
        `Emplacement #${m.emplacementOrigineId}`,
      emplacementDestinationLibelle:
        empMap.get(m.emplacementDestinationId)?.libelle ??
        `Emplacement #${m.emplacementDestinationId}`,
    });
    mouvByPlant.set(m.plantId, list);
  }

  return rows.map((row) => ({
    ...row.plant,
    varieteNom: row.varieteNom,
    cultureId: row.cultureId,
    cultureNom: row.cultureNom,
    uniteRecolte: row.uniteRecolte,
    fournisseurNom: row.fournisseurNom ?? null,
    emplacement: empMap.get(row.plant.emplacementId)!,
    historique: histByPlant.get(row.plant.id) ?? [],
    mouvements: mouvByPlant.get(row.plant.id) ?? [],
    transitionsAutorisees: transitionsAutoriseesPlant(row.plant.etat),
  }));
}

export function obtenirPlant(dbOrTx: DbOrTx, id: number): PlantEnrichi {
  const row = dbOrTx
    .select({
      plant,
      varieteNom: variete.nom,
      cultureId: culture.id,
      cultureNom: culture.nom,
      uniteRecolte: culture.uniteRecolte,
      fournisseurNom: fournisseur.nom,
    })
    .from(plant)
    .innerJoin(variete, eq(plant.varieteId, variete.id))
    .innerJoin(culture, eq(variete.cultureId, culture.id))
    .leftJoin(fournisseur, eq(plant.fournisseurId, fournisseur.id))
    .where(eq(plant.id, id))
    .get();

  if (!row) {
    throw new NotFoundError(`Plant introuvable (id=${id}).`);
  }

  const histRows = dbOrTx
    .select()
    .from(historiqueEtatPlant)
    .where(eq(historiqueEtatPlant.plantId, id))
    .orderBy(asc(historiqueEtatPlant.ordre), asc(historiqueEtatPlant.id))
    .all();

  const mouvRows = dbOrTx
    .select()
    .from(mouvement)
    .where(eq(mouvement.plantId, id))
    .orderBy(asc(mouvement.date), asc(mouvement.id))
    .all();

  const empIdSet = new Set<number>([row.plant.emplacementId]);
  for (const m of mouvRows) {
    empIdSet.add(m.emplacementOrigineId);
    empIdSet.add(m.emplacementDestinationId);
  }
  const empMap = construireEmplacementsMap(dbOrTx, Array.from(empIdSet));

  const mouvementsEnrichis: MouvementEnrichi[] = mouvRows.map((m) => ({
    ...m,
    emplacementOrigineLibelle:
      empMap.get(m.emplacementOrigineId)?.libelle ??
      `Emplacement #${m.emplacementOrigineId}`,
    emplacementDestinationLibelle:
      empMap.get(m.emplacementDestinationId)?.libelle ??
      `Emplacement #${m.emplacementDestinationId}`,
  }));

  return {
    ...row.plant,
    varieteNom: row.varieteNom,
    cultureId: row.cultureId,
    cultureNom: row.cultureNom,
    uniteRecolte: row.uniteRecolte,
    fournisseurNom: row.fournisseurNom ?? null,
    emplacement: empMap.get(row.plant.emplacementId)!,
    historique: histRows,
    mouvements: mouvementsEnrichis,
    transitionsAutorisees: transitionsAutoriseesPlant(row.plant.etat),
  };
}

// ============================================================================
// F-PL-10 — Consultation des groupes de plants
// ============================================================================

export function listerGroupes(
  dbOrTx: DbOrTx,
  filtresInput?: FiltrerGroupesInput,
): GroupeEnrichi[] {
  const filtres = filtresInput ? filtrerGroupesSchema.parse(filtresInput) : {};

  const conditions: SQL[] = [];
  if (filtres.etat) conditions.push(eq(groupePlants.etat, filtres.etat));
  if (filtres.actifsUniquement) {
    conditions.push(ne(groupePlants.etat, "arraché"));
  }
  if (filtres.varieteId) {
    conditions.push(eq(groupePlants.varieteId, filtres.varieteId));
  }
  if (filtres.cultureId) {
    conditions.push(eq(variete.cultureId, filtres.cultureId));
  }
  if (filtres.emplacementId) {
    conditions.push(eq(groupePlants.emplacementId, filtres.emplacementId));
  }
  if (filtres.bacId) {
    conditions.push(eq(emplacement.bacId, filtres.bacId));
  }
  if (filtres.tourId) {
    conditions.push(eq(emplacement.tourId, filtres.tourId));
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const rows = dbOrTx
    .select({
      groupe: groupePlants,
      varieteNom: variete.nom,
      cultureId: culture.id,
      cultureNom: culture.nom,
      uniteRecolte: culture.uniteRecolte,
    })
    .from(groupePlants)
    .innerJoin(variete, eq(groupePlants.varieteId, variete.id))
    .innerJoin(culture, eq(variete.cultureId, culture.id))
    .innerJoin(emplacement, eq(groupePlants.emplacementId, emplacement.id))
    .where(whereClause)
    .orderBy(desc(groupePlants.id))
    .all();

  if (rows.length === 0) {
    return [];
  }

  const groupeIds = rows.map((r) => r.groupe.id);
  const histRows = dbOrTx
    .select()
    .from(historiqueEtatGroupe)
    .where(inArray(historiqueEtatGroupe.groupeId, groupeIds))
    .orderBy(asc(historiqueEtatGroupe.ordre), asc(historiqueEtatGroupe.id))
    .all();

  const histByGroupe = new Map<number, HistoriqueEtatGroupeRecord[]>();
  for (const h of histRows) {
    const list = histByGroupe.get(h.groupeId) ?? [];
    list.push(h);
    histByGroupe.set(h.groupeId, list);
  }

  const empIds = Array.from(new Set(rows.map((r) => r.groupe.emplacementId)));
  const empMap = construireEmplacementsMap(dbOrTx, empIds);

  return rows.map((row) => ({
    ...row.groupe,
    varieteNom: row.varieteNom,
    cultureId: row.cultureId,
    cultureNom: row.cultureNom,
    uniteRecolte: row.uniteRecolte,
    emplacement: empMap.get(row.groupe.emplacementId)!,
    historique: histByGroupe.get(row.groupe.id) ?? [],
    transitionsAutorisees: transitionsAutoriseesGroupe(row.groupe.etat),
  }));
}

export function obtenirGroupe(dbOrTx: DbOrTx, id: number): GroupeEnrichi {
  const row = dbOrTx
    .select({
      groupe: groupePlants,
      varieteNom: variete.nom,
      cultureId: culture.id,
      cultureNom: culture.nom,
      uniteRecolte: culture.uniteRecolte,
    })
    .from(groupePlants)
    .innerJoin(variete, eq(groupePlants.varieteId, variete.id))
    .innerJoin(culture, eq(variete.cultureId, culture.id))
    .where(eq(groupePlants.id, id))
    .get();

  if (!row) {
    throw new NotFoundError(`Groupe de plants introuvable (id=${id}).`);
  }

  const histRows = dbOrTx
    .select()
    .from(historiqueEtatGroupe)
    .where(eq(historiqueEtatGroupe.groupeId, id))
    .orderBy(asc(historiqueEtatGroupe.ordre), asc(historiqueEtatGroupe.id))
    .all();

  const empMap = construireEmplacementsMap(dbOrTx, [row.groupe.emplacementId]);

  return {
    ...row.groupe,
    varieteNom: row.varieteNom,
    cultureId: row.cultureId,
    cultureNom: row.cultureNom,
    uniteRecolte: row.uniteRecolte,
    emplacement: empMap.get(row.groupe.emplacementId)!,
    historique: histRows,
    transitionsAutorisees: transitionsAutoriseesGroupe(row.groupe.etat),
  };
}

// ============================================================================
// F-PL-05 — Helper : suggestion d'emplacement de repiquage depuis le plan validé
// ============================================================================

/**
 * Lit les `affectation_occupation` du dernier `plan_occupation` validé pour une variété
 * et vérifie la disponibilité réelle de chaque emplacement (capacité godet = 1).
 */
export function suggererEmplacementRepiquage(
  dbOrTx: DbOrTx,
  varieteId: number,
  options?: { dateReference?: string },
): SuggestionEmplacementRepiquageResult {
  const varRow = dbOrTx
    .select({ id: variete.id })
    .from(variete)
    .where(eq(variete.id, varieteId))
    .get();

  if (!varRow) {
    throw new NotFoundError(`Variété introuvable (id=${varieteId}).`);
  }

  const dernierPlan = dbOrTx
    .select()
    .from(planOccupation)
    .where(eq(planOccupation.statutValidation, "validé"))
    .orderBy(desc(planOccupation.dateValidation), desc(planOccupation.id))
    .limit(1)
    .get();

  if (!dernierPlan) {
    return {
      varieteId,
      planOccupationId: null,
      suggestions: [],
      emplacementRecommande: null,
    };
  }

  const affectations = dbOrTx
    .select()
    .from(affectationOccupation)
    .where(
      and(
        eq(affectationOccupation.planOccupationId, dernierPlan.id),
        eq(affectationOccupation.varieteId, varieteId),
      ),
    )
    .orderBy(asc(affectationOccupation.dateDebut), asc(affectationOccupation.id))
    .all();

  if (affectations.length === 0) {
    return {
      varieteId,
      planOccupationId: dernierPlan.id,
      suggestions: [],
      emplacementRecommande: null,
    };
  }

  const empIds = Array.from(new Set(affectations.map((a) => a.emplacementId)));
  const empMap = construireEmplacementsMap(dbOrTx, empIds);

  const plantsActifs = dbOrTx
    .select({ emplacementId: plant.emplacementId })
    .from(plant)
    .where(
      and(inArray(plant.emplacementId, empIds), ne(plant.etat, "arraché")),
    )
    .all();

  const groupesActifs = dbOrTx
    .select({ emplacementId: groupePlants.emplacementId })
    .from(groupePlants)
    .where(
      and(
        inArray(groupePlants.emplacementId, empIds),
        ne(groupePlants.etat, "arraché"),
      ),
    )
    .all();

  const plantCountByEmp = new Map<number, number>();
  for (const p of plantsActifs) {
    plantCountByEmp.set(
      p.emplacementId,
      (plantCountByEmp.get(p.emplacementId) ?? 0) + 1,
    );
  }
  const groupeCountByEmp = new Map<number, number>();
  for (const g of groupesActifs) {
    groupeCountByEmp.set(
      g.emplacementId,
      (groupeCountByEmp.get(g.emplacementId) ?? 0) + 1,
    );
  }

  const dateRef = options?.dateReference;

  const suggestions: SuggestionEmplacementRepiquageItem[] = [];
  for (const aff of affectations) {
    const emp = empMap.get(aff.emplacementId);
    if (!emp || emp.type === "alvéole") continue;

    const nbPlantsActifs = plantCountByEmp.get(emp.id) ?? 0;
    const nbGroupesActifs = groupeCountByEmp.get(emp.id) ?? 0;
    const disponible =
      emp.type === "godet"
        ? nbPlantsActifs < STRUCTURE_MYFARM_PASSION.capaciteMaxGodet
        : true;

    suggestions.push({
      affectationId: aff.id,
      planOccupationId: aff.planOccupationId,
      emplacement: emp,
      dateDebut: aff.dateDebut,
      dateFin: aff.dateFin,
      justification: aff.justification,
      disponible,
      nbPlantsActifs,
      nbGroupesActifs,
    });
  }

  // Prioriser : disponible + période courante (si dateRef), sinon premier disponible
  let emplacementRecommande: SuggestionEmplacementRepiquageItem | null = null;
  if (dateRef) {
    emplacementRecommande =
      suggestions.find(
        (s) => s.disponible && s.dateDebut <= dateRef && dateRef <= s.dateFin,
      ) ?? null;
  }
  if (!emplacementRecommande) {
    emplacementRecommande = suggestions.find((s) => s.disponible) ?? null;
  }

  return {
    varieteId,
    planOccupationId: dernierPlan.id,
    suggestions,
    emplacementRecommande,
  };
}
