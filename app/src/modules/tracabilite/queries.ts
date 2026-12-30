import {
  and,
  desc,
  eq,
  gte,
  lte,
  or,
  sql,
  type SQL,
} from "drizzle-orm";
import type { AppDatabase } from "@/db";
import { campagne, journalOperations } from "@/db/schema";
import { NotFoundError } from "@/shared/errors";
import {
  filtresJournalSchema,
  type FiltresJournalInput,
} from "./schemas";

export type DbOrTx =
  | AppDatabase
  | Parameters<Parameters<AppDatabase["transaction"]>[0]>[0];

export type JournalOperationRecord = typeof journalOperations.$inferSelect;
export type CampagneRecord = typeof campagne.$inferSelect;

export interface JournalListeResultat {
  items: JournalOperationRecord[];
  total: number;
  limit: number;
  offset: number;
}

export interface CampagneAvecCompteur extends CampagneRecord {
  nombreOperations: number;
}

export interface CampagneDetail extends CampagneAvecCompteur {
  operations: JournalOperationRecord[];
}

/**
 * F-TR-01 — Consulter le journal des opérations (filtrable et paginé).
 * Si `campagneId` est fourni, rattache dynamiquement les opérations dont
 * `date >= campagne.dateDebut AND date <= campagne.dateFin`.
 */
export function listerJournal(
  db: DbOrTx,
  filtresBruts: FiltresJournalInput = {},
): JournalListeResultat {
  const filtres = filtresJournalSchema.parse(filtresBruts);
  const conditions: SQL[] = [];

  if (filtres.campagneId !== undefined) {
    const camp = db
      .select()
      .from(campagne)
      .where(eq(campagne.id, filtres.campagneId))
      .get();

    if (!camp) {
      throw new NotFoundError(
        `Campagne introuvable (id=${filtres.campagneId}).`,
      );
    }

    conditions.push(gte(journalOperations.date, camp.dateDebut));
    conditions.push(lte(journalOperations.date, camp.dateFin));
  }

  if (filtres.typeOperation !== undefined) {
    conditions.push(eq(journalOperations.typeOperation, filtres.typeOperation));
  }

  if (filtres.dateDebut !== undefined) {
    conditions.push(gte(journalOperations.date, filtres.dateDebut));
  }

  if (filtres.dateFin !== undefined) {
    conditions.push(lte(journalOperations.date, filtres.dateFin));
  }

  if (filtres.recherche !== undefined) {
    const motif = `%${filtres.recherche.toLowerCase()}%`;
    const conditionRecherche = or(
      sql`LOWER(COALESCE(${journalOperations.details}, '')) LIKE ${motif}`,
      sql`LOWER(COALESCE(${journalOperations.resultat}, '')) LIKE ${motif}`,
      sql`LOWER(COALESCE(${journalOperations.operationSource}, '')) LIKE ${motif}`,
      sql`LOWER(${journalOperations.typeOperation}) LIKE ${motif}`,
    );
    if (conditionRecherche) {
      conditions.push(conditionRecherche);
    }
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const totalRow = db
    .select({ count: sql<number>`COUNT(*)` })
    .from(journalOperations)
    .where(whereClause)
    .get();

  const items = db
    .select()
    .from(journalOperations)
    .where(whereClause)
    .orderBy(desc(journalOperations.date), desc(journalOperations.id))
    .limit(filtres.limit)
    .offset(filtres.offset)
    .all();

  return {
    items,
    total: Number(totalRow?.count ?? 0),
    limit: filtres.limit,
    offset: filtres.offset,
  };
}

/**
 * F-TR-03 — Lister les campagnes avec le nombre d'opérations rattachées dynamiquement.
 */
export function listerCampagnes(db: DbOrTx): CampagneAvecCompteur[] {
  const campagnes = db
    .select()
    .from(campagne)
    .orderBy(desc(campagne.dateDebut), desc(campagne.id))
    .all();

  return campagnes.map((camp) => {
    const countRow = db
      .select({ count: sql<number>`COUNT(*)` })
      .from(journalOperations)
      .where(
        and(
          gte(journalOperations.date, camp.dateDebut),
          lte(journalOperations.date, camp.dateFin),
        ),
      )
      .get();

    return {
      ...camp,
      nombreOperations: Number(countRow?.count ?? 0),
    };
  });
}

/**
 * F-TR-03 — Obtenir le détail d'une campagne et les opérations rattachées dynamiquement.
 */
export function obtenirCampagne(db: DbOrTx, id: number): CampagneDetail {
  const camp = db.select().from(campagne).where(eq(campagne.id, id)).get();
  if (!camp) {
    throw new NotFoundError(`Campagne introuvable (id=${id}).`);
  }

  const operations = db
    .select()
    .from(journalOperations)
    .where(
      and(
        gte(journalOperations.date, camp.dateDebut),
        lte(journalOperations.date, camp.dateFin),
      ),
    )
    .orderBy(desc(journalOperations.date), desc(journalOperations.id))
    .all();

  return {
    ...camp,
    nombreOperations: operations.length,
    operations,
  };
}
