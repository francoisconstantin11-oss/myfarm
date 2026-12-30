import { eq } from "drizzle-orm";
import {
  apportSelsMineraux,
  distributionAlimentation,
  groupePlants,
  mesureEau,
  plant,
  reglageDistributeur,
  tache,
  typeTache,
  valeurCibleEau,
} from "@/db/schema";
import type { ParametreEau } from "@/db/schema/00-enums";
import { enregistrerOperation } from "@/modules/tracabilite";
import {
  ConflictError,
  InvalidTransitionError,
  NotFoundError,
} from "@/shared/errors";
import {
  enrichirMesureEau,
  enrichirTache,
  obtenirCibleEauParParametre,
  obtenirReglageCourant,
  todayIso,
  type ApportSelsMinerauxRecord,
  type DbOrTx,
  type DistributionAlimentationEnrichie,
  type MesureEauEnrichie,
  type ReglageDistributeurRecord,
  type TacheEnrichie,
  type TacheRecord,
  type TypeTacheRecord,
  type ValeurCibleEauRecord,
} from "./queries";
import { calculerProchaineEcheance } from "./recurrence";
import {
  annulerTacheSchema,
  creerTypeTacheSchema,
  enregistrerApportSelsSchema,
  enregistrerDistributionAlimentationSchema,
  enregistrerMesureEauSchema,
  enregistrerReglageDistributeurSchema,
  modifierTacheSchema,
  modifierTypeTacheSchema,
  planifierTacheSchema,
  realiserTacheSchema,
  upsertCibleEauSchema,
  type AnnulerTacheInput,
  type CreerTypeTacheInput,
  type EnregistrerApportSelsInput,
  type EnregistrerDistributionAlimentationInput,
  type EnregistrerMesureEauInput,
  type EnregistrerReglageDistributeurInput,
  type ModifierTacheInput,
  type ModifierTypeTacheInput,
  type PlanifierTacheInput,
  type RealiserTacheInput,
  type UpsertCibleEauInput,
} from "./schemas";

function getSqliteErrorCode(err: unknown): string | undefined {
  if (typeof err === "object" && err !== null && "code" in err) {
    const code = (err as { code?: unknown }).code;
    return typeof code === "string" ? code : undefined;
  }
  return undefined;
}

function isForeignKeyConstraintError(err: unknown): boolean {
  const code = getSqliteErrorCode(err);
  if (code === "SQLITE_CONSTRAINT_FOREIGNKEY") {
    return true;
  }
  if (
    code === "SQLITE_CONSTRAINT_TRIGGER" &&
    err instanceof Error &&
    err.message.includes("FOREIGN KEY")
  ) {
    return true;
  }
  return false;
}

export interface RealiserTacheResult {
  tache: TacheEnrichie;
  prochaineOccurrence: TacheEnrichie | null;
  journalId: number;
}

export interface AnnulerTacheResult {
  tache: TacheEnrichie;
  journalId: number;
}

// ============================================================================
// F-TA-01 — CRUD Type de tâche
// ============================================================================

export function creerTypeTache(
  db: DbOrTx,
  input: CreerTypeTacheInput,
): TypeTacheRecord {
  const parsed = creerTypeTacheSchema.parse(input);
  try {
    return db
      .insert(typeTache)
      .values({ nom: parsed.nom })
      .returning()
      .get();
  } catch (err) {
    if (getSqliteErrorCode(err) === "SQLITE_CONSTRAINT_UNIQUE") {
      throw new ConflictError(
        `Un type de tâche nommé « ${parsed.nom} » existe déjà.`,
      );
    }
    throw err;
  }
}

export function modifierTypeTache(
  db: DbOrTx,
  id: number,
  input: ModifierTypeTacheInput,
): TypeTacheRecord {
  const parsed = modifierTypeTacheSchema.parse(input);
  const existant = db
    .select()
    .from(typeTache)
    .where(eq(typeTache.id, id))
    .get();

  if (!existant) {
    throw new NotFoundError(`Type de tâche introuvable (id=${id}).`);
  }

  try {
    return db
      .update(typeTache)
      .set({ nom: parsed.nom })
      .where(eq(typeTache.id, id))
      .returning()
      .get();
  } catch (err) {
    if (getSqliteErrorCode(err) === "SQLITE_CONSTRAINT_UNIQUE") {
      throw new ConflictError(
        `Un type de tâche nommé « ${parsed.nom} » existe déjà.`,
      );
    }
    throw err;
  }
}

