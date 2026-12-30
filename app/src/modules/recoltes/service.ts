import { eq } from "drizzle-orm";
import {
  culture,
  gaspillage,
  groupePlants,
  motifGaspillage,
  plant,
  recolte,
  variete,
} from "@/db/schema";
import type { EtatPlant, UniteRecolte } from "@/db/schema/00-enums";
import { todayIso, type DbOrTx } from "@/modules/emplacements";
import {
  enregistrerArrachageGroupe,
  enregistrerArrachagePlant,
  type ArrachageGroupeResult,
  type ArrachagePlantResult,
} from "@/modules/plants";
import {
  enregistrerOperation,
  type JournalOperationRecord,
} from "@/modules/tracabilite";
import {
  ConflictError,
  InvalidTransitionError,
  NotFoundError,
  ValidationError,
} from "@/shared/errors";
import type {
  GaspillageRecord,
  MotifGaspillageRecord,
  RecolteRecord,
} from "./queries";
import {
  creerMotifGaspillageSchema,
  enregistrerGaspillageSchema,
  enregistrerRecolteSchema,
  modifierMotifGaspillageSchema,
  type CreerMotifGaspillageInput,
  type EnregistrerGaspillageInput,
  type EnregistrerRecolteInput,
  type ModifierMotifGaspillageInput,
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
  if (code === "SQLITE_CONSTRAINT_FOREIGNKEY") return true;
  if (
    code === "SQLITE_CONSTRAINT_TRIGGER" &&
    err instanceof Error &&
    err.message.includes("FOREIGN KEY")
  ) {
    return true;
  }
  return false;
}

// ============================================================================
// F-RE-01 — Enregistrer une récolte
// ============================================================================

export interface EnregistrerRecolteResult {
  recolte: RecolteRecord;
  uniteRecolte: UniteRecolte;
  varieteNom: string;
  cultureNom: string;
  cibleEtatApres: EtatPlant;
  arrachage: ArrachagePlantResult | ArrachageGroupeResult | null;
  journalEntry: JournalOperationRecord;
}

