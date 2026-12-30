import { and, asc, desc, eq, gte, lte, type SQL } from "drizzle-orm";
import {
  apportSelsMineraux,
  distributionAlimentation,
  mesureEau,
  reglageDistributeur,
  tache,
  typeTache,
  valeurCibleEau,
} from "@/db/schema";
import { PARAMETRES_EAU, type ParametreEau } from "@/db/schema/00-enums";
import type { DbOrTx } from "@/modules/tracabilite";
import { NotFoundError } from "@/shared/errors";
import {
  ajouterJours,
  calculerProchaineEcheance,
  evaluerConformiteMesure,
  type ConformiteMesure,
} from "./recurrence";
import {
  filtresMaintenanceSchema,
  filtresTachesSchema,
  isoDateSchema,
  optionsRappelsSchema,
  type FiltresMaintenanceInput,
  type FiltresTachesInput,
} from "./schemas";

export type { DbOrTx };

export type TypeTacheRecord = typeof typeTache.$inferSelect;
export type TacheRecord = typeof tache.$inferSelect;
export type ReglageDistributeurRecord =
  typeof reglageDistributeur.$inferSelect;
export type DistributionAlimentationRecord =
  typeof distributionAlimentation.$inferSelect;
export type ApportSelsMinerauxRecord = typeof apportSelsMineraux.$inferSelect;
export type MesureEauRecord = typeof mesureEau.$inferSelect;
export type ValeurCibleEauRecord = typeof valeurCibleEau.$inferSelect;

export interface TacheEnrichie extends TacheRecord {
  typeNom: string;
  /** Champ dérivé : prochaine échéance calculée si `recurrente === true`, sinon `null`. */
  prochaineEcheance: string | null;
}

export interface RappelItem {
  tache: TacheEnrichie;
  echeance: string;
  enRetard: boolean;
}

export interface MesureEauEnrichie extends MesureEauRecord {
  cible: ValeurCibleEauRecord | null;
  conformite: ConformiteMesure | null;
  horsCible: boolean;
}

export interface DistributionAlimentationEnrichie
  extends DistributionAlimentationRecord {
  reglage: ReglageDistributeurRecord | null;
}