export function supprimerTypeTache(db: DbOrTx, id: number): TypeTacheRecord {
  const existant = db
    .select()
    .from(typeTache)
    .where(eq(typeTache.id, id))
    .get();

  if (!existant) {
    throw new NotFoundError(`Type de tâche introuvable (id=${id}).`);
  }

  try {
    db.delete(typeTache).where(eq(typeTache.id, id)).run();
    return existant;
  } catch (err) {
    if (isForeignKeyConstraintError(err)) {
      throw new ConflictError(
        `Impossible de supprimer le type de tâche « ${existant.nom} » car il est référencé par au moins une tâche.`,
      );
    }
    throw err;
  }
}

// ============================================================================
// F-TA-02 — Planifier / modifier / supprimer une tâche
// ============================================================================

function verifierReferencesTache(
  db: DbOrTx,
  params: {
    typeId: number;
    cible: "plant" | "groupe" | "système";
    ciblePlantId: number | null;
    cibleGroupeId: number | null;
  },
): TypeTacheRecord {
  const typeRow = db
    .select()
    .from(typeTache)
    .where(eq(typeTache.id, params.typeId))
    .get();
  if (!typeRow) {
    throw new NotFoundError(
      `Type de tâche introuvable (id=${params.typeId}).`,
    );
  }

  if (params.cible === "plant" && params.ciblePlantId !== null) {
    const plantRow = db
      .select({ id: plant.id })
      .from(plant)
      .where(eq(plant.id, params.ciblePlantId))
      .get();
    if (!plantRow) {
      throw new NotFoundError(
        `Plant cible introuvable (id=${params.ciblePlantId}).`,
      );
    }
  }

  if (params.cible === "groupe" && params.cibleGroupeId !== null) {
    const groupeRow = db
      .select({ id: groupePlants.id })
      .from(groupePlants)
      .where(eq(groupePlants.id, params.cibleGroupeId))
      .get();
    if (!groupeRow) {
      throw new NotFoundError(
        `Groupe de plants cible introuvable (id=${params.cibleGroupeId}).`,
      );
    }
  }

  return typeRow;
}

export function planifierTache(
  db: DbOrTx,
  input: PlanifierTacheInput,
): TacheEnrichie {
  const parsed = planifierTacheSchema.parse(input);
  const ciblePlantId =
    parsed.cible === "plant" ? (parsed.ciblePlantId ?? null) : null;
  const cibleGroupeId =
    parsed.cible === "groupe" ? (parsed.cibleGroupeId ?? null) : null;
  const frequence = parsed.recurrente ? (parsed.frequence ?? null) : null;

  const typeRow = verifierReferencesTache(db, {
    typeId: parsed.typeId,
    cible: parsed.cible,
    ciblePlantId,
    cibleGroupeId,
  });

  const created = db
    .insert(tache)
    .values({
      typeId: parsed.typeId,
      cible: parsed.cible,
      ciblePlantId,
      cibleGroupeId,
      datePrevue: parsed.datePrevue,
      statut: "à faire",
      dateRealisation: null,
      observations: parsed.observations ?? null,
      recurrente: parsed.recurrente,
      frequence,
    })
    .returning()
    .get();

  return enrichirTache(created, typeRow.nom);
}

