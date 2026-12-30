import { and, asc, desc, eq, ne, or, sql, type SQL } from "drizzle-orm";
import {
  associationSymbiotique,
  consommableSemis,
  culture,
  emplacement,
  emplacementAdapte,
  fournisseur,
  groupePlants,
  historiqueEtatGroupe,
  historiqueEtatPlant,
  lotGraines,
  plant,
  plateauSemis,
  variete,
} from "@/db/schema";
import type {
  EtatPlant,
  OrigineLot,
  TypeConsommable,
  TypeSemence,
  UniteQuantiteGraines,
  UniteRecolte,
} from "@/db/schema/00-enums";
import type { DbOrTx } from "@/modules/tracabilite";
import { NotFoundError } from "@/shared/errors";

export type CultureRecord = typeof culture.$inferSelect;
export type EmplacementAdapteRecord = typeof emplacementAdapte.$inferSelect;
export type VarieteRecord = typeof variete.$inferSelect;
export type AssociationSymbiotiqueRecord =
  typeof associationSymbiotique.$inferSelect;
export type FournisseurRecord = typeof fournisseur.$inferSelect;
export type LotGrainesRecord = typeof lotGraines.$inferSelect;
export type ConsommableSemisRecord = typeof consommableSemis.$inferSelect;

export interface CultureAvecEmplacements extends CultureRecord {
  emplacementsAdaptes: EmplacementAdapteRecord[];
}

export interface CultureDetail extends CultureAvecEmplacements {
  varietes: VarieteRecord[];
  associationsSymbiotiques: AssociationSymbiotiqueEnrichie[];
}

export interface VarieteEnrichie extends VarieteRecord {
  cultureNom: string;
  uniteRecolte: UniteRecolte;
}

export interface AssociationSymbiotiqueEnrichie
  extends AssociationSymbiotiqueRecord {
  cultureANom: string;
  cultureBNom: string;
}

export interface LotGrainesStock {
  id: number;
  varieteId: number;
  varieteNom: string;
  cultureId: number;
  cultureNom: string;
  typeSemence: TypeSemence;
  origine: OrigineLot;
  fournisseurId: number | null;
  fournisseurNom: string | null;
  referenceFournisseur: string | null;
  dateAchat: string | null;
  plantProductionId: number | null;
  dateRecolteGraines: string | null;
  quantiteInitiale: number;
  unite: UniteQuantiteGraines;
  totalGrainesSemees: number;
  stockRestant: number;
  tauxGermination: number | null;
  indicatif: boolean;
}

export interface ConsommableStock {
  id: number;
  type: TypeConsommable;
  stock: number;
  seuilAlerte: number;
  reapprovisionnement: boolean;
  derive: boolean;
}

export interface StocksSynthese {
  lotsGraines: LotGrainesStock[];
  consommables: ConsommableStock[];
}

const ETATS_GERMES: ReadonlySet<EtatPlant> = new Set([
  "germé",
  "en croissance",
  "récoltable",
  "en production de graines",
]);

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Compte dynamiquement le nombre de plateaux de semis disponibles
 * (aucune alvéole occupée par un plant actif `etat !== "arraché"`).
 */
export function compterPlateauxDisponibles(db: DbOrTx): number {
  const tousLesPlateaux = db
    .select({ id: plateauSemis.id })
    .from(plateauSemis)
    .all();

  if (tousLesPlateaux.length === 0) {
    return 0;
  }

  const plateauxOccupesRows = db
    .selectDistinct({ plateauId: emplacement.plateauId })
    .from(plant)
    .innerJoin(emplacement, eq(plant.emplacementId, emplacement.id))
    .where(
      and(
        eq(emplacement.type, "alvéole"),
        ne(plant.etat, "arraché"),
        sql`${emplacement.plateauId} IS NOT NULL`,
      ),
    )
    .all();

  const occupes = new Set<number>();
  for (const row of plateauxOccupesRows) {
    if (row.plateauId !== null) {
      occupes.add(row.plateauId);
    }
  }

  return Math.max(0, tousLesPlateaux.length - occupes.size);
}