export interface MaintenanceSynthese {
  mesuresEau: MesureEauEnrichie[];
  derniersRelevesParParametre: Record<ParametreEau, MesureEauEnrichie | null>;
  ciblesEau: ValeurCibleEauRecord[];
  distributions: DistributionAlimentationEnrichie[];
  reglages: ReglageDistributeurRecord[];
  reglageCourant: ReglageDistributeurRecord | null;
  apportsSels: ApportSelsMinerauxRecord[];
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function enrichirTache(
  row: TacheRecord,
  typeNom: string,
): TacheEnrichie {
  const prochaineEcheance =
    row.recurrente && row.frequence
      ? calculerProchaineEcheance(
          row.dateRealisation ?? row.datePrevue,
          row.frequence,
        )
      : null;

  return {
    ...row,
    typeNom,
    prochaineEcheance,
  };
}

export function enrichirMesureEau(
  row: MesureEauRecord,
  cible: ValeurCibleEauRecord | null,
): MesureEauEnrichie {
  const conformite = cible ? evaluerConformiteMesure(row.valeur, cible) : null;
  return {
    ...row,
    cible,
    conformite,
    horsCible: conformite !== null && conformite !== "conforme",
  };
}

// ============================================================================
// F-TA-01 — Types de tâches
// ============================================================================

export function listerTypesTaches(db: DbOrTx): TypeTacheRecord[] {
  return db.select().from(typeTache).orderBy(asc(typeTache.nom)).all();
}

export function obtenirTypeTache(db: DbOrTx, id: number): TypeTacheRecord {
  const row = db
    .select()
    .from(typeTache)
    .where(eq(typeTache.id, id))
    .get();
  if (!row) {
    throw new NotFoundError(`Type de tâche introuvable (id=${id}).`);
  }
  return row;
}

// ============================================================================
// F-TA-02 / F-TA-04 — Tâches & Rappels
// ============================================================================

export function listerTaches(
  db: DbOrTx,
  filtresBruts: FiltresTachesInput = {},
): TacheEnrichie[] {
  const filtres = filtresTachesSchema.parse(filtresBruts);
  const conditions: SQL[] = [];

  if (filtres.statut !== undefined) {
    conditions.push(eq(tache.statut, filtres.statut));
  }
  if (filtres.cible !== undefined) {
    conditions.push(eq(tache.cible, filtres.cible));
  }
  if (filtres.typeId !== undefined) {
    conditions.push(eq(tache.typeId, filtres.typeId));
  }
  if (filtres.ciblePlantId !== undefined) {
    conditions.push(eq(tache.ciblePlantId, filtres.ciblePlantId));
  }
  if (filtres.cibleGroupeId !== undefined) {
    conditions.push(eq(tache.cibleGroupeId, filtres.cibleGroupeId));
  }
  if (filtres.recurrente !== undefined) {
    conditions.push(eq(tache.recurrente, filtres.recurrente));
  }
  if (filtres.dateDebut !== undefined) {
    conditions.push(gte(tache.datePrevue, filtres.dateDebut));
  }
  if (filtres.dateFin !== undefined) {
    conditions.push(lte(tache.datePrevue, filtres.dateFin));
  }

  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const rows = db
    .select({
      tache,
      typeNom: typeTache.nom,
    })
    .from(tache)
    .innerJoin(typeTache, eq(tache.typeId, typeTache.id))
    .where(whereClause)
    .orderBy(asc(tache.datePrevue), asc(tache.id))
    .all();

  return rows.map((r) => enrichirTache(r.tache, r.typeNom));
}

export function obtenirTache(db: DbOrTx, id: number): TacheEnrichie {
  const row = db
    .select({
      tache,
      typeNom: typeTache.nom,
    })
    .from(tache)
    .innerJoin(typeTache, eq(tache.typeId, typeTache.id))
    .where(eq(tache.id, id))
    .get();

  if (!row) {
    throw new NotFoundError(`Tâche introuvable (id=${id}).`);
  }

  return enrichirTache(row.tache, row.typeNom);
}

/**
 * F-TA-04 — Vue dérivée Rappel (tâches `à faire` du jour ou en retard, plus fenêtre à venir optionnelle).
 */
export function consulterRappels(
  db: DbOrTx,
  dateRef: string = todayIso(),
  options: { inclureAVenirJours?: number } = {},
): RappelItem[] {
  const validDateRef = isoDateSchema.parse(dateRef);
  const parsedOpts = optionsRappelsSchema.parse({
    dateRef: validDateRef,
    inclureAVenirJours: options.inclureAVenirJours,
  });

  const dateLimite =
    parsedOpts.inclureAVenirJours && parsedOpts.inclureAVenirJours > 0
      ? ajouterJours(validDateRef, parsedOpts.inclureAVenirJours)
      : validDateRef;

  const rows = db
    .select({
      tache,
      typeNom: typeTache.nom,
    })
    .from(tache)
    .innerJoin(typeTache, eq(tache.typeId, typeTache.id))
    .where(and(eq(tache.statut, "à faire"), lte(tache.datePrevue, dateLimite)))
    .orderBy(asc(tache.datePrevue), asc(tache.id))
    .all();

  return rows.map((r) => {
    const enrichie = enrichirTache(r.tache, r.typeNom);
    return {
      tache: enrichie,
      echeance: enrichie.datePrevue,
      enRetard: enrichie.datePrevue < validDateRef,
    };
  });
}

// ============================================================================
// F-TA-10 — Valeurs cibles d'eau
// ============================================================================

export function listerCiblesEau(db: DbOrTx): ValeurCibleEauRecord[] {
  const rows = db.select().from(valeurCibleEau).all();
  const ordre = new Map<ParametreEau, number>(
    PARAMETRES_EAU.map((p, idx) => [p, idx]),
  );
  return rows.sort(
    (a, b) => (ordre.get(a.parametre) ?? 99) - (ordre.get(b.parametre) ?? 99),
  );
}

export function obtenirCibleEauParParametre(
  db: DbOrTx,
  parametre: ParametreEau,
): ValeurCibleEauRecord | null {
  return (
    db
      .select()
      .from(valeurCibleEau)
      .where(eq(valeurCibleEau.parametre, parametre))
      .get() ?? null
  );
}

// ============================================================================
// F-TA-05..09 — Requêtes maintenance aquaponique
// ============================================================================

export function obtenirReglageCourant(
  db: DbOrTx,
): ReglageDistributeurRecord | null {
  return (
    db
      .select()
      .from(reglageDistributeur)
      .orderBy(desc(reglageDistributeur.date), desc(reglageDistributeur.id))
      .limit(1)
      .get() ?? null
  );
}

export function listerReglagesDistributeur(
  db: DbOrTx,
  filtresBruts: FiltresMaintenanceInput = {},
): ReglageDistributeurRecord[] {
  const filtres = filtresMaintenanceSchema.parse(filtresBruts);
  const conditions: SQL[] = [];
  if (filtres.dateDebut !== undefined) {
    conditions.push(gte(reglageDistributeur.date, filtres.dateDebut));
  }
  if (filtres.dateFin !== undefined) {
    conditions.push(lte(reglageDistributeur.date, filtres.dateFin));
  }
  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const query = db
    .select()
    .from(reglageDistributeur)
    .where(whereClause)
    .orderBy(desc(reglageDistributeur.date), desc(reglageDistributeur.id));

  return filtres.limit !== undefined ? query.limit(filtres.limit).all() : query.all();
}

export function listerDistributionsAlimentation(
  db: DbOrTx,
  filtresBruts: FiltresMaintenanceInput = {},
): DistributionAlimentationEnrichie[] {
  const filtres = filtresMaintenanceSchema.parse(filtresBruts);
  const conditions: SQL[] = [];
  if (filtres.dateDebut !== undefined) {
    conditions.push(gte(distributionAlimentation.date, filtres.dateDebut));
  }
  if (filtres.dateFin !== undefined) {
    conditions.push(lte(distributionAlimentation.date, filtres.dateFin));
  }
  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const query = db
    .select()
    .from(distributionAlimentation)
    .where(whereClause)
    .orderBy(
      desc(distributionAlimentation.date),
      desc(distributionAlimentation.id),
    );

  const distributions =
    filtres.limit !== undefined ? query.limit(filtres.limit).all() : query.all();

  const reglages = db.select().from(reglageDistributeur).all();
  const reglageById = new Map<number, ReglageDistributeurRecord>(
    reglages.map((r) => [r.id, r]),
  );

  return distributions.map((d) => ({
    ...d,
    reglage: d.reglageId !== null ? (reglageById.get(d.reglageId) ?? null) : null,
  }));
}

export function listerApportsSels(
  db: DbOrTx,
  filtresBruts: FiltresMaintenanceInput = {},
): ApportSelsMinerauxRecord[] {
  const filtres = filtresMaintenanceSchema.parse(filtresBruts);
  const conditions: SQL[] = [];
  if (filtres.dateDebut !== undefined) {
    conditions.push(gte(apportSelsMineraux.date, filtres.dateDebut));
  }
  if (filtres.dateFin !== undefined) {
    conditions.push(lte(apportSelsMineraux.date, filtres.dateFin));
  }
  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const query = db
    .select()
    .from(apportSelsMineraux)
    .where(whereClause)
    .orderBy(desc(apportSelsMineraux.date), desc(apportSelsMineraux.id));

  return filtres.limit !== undefined ? query.limit(filtres.limit).all() : query.all();
}

export function listerMesuresEau(
  db: DbOrTx,
  filtresBruts: FiltresMaintenanceInput = {},
): MesureEauEnrichie[] {
  const filtres = filtresMaintenanceSchema.parse(filtresBruts);
  const conditions: SQL[] = [];
  if (filtres.dateDebut !== undefined) {
    conditions.push(gte(mesureEau.date, filtres.dateDebut));
  }
  if (filtres.dateFin !== undefined) {
    conditions.push(lte(mesureEau.date, filtres.dateFin));
  }
  if (filtres.parametre !== undefined) {
    conditions.push(eq(mesureEau.parametre, filtres.parametre));
  }
  const whereClause = conditions.length > 0 ? and(...conditions) : undefined;

  const query = db
    .select()
    .from(mesureEau)
    .where(whereClause)
    .orderBy(desc(mesureEau.date), desc(mesureEau.id));

  const mesures =
    filtres.limit !== undefined ? query.limit(filtres.limit).all() : query.all();

  const cibles = listerCiblesEau(db);
  const cibleByParam = new Map<ParametreEau, ValeurCibleEauRecord>(
    cibles.map((c) => [c.parametre, c]),
  );

  return mesures.map((m) =>
    enrichirMesureEau(m, cibleByParam.get(m.parametre) ?? null),
  );
}

/**
 * F-TA-09 — Consultation consolidée de la maintenance aquaponique :
 * mesures d'eau (avec cibles, conformité et dernier relevé par paramètre),
 * distributions d'alimentation, réglages du distributeur (et réglage courant),
 * et apports de sels minéraux.
 */
export function consulterMaintenance(
  db: DbOrTx,
  filtresBruts: FiltresMaintenanceInput = {},
): MaintenanceSynthese {
  const filtres = filtresMaintenanceSchema.parse(filtresBruts);
  const ciblesEau = listerCiblesEau(db);
  const cibleByParam = new Map<ParametreEau, ValeurCibleEauRecord>(
    ciblesEau.map((c) => [c.parametre, c]),
  );

  const mesuresEau = listerMesuresEau(db, filtres);
  const distributions = listerDistributionsAlimentation(db, filtres);
  const reglages = listerReglagesDistributeur(db, filtres);
  const reglageCourant = obtenirReglageCourant(db);
  const apportsSels = listerApportsSels(db, filtres);

  const derniersRelevesParParametre = {} as Record<
    ParametreEau,
    MesureEauEnrichie | null
  >;
  for (const param of PARAMETRES_EAU) {
    const conditions: SQL[] = [eq(mesureEau.parametre, param)];
    if (filtres.dateDebut !== undefined) {
      conditions.push(gte(mesureEau.date, filtres.dateDebut));
    }
    if (filtres.dateFin !== undefined) {
      conditions.push(lte(mesureEau.date, filtres.dateFin));
    }
    const latest = db
      .select()
      .from(mesureEau)
      .where(and(...conditions))
      .orderBy(desc(mesureEau.date), desc(mesureEau.id))
      .limit(1)
      .get();

    derniersRelevesParParametre[param] = latest
      ? enrichirMesureEau(latest, cibleByParam.get(param) ?? null)
      : null;
  }

  return {
    mesuresEau,
    derniersRelevesParParametre,
    ciblesEau,
    distributions,
    reglages,
    reglageCourant,
    apportsSels,
  };
}