export function modifierTache(
  db: DbOrTx,
  id: number,
  input: ModifierTacheInput,
): TacheEnrichie {
  const parsed = modifierTacheSchema.parse(input);

  const existante = db.select().from(tache).where(eq(tache.id, id)).get();
  if (!existante) {
    throw new NotFoundError(`Tâche introuvable (id=${id}).`);
  }
  if (existante.statut !== "à faire") {
    throw new InvalidTransitionError(
      `Impossible de modifier la tâche #${id} : statut actuel « ${existante.statut} ».`,
    );
  }

  const merged = {
    typeId: parsed.typeId ?? existante.typeId,
    cible: parsed.cible ?? existante.cible,
    ciblePlantId:
      parsed.ciblePlantId !== undefined
        ? parsed.ciblePlantId
        : existante.ciblePlantId,
    cibleGroupeId:
      parsed.cibleGroupeId !== undefined
        ? parsed.cibleGroupeId
        : existante.cibleGroupeId,
    datePrevue: parsed.datePrevue ?? existante.datePrevue,
    observations:
      parsed.observations !== undefined
        ? parsed.observations
        : existante.observations,
    recurrente: parsed.recurrente ?? existante.recurrente,
    frequence:
      parsed.frequence !== undefined ? parsed.frequence : existante.frequence,
  };

  // Revalide les contraintes conditionnelles sur l'état fusionné
  const validated = planifierTacheSchema.parse(merged);

  const ciblePlantId =
    validated.cible === "plant" ? (validated.ciblePlantId ?? null) : null;
  const cibleGroupeId =
    validated.cible === "groupe" ? (validated.cibleGroupeId ?? null) : null;
  const frequence = validated.recurrente ? (validated.frequence ?? null) : null;

  const typeRow = verifierReferencesTache(db, {
    typeId: validated.typeId,
    cible: validated.cible,
    ciblePlantId,
    cibleGroupeId,
  });

  const updated = db
    .update(tache)
    .set({
      typeId: validated.typeId,
      cible: validated.cible,
      ciblePlantId,
      cibleGroupeId,
      datePrevue: validated.datePrevue,
      observations: validated.observations ?? null,
      recurrente: validated.recurrente,
      frequence,
    })
    .where(eq(tache.id, id))
    .returning()
    .get();

  return enrichirTache(updated, typeRow.nom);
}

export function supprimerTache(db: DbOrTx, id: number): TacheRecord {
  const existante = db.select().from(tache).where(eq(tache.id, id)).get();
  if (!existante) {
    throw new NotFoundError(`Tâche introuvable (id=${id}).`);
  }

  db.delete(tache).where(eq(tache.id, id)).run();
  return existante;
}

// ============================================================================
// F-TA-03 — Réaliser / annuler une tâche (atomique + journal + récurrence)
// ============================================================================

export function realiserTache(
  db: DbOrTx,
  id: number,
  input: RealiserTacheInput,
): RealiserTacheResult {
  const parsed = realiserTacheSchema.parse(input);

  return db.transaction((tx) => {
    const row = tx
      .select({ tache, typeNom: typeTache.nom })
      .from(tache)
      .innerJoin(typeTache, eq(tache.typeId, typeTache.id))
      .where(eq(tache.id, id))
      .get();

    if (!row) {
      throw new NotFoundError(`Tâche introuvable (id=${id}).`);
    }
    if (row.tache.statut !== "à faire") {
      throw new InvalidTransitionError(
        `Impossible de réaliser la tâche #${id} : statut actuel « ${row.tache.statut} ».`,
      );
    }

    const nextObservations =
      parsed.observations !== undefined
        ? parsed.observations
        : row.tache.observations;

    const updated = tx
      .update(tache)
      .set({
        statut: "faite",
        dateRealisation: parsed.dateRealisation,
        observations: nextObservations,
      })
      .where(eq(tache.id, id))
      .returning()
      .get();

    let prochaineOccurrence: TacheEnrichie | null = null;
    if (row.tache.recurrente && row.tache.frequence) {
      const prochaineDate = calculerProchaineEcheance(
        parsed.dateRealisation,
        row.tache.frequence,
      );
      const nextRow = tx
        .insert(tache)
        .values({
          typeId: row.tache.typeId,
          cible: row.tache.cible,
          ciblePlantId: row.tache.ciblePlantId,
          cibleGroupeId: row.tache.cibleGroupeId,
          datePrevue: prochaineDate,
          statut: "à faire",
          dateRealisation: null,
          observations: null,
          recurrente: true,
          frequence: row.tache.frequence,
        })
        .returning()
        .get();
      prochaineOccurrence = enrichirTache(nextRow, row.typeNom);
    }

    const detailsParts = [
      `Tâche réalisée : ${row.typeNom} (cible : ${row.tache.cible})`,
    ];
    if (nextObservations) {
      detailsParts.push(nextObservations);
    }

    const journal = enregistrerOperation(tx, {
      date: parsed.dateRealisation,
      typeOperation: "maintenance",
      details: detailsParts.join(" — "),
      resultat: prochaineOccurrence
        ? `Faite ; prochaine échéance le ${prochaineOccurrence.datePrevue}`
        : "Faite",
      operationSource: `tache:${id}`,
    });

    return {
      tache: enrichirTache(updated, row.typeNom),
      prochaineOccurrence,
      journalId: journal.id,
    };
  });
}