// ============================================================================
// F-CS-01 — Cultures
// ============================================================================

export function listerCultures(
  db: DbOrTx,
  filtres?: { recherche?: string },
): CultureAvecEmplacements[] {
  const whereClause = filtres?.recherche?.trim()
    ? sql`LOWER(${culture.nom}) LIKE ${`%${filtres.recherche.trim().toLowerCase()}%`}`
    : undefined;

  const cultures = db
    .select()
    .from(culture)
    .where(whereClause)
    .orderBy(asc(culture.nom))
    .all();

  const tousEmplacements = db
    .select()
    .from(emplacementAdapte)
    .orderBy(asc(emplacementAdapte.preference), asc(emplacementAdapte.id))
    .all();

  const emplacementsParCulture = new Map<number, EmplacementAdapteRecord[]>();
  for (const emp of tousEmplacements) {
    const list = emplacementsParCulture.get(emp.cultureId) ?? [];
    list.push(emp);
    emplacementsParCulture.set(emp.cultureId, list);
  }

  return cultures.map((c) => ({
    ...c,
    emplacementsAdaptes: emplacementsParCulture.get(c.id) ?? [],
  }));
}

export function obtenirCulture(db: DbOrTx, id: number): CultureDetail {
  const cult = db.select().from(culture).where(eq(culture.id, id)).get();
  if (!cult) {
    throw new NotFoundError(`Culture introuvable (id=${id}).`);
  }

  const emplacementsAdaptes = db
    .select()
    .from(emplacementAdapte)
    .where(eq(emplacementAdapte.cultureId, id))
    .orderBy(asc(emplacementAdapte.preference), asc(emplacementAdapte.id))
    .all();

  const varietes = db
    .select()
    .from(variete)
    .where(eq(variete.cultureId, id))
    .orderBy(asc(variete.nom))
    .all();

  const associationsSymbiotiques = listerAssociationsSymbiotiques(db, {
    cultureId: id,
  });

  return {
    ...cult,
    emplacementsAdaptes,
    varietes,
    associationsSymbiotiques,
  };
}

// ============================================================================
// F-CS-02 — Emplacements adaptés
// ============================================================================

export function listerEmplacementsAdaptes(
  db: DbOrTx,
  cultureId: number,
): EmplacementAdapteRecord[] {
  const cult = db
    .select({ id: culture.id })
    .from(culture)
    .where(eq(culture.id, cultureId))
    .get();

  if (!cult) {
    throw new NotFoundError(`Culture introuvable (id=${cultureId}).`);
  }

  return db
    .select()
    .from(emplacementAdapte)
    .where(eq(emplacementAdapte.cultureId, cultureId))
    .orderBy(asc(emplacementAdapte.preference), asc(emplacementAdapte.id))
    .all();
}

// ============================================================================
// F-CS-03 — Variétés
// ============================================================================

