import { eq } from "drizzle-orm";
import { campagne, journalOperations } from "@/db/schema";
import { ConflictError, NotFoundError, ValidationError } from "@/shared/errors";
import type { CampagneRecord, DbOrTx, JournalOperationRecord } from "./queries";
import {
  ajouterNoteLibreSchema,
  creerCampagneSchema,
  enregistrerOperationSchema,
  modifierCampagneSchema,
  type AjouterNoteLibreInput,
  type CreerCampagneInput,
  type EnregistrerOperationInput,
  type ModifierCampagneInput,
} from "./schemas";

function isSqliteErrorCode(err: unknown, code: string): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code?: unknown }).code === code
  );
}

/**
 * Helper transversal utilisable par tous les modules dans leur transaction Drizzle SQLite
 * pour journaliser automatiquement une opération métier.
 */
export function enregistrerOperation(
  dbOrTx: DbOrTx,
  input: EnregistrerOperationInput,
): JournalOperationRecord {
  const parsed = enregistrerOperationSchema.parse(input);

  const created = dbOrTx
    .insert(journalOperations)
    .values({
      date: parsed.date,
      typeOperation: parsed.typeOperation,
      details: parsed.details ?? null,
      resultat: parsed.resultat ?? null,
      operationSource: parsed.operationSource ?? null,
      createdAt: new Date().toISOString(),
    })
    .returning()
    .get();

  return created;
}

/**
 * F-TR-02 — Ajouter une note libre datée au journal des opérations.
 * Force `typeOperation = "note libre"` et `operationSource = null`.
 */
export function ajouterNoteLibre(
  dbOrTx: DbOrTx,
  input: AjouterNoteLibreInput,
): JournalOperationRecord {
  const parsed = ajouterNoteLibreSchema.parse(input);

  return enregistrerOperation(dbOrTx, {
    date: parsed.date,
    typeOperation: "note libre",
    details: parsed.details,
    resultat: parsed.resultat ?? null,
    operationSource: null,
  });
}

/**
 * F-TR-03 — Créer une campagne (bornes libres, défaut année civile, `dateDebut <= dateFin`).
 */
export function creerCampagne(
  dbOrTx: DbOrTx,
  input: CreerCampagneInput,
): CampagneRecord {
  const parsed = creerCampagneSchema.parse(input);

  try {
    return dbOrTx
      .insert(campagne)
      .values({
        nom: parsed.nom,
        dateDebut: parsed.dateDebut,
        dateFin: parsed.dateFin,
      })
      .returning()
      .get();
  } catch (err) {
    if (isSqliteErrorCode(err, "SQLITE_CONSTRAINT_UNIQUE")) {
      throw new ConflictError(
        `Une campagne nommée « ${parsed.nom} » existe déjà.`,
      );
    }
    throw err;
  }
}

/**
 * F-TR-03 — Modifier une campagne existante en garantissant `dateDebut <= dateFin`.
 */
export function modifierCampagne(
  dbOrTx: DbOrTx,
  id: number,
  input: ModifierCampagneInput,
): CampagneRecord {
  const parsed = modifierCampagneSchema.parse(input);

  const existante = dbOrTx
    .select()
    .from(campagne)
    .where(eq(campagne.id, id))
    .get();

  if (!existante) {
    throw new NotFoundError(`Campagne introuvable (id=${id}).`);
  }

  const nextNom = parsed.nom ?? existante.nom;
  const nextDateDebut = parsed.dateDebut ?? existante.dateDebut;
  const nextDateFin = parsed.dateFin ?? existante.dateFin;

  if (nextDateDebut > nextDateFin) {
    throw new ValidationError(
      "dateDebut doit être antérieure ou égale à dateFin.",
      { dateDebut: nextDateDebut, dateFin: nextDateFin },
    );
  }

  try {
    return dbOrTx
      .update(campagne)
      .set({
        nom: nextNom,
        dateDebut: nextDateDebut,
        dateFin: nextDateFin,
      })
      .where(eq(campagne.id, id))
      .returning()
      .get();
  } catch (err) {
    if (isSqliteErrorCode(err, "SQLITE_CONSTRAINT_UNIQUE")) {
      throw new ConflictError(
        `Une campagne nommée « ${nextNom} » existe déjà.`,
      );
    }
    throw err;
  }
}

/**
 * F-TR-03 — Supprimer une campagne (sans supprimer les entrées du journal).
 */
export function supprimerCampagne(
  dbOrTx: DbOrTx,
  id: number,
): CampagneRecord {
  const existante = dbOrTx
    .select()
    .from(campagne)
    .where(eq(campagne.id, id))
    .get();

  if (!existante) {
    throw new NotFoundError(`Campagne introuvable (id=${id}).`);
  }

  dbOrTx.delete(campagne).where(eq(campagne.id, id)).run();
  return existante;
}
