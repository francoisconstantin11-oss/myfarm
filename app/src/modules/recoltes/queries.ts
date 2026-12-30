import { and, asc, desc, eq, gte, lte, type SQL } from "drizzle-orm";
import {
  campagne,
  culture,
  gaspillage,
  groupePlants,
  motifGaspillage,
  plant,
  recolte,
  variete,
} from "@/db/schema";
import type { TypeRecolte, UniteRecolte } from "@/db/schema/00-enums";
import type { DbOrTx } from "@/modules/emplacements";
import { NotFoundError } from "@/shared/errors";
import {
  filtresGaspillagesSchema,
  filtresRecoltesSchema,
  type FiltresGaspillagesInput,
  type FiltresRecoltesInput,
} from "./schemas";

export type MotifGaspillageRecord = typeof motifGaspillage.$inferSelect;
export type RecolteRecord = typeof recolte.$inferSelect;
export type GaspillageRecord = typeof gaspillage.$inferSelect;

export interface RecolteEnrichie extends RecolteRecord {
  cibleType: "plant" | "groupe";
  varieteId: number;
  varieteNom: string;
  cultureId: number;
  cultureNom: string;
  uniteRecolte: UniteRecolte;
}

export interface GaspillageEnrichi extends GaspillageRecord {
  varieteNom: string;
  cultureId: number;
  cultureNom: string;
  uniteRecolte: UniteRecolte;
  motifNom: string;
}

function resoudreBornesDates(
  dbOrTx: DbOrTx,
  opts: {
    campagneId?: number;
    dateDebut?: string;
    dateFin?: string;
  },
): { dateDebut?: string; dateFin?: string } {
  let dateDebut = opts.dateDebut;
  let dateFin = opts.dateFin;

  if (opts.campagneId !== undefined) {
    const camp = dbOrTx
      .select()
      .from(campagne)
      .where(eq(campagne.id, opts.campagneId))
      .get();

    if (!camp) {
      throw new NotFoundError(
        `Campagne introuvable (id=${opts.campagneId}).`,
      );
    }

    dateDebut =
      dateDebut && dateDebut > camp.dateDebut ? dateDebut : camp.dateDebut;
    dateFin = dateFin && dateFin < camp.dateFin ? dateFin : camp.dateFin;
  }

  return { dateDebut, dateFin };
}

// ============================================================================
// F-RE-03 — Consultation des motifs de gaspillage
// ============================================================================

export function listerMotifsGaspillage(
  dbOrTx: DbOrTx,
): MotifGaspillageRecord[] {
  return dbOrTx
    .select()
    .from(motifGaspillage)
    .orderBy(asc(motifGaspillage.nom), asc(motifGaspillage.id))
    .all();
}

export function obtenirMotifGaspillage(
  dbOrTx: DbOrTx,
  id: number,
): MotifGaspillageRecord {
  const row = dbOrTx
    .select()
    .from(motifGaspillage)
    .where(eq(motifGaspillage.id, id))
    .get();

  if (!row) {
    throw new NotFoundError(`Motif de gaspillage introuvable (id=${id}).`);
  }
  return row;
}

// ============================================================================
// F-RE-04 — Consulter les récoltes
// ============================================================================