export function enregistrerRecolte(
  dbOrTx: DbOrTx,
  input: EnregistrerRecolteInput,
): EnregistrerRecolteResult {
  const parsed = enregistrerRecolteSchema.parse(input);
  const date = parsed.date ?? todayIso();
  const arracherApres = parsed.arracherApres ?? false;

  return dbOrTx.transaction((tx) => {
    if (parsed.plantId != null) {
      const cible = tx
        .select({
          plant,
          varieteNom: variete.nom,
          cultureNom: culture.nom,
          uniteRecolte: culture.uniteRecolte,
        })
        .from(plant)
        .innerJoin(variete, eq(plant.varieteId, variete.id))
        .innerJoin(culture, eq(variete.cultureId, culture.id))
        .where(eq(plant.id, parsed.plantId))
        .get();

      if (!cible) {
        throw new NotFoundError(`Plant introuvable (id=${parsed.plantId}).`);
      }

      if (cible.plant.etat === "arraché") {
        throw new InvalidTransitionError(
          `Impossible d'enregistrer une récolte sur le plant #${cible.plant.id} car il est déjà arraché.`,
          { plantId: cible.plant.id, etatCourant: cible.plant.etat },
        );
      }

      const created = tx
        .insert(recolte)
        .values({
          plantId: cible.plant.id,
          groupeId: null,
          date,
          quantite: parsed.quantite,
          type: parsed.type,
        })
        .returning()
        .get();

      const journalEntry = enregistrerOperation(tx, {
        date,
        typeOperation: "récolte",
        details: `Récolte (${parsed.type}) sur le plant #${cible.plant.id} (${cible.varieteNom})`,
        resultat: `${parsed.quantite} ${cible.uniteRecolte}`,
        operationSource: `recolte:${created.id}`,
      });

      let arrachage: ArrachagePlantResult | null = null;
      let cibleEtatApres: EtatPlant = cible.plant.etat;

      if (arracherApres) {
        arrachage = enregistrerArrachagePlant(tx, cible.plant.id, {
          date,
          motif: "Récolte finale",
        });
        cibleEtatApres = arrachage.plant.etat;
      }

      return {
        recolte: created,
        uniteRecolte: cible.uniteRecolte,
        varieteNom: cible.varieteNom,
        cultureNom: cible.cultureNom,
        cibleEtatApres,
        arrachage,
        journalEntry,
      };
    }

    // Cible = groupe de plants
    const groupeId = parsed.groupeId!;
    const cible = tx
      .select({
        groupe: groupePlants,
        varieteNom: variete.nom,
        cultureNom: culture.nom,
        uniteRecolte: culture.uniteRecolte,
      })
      .from(groupePlants)
      .innerJoin(variete, eq(groupePlants.varieteId, variete.id))
      .innerJoin(culture, eq(variete.cultureId, culture.id))
      .where(eq(groupePlants.id, groupeId))
      .get();

    if (!cible) {
      throw new NotFoundError(`Groupe de plants introuvable (id=${groupeId}).`);
    }

    if (cible.groupe.etat === "arraché") {
      throw new InvalidTransitionError(
        `Impossible d'enregistrer une récolte sur le groupe #${cible.groupe.id} car il est déjà arraché.`,
        { groupeId: cible.groupe.id, etatCourant: cible.groupe.etat },
      );
    }

    const created = tx
      .insert(recolte)
      .values({
        plantId: null,
        groupeId: cible.groupe.id,
        date,
        quantite: parsed.quantite,
        type: parsed.type,
      })
      .returning()
      .get();

    const journalEntry = enregistrerOperation(tx, {
      date,
      typeOperation: "récolte",
      details: `Récolte (${parsed.type}) sur le groupe #${cible.groupe.id} (${cible.varieteNom})`,
      resultat: `${parsed.quantite} ${cible.uniteRecolte}`,
      operationSource: `recolte:${created.id}`,
    });

    let arrachage: ArrachageGroupeResult | null = null;
    let cibleEtatApres: EtatPlant = cible.groupe.etat;

    if (arracherApres) {
      arrachage = enregistrerArrachageGroupe(tx, cible.groupe.id, {
        date,
        motif: "Récolte finale",
      });
      cibleEtatApres = arrachage.groupe.etat;
    }

    return {
      recolte: created,
      uniteRecolte: cible.uniteRecolte,
      varieteNom: cible.varieteNom,
      cultureNom: cible.cultureNom,
      cibleEtatApres,
      arrachage,
      journalEntry,
    };
  });
}

// ============================================================================
// F-RE-02 — Enregistrer un gaspillage
// ============================================================================

export interface EnregistrerGaspillageResult {
  gaspillage: GaspillageRecord;
  uniteRecolte: UniteRecolte;
  varieteNom: string;
  cultureNom: string;
  motifNom: string;
  journalEntry: JournalOperationRecord;
}