export function listerVarietes(
  db: DbOrTx,
  filtres?: { cultureId?: number; recherche?: string },
): VarieteEnrichie[] {
  const conditions: SQL[] = [];

  if (filtres?.cultureId !== undefined) {
    conditions.push(eq(variete.cultureId, filtres.cultureId));
  }

  if (filtres?.recherche?.trim()) {
    const motif = `%${filtres.recherche.trim().toLowerCase()}%`;
    const cond = or(
      sql`LOWER(${variete.nom}) LIKE ${motif}`,
      sql`LOWER(${culture.nom}) LIKE ${motif}`,
    );
    if (cond) {
      conditions.push(cond);
    }
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const rows = db
    .select({
      variete,
      cultureNom: culture.nom,
      uniteRecolte: culture.uniteRecolte,
    })
    .from(variete)
    .innerJoin(culture, eq(variete.cultureId, culture.id))
    .where(whereClause)
    .orderBy(asc(culture.nom), asc(variete.nom))
    .all();

  return rows.map((row) => ({
    ...row.variete,
    cultureNom: row.cultureNom,
    uniteRecolte: row.uniteRecolte,
  }));
}

export function obtenirVariete(db: DbOrTx, id: number): VarieteEnrichie {
  const row = db
    .select({
      variete,
      cultureNom: culture.nom,
      uniteRecolte: culture.uniteRecolte,
    })
    .from(variete)
    .innerJoin(culture, eq(variete.cultureId, culture.id))
    .where(eq(variete.id, id))
    .get();

  if (!row) {
    throw new NotFoundError(`Variété introuvable (id=${id}).`);
  }

  return {
    ...row.variete,
    cultureNom: row.cultureNom,
    uniteRecolte: row.uniteRecolte,
  };
}

// ============================================================================
// F-CS-04 — Associations symbiotiques
// ============================================================================

export function listerAssociationsSymbiotiques(
  db: DbOrTx,
  filtres?: { cultureId?: number },
): AssociationSymbiotiqueEnrichie[] {
  const whereClause =
    filtres?.cultureId !== undefined
      ? or(
          eq(associationSymbiotique.cultureAId, filtres.cultureId),
          eq(associationSymbiotique.cultureBId, filtres.cultureId),
        )
      : undefined;

  const associations = db
    .select()
    .from(associationSymbiotique)
    .where(whereClause)
    .orderBy(asc(associationSymbiotique.id))
    .all();

  const cultures = db.select().from(culture).all();
  const nomParCulture = new Map(cultures.map((c) => [c.id, c.nom]));

  return associations.map((a) => ({
    ...a,
    cultureANom: nomParCulture.get(a.cultureAId) ?? "",
    cultureBNom: nomParCulture.get(a.cultureBId) ?? "",
  }));
}

export function obtenirAssociationSymbiotique(
  db: DbOrTx,
  id: number,
): AssociationSymbiotiqueEnrichie {
  const assoc = db
    .select()
    .from(associationSymbiotique)
    .where(eq(associationSymbiotique.id, id))
    .get();

  if (!assoc) {
    throw new NotFoundError(`Association symbiotique introuvable (id=${id}).`);
  }

  const cultA = db
    .select({ nom: culture.nom })
    .from(culture)
    .where(eq(culture.id, assoc.cultureAId))
    .get();
  const cultB = db
    .select({ nom: culture.nom })
    .from(culture)
    .where(eq(culture.id, assoc.cultureBId))
    .get();

  return {
    ...assoc,
    cultureANom: cultA?.nom ?? "",
    cultureBNom: cultB?.nom ?? "",
  };
}

// ============================================================================
// F-CS-05 — Fournisseurs
// ============================================================================

export function listerFournisseurs(
  db: DbOrTx,
  filtres?: { recherche?: string },
): FournisseurRecord[] {
  const whereClause = filtres?.recherche?.trim()
    ? sql`LOWER(${fournisseur.nom}) LIKE ${`%${filtres.recherche.trim().toLowerCase()}%`}`
    : undefined;

  return db
    .select()
    .from(fournisseur)
    .where(whereClause)
    .orderBy(asc(fournisseur.nom))
    .all();
}

export function obtenirFournisseur(db: DbOrTx, id: number): FournisseurRecord {
  const f = db.select().from(fournisseur).where(eq(fournisseur.id, id)).get();
  if (!f) {
    throw new NotFoundError(`Fournisseur introuvable (id=${id}).`);
  }
  return f;
}

// ============================================================================
// F-CS-07 & F-CS-10 — Lots de graines & calculs dérivés
// ============================================================================

function enrichirLotsGraines(
  db: DbOrTx,
  lotsRows: Array<{
    lot: LotGrainesRecord;
    varieteNom: string;
    cultureId: number;
    cultureNom: string;
    fournisseurNom: string | null;
  }>,
): LotGrainesStock[] {
  if (lotsRows.length === 0) {
    return [];
  }

  const tousPlants = db
    .select({
      id: plant.id,
      lotGrainesId: plant.lotGrainesId,
      nombreGraines: plant.nombreGraines,
      etat: plant.etat,
    })
    .from(plant)
    .where(sql`${plant.lotGrainesId} IS NOT NULL`)
    .all();

  const histPlants = db
    .select({
      plantId: historiqueEtatPlant.plantId,
      etat: historiqueEtatPlant.etat,
    })
    .from(historiqueEtatPlant)
    .all();

  const plantAGermeViaHistorique = new Set<number>();
  for (const h of histPlants) {
    if (ETATS_GERMES.has(h.etat)) {
      plantAGermeViaHistorique.add(h.plantId);
    }
  }

  const tousGroupes = db
    .select({
      id: groupePlants.id,
      lotGrainesId: groupePlants.lotGrainesId,
      nombreGraines: groupePlants.nombreGraines,
      etat: groupePlants.etat,
    })
    .from(groupePlants)
    .all();

  const histGroupes = db
    .select({
      groupeId: historiqueEtatGroupe.groupeId,
      etat: historiqueEtatGroupe.etat,
    })
    .from(historiqueEtatGroupe)
    .all();

  const groupeAGermeViaHistorique = new Set<number>();
  for (const h of histGroupes) {
    if (ETATS_GERMES.has(h.etat)) {
      groupeAGermeViaHistorique.add(h.groupeId);
    }
  }

  interface StatsLot {
    grainesSemees: number;
    grainesLevees: number;
    aSemisDirect: boolean;
  }

  const statsParLot = new Map<number, StatsLot>();

  const getStats = (lotId: number): StatsLot => {
    let s = statsParLot.get(lotId);
    if (!s) {
      s = { grainesSemees: 0, grainesLevees: 0, aSemisDirect: false };
      statsParLot.set(lotId, s);
    }
    return s;
  };

  for (const p of tousPlants) {
    if (p.lotGrainesId === null) continue;
    const stats = getStats(p.lotGrainesId);
    stats.grainesSemees += p.nombreGraines ?? 0;

    const aGerme =
      ETATS_GERMES.has(p.etat) || plantAGermeViaHistorique.has(p.id);
    if (aGerme) {
      stats.grainesLevees += 1;
    }
  }

  for (const g of tousGroupes) {
    const stats = getStats(g.lotGrainesId);
    stats.grainesSemees += g.nombreGraines;
    stats.aSemisDirect = true;

    const aGerme =
      ETATS_GERMES.has(g.etat) || groupeAGermeViaHistorique.has(g.id);
    if (aGerme) {
      stats.grainesLevees += g.nombreGraines;
    }
  }

  return lotsRows.map((row) => {
    const stats = statsParLot.get(row.lot.id) ?? {
      grainesSemees: 0,
      grainesLevees: 0,
      aSemisDirect: false,
    };

    const stockRestant = round3(
      Math.max(0, row.lot.quantiteInitiale - stats.grainesSemees),
    );

    const tauxGermination =
      stats.grainesSemees > 0
        ? round2(
            Math.min(100, (stats.grainesLevees / stats.grainesSemees) * 100),
          )
        : null;

    return {
      ...row.lot,
      varieteNom: row.varieteNom,
      cultureId: row.cultureId,
      cultureNom: row.cultureNom,
      fournisseurNom: row.fournisseurNom,
      totalGrainesSemees: stats.grainesSemees,
      stockRestant,
      tauxGermination,
      indicatif: stats.grainesSemees > 0 && stats.aSemisDirect,
    };
  });
}

export function listerLotsGraines(
  db: DbOrTx,
  filtres?: {
    varieteId?: number;
    origine?: OrigineLot;
    typeSemence?: TypeSemence;
    fournisseurId?: number;
  },
): LotGrainesStock[] {
  const conditions: SQL[] = [];

  if (filtres?.varieteId !== undefined) {
    conditions.push(eq(lotGraines.varieteId, filtres.varieteId));
  }
  if (filtres?.origine !== undefined) {
    conditions.push(eq(lotGraines.origine, filtres.origine));
  }
  if (filtres?.typeSemence !== undefined) {
    conditions.push(eq(lotGraines.typeSemence, filtres.typeSemence));
  }
  if (filtres?.fournisseurId !== undefined) {
    conditions.push(eq(lotGraines.fournisseurId, filtres.fournisseurId));
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const rows = db
    .select({
      lot: lotGraines,
      varieteNom: variete.nom,
      cultureId: culture.id,
      cultureNom: culture.nom,
      fournisseurNom: fournisseur.nom,
    })
    .from(lotGraines)
    .innerJoin(variete, eq(lotGraines.varieteId, variete.id))
    .innerJoin(culture, eq(variete.cultureId, culture.id))
    .leftJoin(fournisseur, eq(lotGraines.fournisseurId, fournisseur.id))
    .where(whereClause)
    .orderBy(desc(lotGraines.id))
    .all();

  return enrichirLotsGraines(db, rows);
}

export function obtenirLotGraines(db: DbOrTx, id: number): LotGrainesStock {
  const row = db
    .select({
      lot: lotGraines,
      varieteNom: variete.nom,
      cultureId: culture.id,
      cultureNom: culture.nom,
      fournisseurNom: fournisseur.nom,
    })
    .from(lotGraines)
    .innerJoin(variete, eq(lotGraines.varieteId, variete.id))
    .innerJoin(culture, eq(variete.cultureId, culture.id))
    .leftJoin(fournisseur, eq(lotGraines.fournisseurId, fournisseur.id))
    .where(eq(lotGraines.id, id))
    .get();

  if (!row) {
    throw new NotFoundError(`Lot de graines introuvable (id=${id}).`);
  }

  const [enriched] = enrichirLotsGraines(db, [row]);
  return enriched!;
}

// ============================================================================
// F-CS-09 & F-CS-10 — Consommables de semis & Vue Stocks
// ============================================================================

export function listerConsommables(db: DbOrTx): ConsommableStock[] {
  const consommables = db
    .select()
    .from(consommableSemis)
    .orderBy(asc(consommableSemis.type))
    .all();

  const plateauxDisponibles = compterPlateauxDisponibles(db);

  return consommables.map((c) => {
    const derive = c.type === "plateau";
    const stock = derive ? plateauxDisponibles : c.stock;
    return {
      id: c.id,
      type: c.type,
      stock,
      seuilAlerte: c.seuilAlerte,
      reapprovisionnement: stock < c.seuilAlerte,
      derive,
    };
  });
}

export function obtenirConsommable(db: DbOrTx, id: number): ConsommableStock {
  const c = db
    .select()
    .from(consommableSemis)
    .where(eq(consommableSemis.id, id))
    .get();

  if (!c) {
    throw new NotFoundError(`Consommable de semis introuvable (id=${id}).`);
  }

  const derive = c.type === "plateau";
  const stock = derive ? compterPlateauxDisponibles(db) : c.stock;

  return {
    id: c.id,
    type: c.type,
    stock,
    seuilAlerte: c.seuilAlerte,
    reapprovisionnement: stock < c.seuilAlerte,
    derive,
  };
}

/**
 * F-CS-10 — Consulter les stocks (lots de graines + consommables de semis)
 * avec tous les champs dérivés calculés dynamiquement.
 */
export function consulterStocks(db: DbOrTx): StocksSynthese {
  return {
    lotsGraines: listerLotsGraines(db),
    consommables: listerConsommables(db),
  };
}