export function annulerTache(
  db: DbOrTx,
  id: number,
  input: AnnulerTacheInput = {},
): AnnulerTacheResult {
  const parsed = annulerTacheSchema.parse(input);

  return db.transaction((tx) => {
    const row = tx
      .select({ tache, typeNom: typeTache.nom })
      .from(tache)
      .innerJoin(typeTache, eq(tache.typeId, typeTache.id))
      .where(eq(tache.id, id))
      .get();

    if (!row) {
      throw new NotFoundError(`Tâche introuvable (id=${id}).`);
    }
    if (row.tache.statut !== "à faire") {
      throw new InvalidTransitionError(
        `Impossible d'annuler la tâche #${id} : statut actuel « ${row.tache.statut} ».`,
      );
    }

    const nextObservations =
      parsed.observations !== undefined
        ? parsed.observations
        : row.tache.observations;

    const updated = tx
      .update(tache)
      .set({
        statut: "annulée",
        dateRealisation: null,
        observations: nextObservations,
      })
      .where(eq(tache.id, id))
      .returning()
      .get();

    const detailsParts = [
      `Tâche annulée : ${row.typeNom} (cible : ${row.tache.cible})`,
    ];
    if (nextObservations) {
      detailsParts.push(nextObservations);
    }

    const journal = enregistrerOperation(tx, {
      date: parsed.date ?? todayIso(),
      typeOperation: "maintenance",
      details: detailsParts.join(" — "),
      resultat: "Annulée",
      operationSource: `tache:${id}`,
    });

    return {
      tache: enrichirTache(updated, row.typeNom),
      journalId: journal.id,
    };
  });
}

// ============================================================================
// F-TA-05 — Enregistrer une distribution d'alimentation
// ============================================================================

export function enregistrerDistributionAlimentation(
  db: DbOrTx,
  input: EnregistrerDistributionAlimentationInput,
): DistributionAlimentationEnrichie {
  const parsed = enregistrerDistributionAlimentationSchema.parse(input);

  return db.transaction((tx) => {
    let reglageAssocie: ReglageDistributeurRecord | null = null;

    if (parsed.reglageId !== undefined && parsed.reglageId !== null) {
      const found = tx
        .select()
        .from(reglageDistributeur)
        .where(eq(reglageDistributeur.id, parsed.reglageId))
        .get();
      if (!found) {
        throw new NotFoundError(
          `Réglage du distributeur introuvable (id=${parsed.reglageId}).`,
        );
      }
      reglageAssocie = found;
    } else if (parsed.reglageId === undefined) {
      // Rattachement automatique au dernier réglage courant s'il existe
      reglageAssocie = obtenirReglageCourant(tx);
    }

    const created = tx
      .insert(distributionAlimentation)
      .values({
        date: parsed.date,
        quantiteChargee: parsed.quantiteChargee,
        quantiteDistribuee: parsed.quantiteDistribuee ?? null,
        reglageId: reglageAssocie?.id ?? null,
      })
      .returning()
      .get();

    const detailsParts = [`Chargé : ${parsed.quantiteChargee} g`];
    if (parsed.quantiteDistribuee !== undefined && parsed.quantiteDistribuee !== null) {
      detailsParts.push(`Distribué : ${parsed.quantiteDistribuee} g`);
    }
    if (reglageAssocie) {
      detailsParts.push(`Réglage : ${reglageAssocie.valeur} g`);
    }

    enregistrerOperation(tx, {
      date: parsed.date,
      typeOperation: "distribution d'alimentation",
      details: `Distribution d'alimentation — ${detailsParts.join(", ")}`,
      resultat:
        parsed.quantiteDistribuee !== undefined &&
        parsed.quantiteDistribuee !== null
          ? `${parsed.quantiteDistribuee} g distribués`
          : `${parsed.quantiteChargee} g chargés`,
      operationSource: `distribution:${created.id}`,
    });

    return {
      ...created,
      reglage: reglageAssocie,
    };
  });
}

// ============================================================================
// F-TA-06 — Enregistrer un réglage du distributeur
// ============================================================================

export function enregistrerReglageDistributeur(
  db: DbOrTx,
  input: EnregistrerReglageDistributeurInput,
): ReglageDistributeurRecord {
  const parsed = enregistrerReglageDistributeurSchema.parse(input);

  return db.transaction((tx) => {
    const created = tx
      .insert(reglageDistributeur)
      .values({
        date: parsed.date,
        valeur: parsed.valeur,
      })
      .returning()
      .get();

    enregistrerOperation(tx, {
      date: parsed.date,
      typeOperation: "maintenance",
      details: `Nouveau réglage du distributeur automatique : ${parsed.valeur} g`,
      resultat: `${parsed.valeur} g`,
      operationSource: `reglage:${created.id}`,
    });

    return created;
  });
}