export function enregistrerGaspillage(
  dbOrTx: DbOrTx,
  input: EnregistrerGaspillageInput,
): EnregistrerGaspillageResult {
  const parsed = enregistrerGaspillageSchema.parse(input);
  const date = parsed.date ?? todayIso();

  return dbOrTx.transaction((tx) => {
    const varRow = tx
      .select({
        id: variete.id,
        nom: variete.nom,
        cultureNom: culture.nom,
        uniteRecolte: culture.uniteRecolte,
      })
      .from(variete)
      .innerJoin(culture, eq(variete.cultureId, culture.id))
      .where(eq(variete.id, parsed.varieteId))
      .get();

    if (!varRow) {
      throw new NotFoundError(`Variété introuvable (id=${parsed.varieteId}).`);
    }

    const motifRow = tx
      .select()
      .from(motifGaspillage)
      .where(eq(motifGaspillage.id, parsed.motifId))
      .get();

    if (!motifRow) {
      throw new NotFoundError(
        `Motif de gaspillage introuvable (id=${parsed.motifId}).`,
      );
    }

    if (parsed.plantId != null) {
      const plantRow = tx
        .select({ id: plant.id, varieteId: plant.varieteId })
        .from(plant)
        .where(eq(plant.id, parsed.plantId))
        .get();

      if (!plantRow) {
        throw new NotFoundError(`Plant introuvable (id=${parsed.plantId}).`);
      }

      if (plantRow.varieteId !== parsed.varieteId) {
        throw new ValidationError(
          `Le plant #${plantRow.id} n'appartient pas à la variété « ${varRow.nom} ».`,
        );
      }
    }

    const created = tx
      .insert(gaspillage)
      .values({
        date,
        varieteId: varRow.id,
        quantite: parsed.quantite,
        motifId: motifRow.id,
        plantId: parsed.plantId ?? null,
      })
      .returning()
      .get();

    const journalEntry = enregistrerOperation(tx, {
      date,
      typeOperation: "récolte",
      details: `Gaspillage (${motifRow.nom}) — ${varRow.nom}${parsed.plantId ? ` (plant #${parsed.plantId})` : ""}`,
      resultat: `${parsed.quantite} ${varRow.uniteRecolte} perdu(s)`,
      operationSource: `gaspillage:${created.id}`,
    });

    return {
      gaspillage: created,
      uniteRecolte: varRow.uniteRecolte,
      varieteNom: varRow.nom,
      cultureNom: varRow.cultureNom,
      motifNom: motifRow.nom,
      journalEntry,
    };
  });
}

// ============================================================================
// F-RE-03 — CRUD Motif de gaspillage
// ============================================================================

export function creerMotifGaspillage(
  dbOrTx: DbOrTx,
  input: CreerMotifGaspillageInput,
): MotifGaspillageRecord {
  const parsed = creerMotifGaspillageSchema.parse(input);
  try {
    return dbOrTx
      .insert(motifGaspillage)
      .values({ nom: parsed.nom })
      .returning()
      .get();
  } catch (err) {
    if (getSqliteErrorCode(err) === "SQLITE_CONSTRAINT_UNIQUE") {
      throw new ConflictError(
        `Un motif de gaspillage nommé « ${parsed.nom} » existe déjà.`,
      );
    }
    throw err;
  }
}

export function modifierMotifGaspillage(
  dbOrTx: DbOrTx,
  id: number,
  input: ModifierMotifGaspillageInput,
): MotifGaspillageRecord {
  const parsed = modifierMotifGaspillageSchema.parse(input);
  const existing = dbOrTx
    .select()
    .from(motifGaspillage)
    .where(eq(motifGaspillage.id, id))
    .get();

  if (!existing) {
    throw new NotFoundError(`Motif de gaspillage introuvable (id=${id}).`);
  }

  try {
    return dbOrTx
      .update(motifGaspillage)
      .set({ nom: parsed.nom })
      .where(eq(motifGaspillage.id, id))
      .returning()
      .get();
  } catch (err) {
    if (getSqliteErrorCode(err) === "SQLITE_CONSTRAINT_UNIQUE") {
      throw new ConflictError(
        `Un motif de gaspillage nommé « ${parsed.nom} » existe déjà.`,
      );
    }
    throw err;
  }
}

export function supprimerMotifGaspillage(
  dbOrTx: DbOrTx,
  id: number,
): MotifGaspillageRecord {
  const existing = dbOrTx
    .select()
    .from(motifGaspillage)
    .where(eq(motifGaspillage.id, id))
    .get();

  if (!existing) {
    throw new NotFoundError(`Motif de gaspillage introuvable (id=${id}).`);
  }

  try {
    dbOrTx.delete(motifGaspillage).where(eq(motifGaspillage.id, id)).run();
    return existing;
  } catch (err) {
    if (isForeignKeyConstraintError(err)) {
      throw new ConflictError(
        `Impossible de supprimer le motif « ${existing.nom} » car il est utilisé par au moins un gaspillage.`,
      );
    }
    throw err;
  }
}