export function listerRecoltes(
  dbOrTx: DbOrTx,
  filtresInput?: FiltresRecoltesInput,
): RecolteEnrichie[] {
  const filtres = filtresInput
    ? filtresRecoltesSchema.parse(filtresInput)
    : {};

  const { dateDebut, dateFin } = resoudreBornesDates(dbOrTx, {
    campagneId: filtres.campagneId,
    dateDebut: filtres.dateDebut,
    dateFin: filtres.dateFin,
  });

  if (dateDebut && dateFin && dateDebut > dateFin) {
    return [];
  }

  const conditions: SQL[] = [];
  if (filtres.plantId !== undefined) {
    conditions.push(eq(recolte.plantId, filtres.plantId));
  }
  if (filtres.groupeId !== undefined) {
    conditions.push(eq(recolte.groupeId, filtres.groupeId));
  }
  if (filtres.type !== undefined) {
    conditions.push(eq(recolte.type, filtres.type as TypeRecolte));
  }
  if (dateDebut) {
    conditions.push(gte(recolte.date, dateDebut));
  }
  if (dateFin) {
    conditions.push(lte(recolte.date, dateFin));
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const rows = dbOrTx
    .select({
      recolte,
      plantVarieteId: plant.varieteId,
      groupeVarieteId: groupePlants.varieteId,
    })
    .from(recolte)
    .leftJoin(plant, eq(recolte.plantId, plant.id))
    .leftJoin(groupePlants, eq(recolte.groupeId, groupePlants.id))
    .where(whereClause)
    .orderBy(desc(recolte.date), desc(recolte.id))
    .all();

  if (rows.length === 0) {
    return [];
  }

  const varietesRows = dbOrTx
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

  const varieteMap = new Map(varietesRows.map((v) => [v.id, v]));

  const result: RecolteEnrichie[] = [];
  for (const row of rows) {
    const varieteId = row.plantVarieteId ?? row.groupeVarieteId;
    if (varieteId == null) continue;
    const varInfo = varieteMap.get(varieteId);
    if (!varInfo) continue;

    if (
      filtres.varieteId !== undefined &&
      varInfo.id !== filtres.varieteId
    ) {
      continue;
    }
    if (
      filtres.cultureId !== undefined &&
      varInfo.cultureId !== filtres.cultureId
    ) {
      continue;
    }

    result.push({
      ...row.recolte,
      cibleType: row.recolte.plantId !== null ? "plant" : "groupe",
      varieteId: varInfo.id,
      varieteNom: varInfo.nom,
      cultureId: varInfo.cultureId,
      cultureNom: varInfo.cultureNom,
      uniteRecolte: varInfo.uniteRecolte,
    });
  }

  return result;
}

// ============================================================================
// F-RE-04 — Consulter les gaspillages
// ============================================================================

export function listerGaspillages(
  dbOrTx: DbOrTx,
  filtresInput?: FiltresGaspillagesInput,
): GaspillageEnrichi[] {
  const filtres = filtresInput
    ? filtresGaspillagesSchema.parse(filtresInput)
    : {};

  const { dateDebut, dateFin } = resoudreBornesDates(dbOrTx, {
    campagneId: filtres.campagneId,
    dateDebut: filtres.dateDebut,
    dateFin: filtres.dateFin,
  });

  if (dateDebut && dateFin && dateDebut > dateFin) {
    return [];
  }

  const conditions: SQL[] = [];
  if (filtres.varieteId !== undefined) {
    conditions.push(eq(gaspillage.varieteId, filtres.varieteId));
  }
  if (filtres.cultureId !== undefined) {
    conditions.push(eq(variete.cultureId, filtres.cultureId));
  }
  if (filtres.motifId !== undefined) {
    conditions.push(eq(gaspillage.motifId, filtres.motifId));
  }
  if (filtres.plantId !== undefined) {
    conditions.push(eq(gaspillage.plantId, filtres.plantId));
  }
  if (dateDebut) {
    conditions.push(gte(gaspillage.date, dateDebut));
  }
  if (dateFin) {
    conditions.push(lte(gaspillage.date, dateFin));
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const rows = dbOrTx
    .select({
      gaspillage,
      varieteNom: variete.nom,
      cultureId: culture.id,
      cultureNom: culture.nom,
      uniteRecolte: culture.uniteRecolte,
      motifNom: motifGaspillage.nom,
    })
    .from(gaspillage)
    .innerJoin(variete, eq(gaspillage.varieteId, variete.id))
    .innerJoin(culture, eq(variete.cultureId, culture.id))
    .innerJoin(motifGaspillage, eq(gaspillage.motifId, motifGaspillage.id))
    .where(whereClause)
    .orderBy(desc(gaspillage.date), desc(gaspillage.id))
    .all();

  return rows.map((row) => ({
    ...row.gaspillage,
    varieteNom: row.varieteNom,
    cultureId: row.cultureId,
    cultureNom: row.cultureNom,
    uniteRecolte: row.uniteRecolte,
    motifNom: row.motifNom,
  }));
}