// ============================================================================
// F-TA-07 — Enregistrer un apport de sels minéraux
// ============================================================================

export function enregistrerApportSels(
  db: DbOrTx,
  input: EnregistrerApportSelsInput,
): ApportSelsMinerauxRecord {
  const parsed = enregistrerApportSelsSchema.parse(input);

  return db.transaction((tx) => {
    const created = tx
      .insert(apportSelsMineraux)
      .values({
        date: parsed.date,
        quantiteK: parsed.quantiteK,
        quantiteMg: parsed.quantiteMg,
        quantiteFe: parsed.quantiteFe,
      })
      .returning()
      .get();

    enregistrerOperation(tx, {
      date: parsed.date,
      typeOperation: "apport de sels minéraux",
      details: `Apport de sels minéraux (K=${parsed.quantiteK} g, Mg=${parsed.quantiteMg} g, Fe=${parsed.quantiteFe} g)`,
      resultat: `K ${parsed.quantiteK} g / Mg ${parsed.quantiteMg} g / Fe ${parsed.quantiteFe} g`,
      operationSource: `apport_sels:${created.id}`,
    });

    return created;
  });
}

// ============================================================================
// F-TA-08 — Enregistrer une mesure d'eau
// ============================================================================

export function enregistrerMesureEau(
  db: DbOrTx,
  input: EnregistrerMesureEauInput,
): MesureEauEnrichie {
  const parsed = enregistrerMesureEauSchema.parse(input);

  return db.transaction((tx) => {
    const created = tx
      .insert(mesureEau)
      .values({
        date: parsed.date,
        parametre: parsed.parametre,
        valeur: parsed.valeur,
        typeTest: parsed.typeTest,
      })
      .returning()
      .get();

    const cible = obtenirCibleEauParParametre(tx, parsed.parametre);
    const enrichie = enrichirMesureEau(created, cible);

    const unite = cible?.unite ? ` ${cible.unite}` : "";
    const statutConformite = enrichie.conformite
      ? ` (${enrichie.conformite})`
      : "";

    enregistrerOperation(tx, {
      date: parsed.date,
      typeOperation: "mesure d'eau",
      details: `Mesure ${parsed.parametre} (${parsed.typeTest})`,
      resultat: `${parsed.valeur}${unite}${statutConformite}`,
      operationSource: `mesure_eau:${created.id}`,
    });

    return enrichie;
  });
}

// ============================================================================
// F-TA-10 — CRUD Valeur cible de paramètre d'eau
// ============================================================================

export function upsertCibleEau(
  db: DbOrTx,
  input: UpsertCibleEauInput,
): ValeurCibleEauRecord {
  const parsed = upsertCibleEauSchema.parse(input);
  const valeurMin = parsed.valeurMin ?? null;
  const valeurMax = parsed.valeurMax ?? null;

  const existante = db
    .select()
    .from(valeurCibleEau)
    .where(eq(valeurCibleEau.parametre, parsed.parametre))
    .get();

  if (existante) {
    return db
      .update(valeurCibleEau)
      .set({
        valeurMin,
        valeurMax,
        unite: parsed.unite !== undefined ? parsed.unite : existante.unite,
      })
      .where(eq(valeurCibleEau.id, existante.id))
      .returning()
      .get();
  }

  return db
    .insert(valeurCibleEau)
    .values({
      parametre: parsed.parametre,
      valeurMin,
      valeurMax,
      unite: parsed.unite ?? null,
    })
    .returning()
    .get();
}

export function supprimerCibleEau(
  db: DbOrTx,
  parametreOuId: ParametreEau | number,
): ValeurCibleEauRecord {
  const existante =
    typeof parametreOuId === "number"
      ? db
          .select()
          .from(valeurCibleEau)
          .where(eq(valeurCibleEau.id, parametreOuId))
          .get()
      : db
          .select()
          .from(valeurCibleEau)
          .where(eq(valeurCibleEau.parametre, parametreOuId))
          .get();

  if (!existante) {
    throw new NotFoundError(
      `Valeur cible d'eau introuvable (${parametreOuId}).`,
    );
  }

  db.delete(valeurCibleEau).where(eq(valeurCibleEau.id, existante.id)).run();
  return existante;
}
