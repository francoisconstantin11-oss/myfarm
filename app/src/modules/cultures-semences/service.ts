import { eq } from "drizzle-orm";
import type { AppDatabase } from "@/db";
import {
  associationSymbiotique,
  consommableSemis,
  culture,
  emplacementAdapte,
  fournisseur,
  lotGraines,
  plant,
  variete,
} from "@/db/schema";
import { enregistrerOperation, type DbOrTx } from "@/modules/tracabilite";
import { ConflictError, NotFoundError, ValidationError } from "@/shared/errors";
import {
  type AssociationSymbiotiqueRecord,
  type ConsommableSemisRecord,
  type CultureRecord,
  type EmplacementAdapteRecord,
  type FournisseurRecord,
  type LotGrainesRecord,
  type VarieteRecord,
} from "./queries";
import {
  creerAssociationSymbiotiqueSchema,
  creerConsommableSchema,
  creerCultureSchema,
  creerEmplacementAdapteSchema,
  creerFournisseurSchema,
  creerLotGrainesSchema,
  creerLotProductionInterneSchema,
  creerVarieteSchema,
  modifierAssociationSymbiotiqueSchema,
  modifierConsommableSchema,
  modifierCultureSchema,
  modifierEmplacementAdapteSchema,
  modifierFournisseurSchema,
  modifierLotGrainesSchema,
  modifierVarieteSchema,
  remplacerEmplacementsAdaptesSchema,
  type CreerAssociationSymbiotiqueInput,
  type CreerConsommableInput,
  type CreerCultureInput,
  type CreerEmplacementAdapteInput,
  type CreerFournisseurInput,
  type CreerLotGrainesInput,
  type CreerLotProductionInterneInput,
  type CreerVarieteInput,
  type ModifierAssociationSymbiotiqueInput,
  type ModifierConsommableInput,
  type ModifierCultureInput,
  type ModifierEmplacementAdapteInput,
  type ModifierFournisseurInput,
  type ModifierLotGrainesInput,
  type ModifierVarieteInput,
  type RemplacerEmplacementsAdaptesInput,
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

// ============================================================================
// F-CS-01 — CRUD Culture
// ============================================================================

export function creerCulture(
  db: DbOrTx,
  input: CreerCultureInput,
): CultureRecord {
  const parsed = creerCultureSchema.parse(input);
  try {
    return db
      .insert(culture)
      .values({
        nom: parsed.nom,
        uniteRecolte: parsed.uniteRecolte,
      })
      .returning()
      .get();
  } catch (err) {
    if (getSqliteErrorCode(err) === "SQLITE_CONSTRAINT_UNIQUE") {
      throw new ConflictError(
        `Une culture nommée « ${parsed.nom} » existe déjà.`,
      );
    }
    throw err;
  }
}

export function modifierCulture(
  db: DbOrTx,
  id: number,
  input: ModifierCultureInput,
): CultureRecord {
  const parsed = modifierCultureSchema.parse(input);

  const existante = db.select().from(culture).where(eq(culture.id, id)).get();
  if (!existante) {
    throw new NotFoundError(`Culture introuvable (id=${id}).`);
  }

  try {
    return db
      .update(culture)
      .set({
        nom: parsed.nom ?? existante.nom,
        uniteRecolte: parsed.uniteRecolte ?? existante.uniteRecolte,
      })
      .where(eq(culture.id, id))
      .returning()
      .get();
  } catch (err) {
    if (getSqliteErrorCode(err) === "SQLITE_CONSTRAINT_UNIQUE") {
      throw new ConflictError(
        `Une culture nommée « ${parsed.nom ?? existante.nom} » existe déjà.`,
      );
    }
    throw err;
  }
}

export function supprimerCulture(db: DbOrTx, id: number): CultureRecord {
  const existante = db.select().from(culture).where(eq(culture.id, id)).get();
  if (!existante) {
    throw new NotFoundError(`Culture introuvable (id=${id}).`);
  }

  try {
    db.delete(culture).where(eq(culture.id, id)).run();
    return existante;
  } catch (err) {
    if (isForeignKeyConstraintError(err)) {
      throw new ConflictError(
        `Impossible de supprimer la culture « ${existante.nom} » car elle est encore référencée par au moins une variété.`,
      );
    }
    throw err;
  }
}

// ============================================================================
// F-CS-02 — CRUD Emplacement adapté
// ============================================================================

export function creerEmplacementAdapte(
  db: DbOrTx,
  input: CreerEmplacementAdapteInput,
): EmplacementAdapteRecord {
  const parsed = creerEmplacementAdapteSchema.parse(input);

  const cult = db
    .select({ id: culture.id })
    .from(culture)
    .where(eq(culture.id, parsed.cultureId))
    .get();
  if (!cult) {
    throw new NotFoundError(`Culture introuvable (id=${parsed.cultureId}).`);
  }

  try {
    return db
      .insert(emplacementAdapte)
      .values({
        cultureId: parsed.cultureId,
        typeEmplacement: parsed.typeEmplacement,
        preference: parsed.preference,
      })
      .returning()
      .get();
  } catch (err) {
    if (getSqliteErrorCode(err) === "SQLITE_CONSTRAINT_UNIQUE") {
      throw new ConflictError(
        "Un emplacement adapté avec ce type ou cet ordre de préférence existe déjà pour cette culture.",
      );
    }
    throw err;
  }
}

export function modifierEmplacementAdapte(
  db: DbOrTx,
  id: number,
  input: ModifierEmplacementAdapteInput,
): EmplacementAdapteRecord {
  const parsed = modifierEmplacementAdapteSchema.parse(input);

  const existant = db
    .select()
    .from(emplacementAdapte)
    .where(eq(emplacementAdapte.id, id))
    .get();
  if (!existant) {
    throw new NotFoundError(`Emplacement adapté introuvable (id=${id}).`);
  }

  try {
    return db
      .update(emplacementAdapte)
      .set({
        typeEmplacement: parsed.typeEmplacement ?? existant.typeEmplacement,
        preference: parsed.preference ?? existant.preference,
      })
      .where(eq(emplacementAdapte.id, id))
      .returning()
      .get();
  } catch (err) {
    if (getSqliteErrorCode(err) === "SQLITE_CONSTRAINT_UNIQUE") {
      throw new ConflictError(
        "Un emplacement adapté avec ce type ou cet ordre de préférence existe déjà pour cette culture.",
      );
    }
    throw err;
  }
}

export function supprimerEmplacementAdapte(
  db: DbOrTx,
  id: number,
): EmplacementAdapteRecord {
  const existant = db
    .select()
    .from(emplacementAdapte)
    .where(eq(emplacementAdapte.id, id))
    .get();
  if (!existant) {
    throw new NotFoundError(`Emplacement adapté introuvable (id=${id}).`);
  }

  db.delete(emplacementAdapte).where(eq(emplacementAdapte.id, id)).run();
  return existant;
}

export function remplacerEmplacementsAdaptes(
  db: AppDatabase,
  cultureId: number,
  input: RemplacerEmplacementsAdaptesInput,
): EmplacementAdapteRecord[] {
  const parsed = remplacerEmplacementsAdaptesSchema.parse(input);

  return db.transaction((tx) => {
    const cult = tx
      .select({ id: culture.id })
      .from(culture)
      .where(eq(culture.id, cultureId))
      .get();
    if (!cult) {
      throw new NotFoundError(`Culture introuvable (id=${cultureId}).`);
    }

    tx.delete(emplacementAdapte)
      .where(eq(emplacementAdapte.cultureId, cultureId))
      .run();

    const created: EmplacementAdapteRecord[] = [];
    for (const emp of parsed.emplacements) {
      const row = tx
        .insert(emplacementAdapte)
        .values({
          cultureId,
          typeEmplacement: emp.typeEmplacement,
          preference: emp.preference,
        })
        .returning()
        .get();
      created.push(row);
    }

    return created.sort((a, b) => a.preference - b.preference);
  });
}

// ============================================================================
// F-CS-03 — CRUD Variété
// ============================================================================

export function creerVariete(
  db: DbOrTx,
  input: CreerVarieteInput,
): VarieteRecord {
  const parsed = creerVarieteSchema.parse(input);

  const cult = db
    .select({ id: culture.id })
    .from(culture)
    .where(eq(culture.id, parsed.cultureId))
    .get();
  if (!cult) {
    throw new NotFoundError(`Culture introuvable (id=${parsed.cultureId}).`);
  }

  try {
    return db
      .insert(variete)
      .values({
        nom: parsed.nom,
        cultureId: parsed.cultureId,
        periodeSemis: parsed.periodeSemis ?? null,
        periodeRecolte: parsed.periodeRecolte ?? null,
        temperatureGerminationMin: parsed.temperatureGerminationMin ?? null,
        temperatureGerminationMax: parsed.temperatureGerminationMax ?? null,
        eclairageGermination: parsed.eclairageGermination ?? null,
        dureeGerminationMin: parsed.dureeGerminationMin ?? null,
        dureeGerminationMax: parsed.dureeGerminationMax ?? null,
      })
      .returning()
      .get();
  } catch (err) {
    if (getSqliteErrorCode(err) === "SQLITE_CONSTRAINT_UNIQUE") {
      throw new ConflictError(
        `La variété « ${parsed.nom} » existe déjà pour cette culture.`,
      );
    }
    throw err;
  }
}

export function modifierVariete(
  db: DbOrTx,
  id: number,
  input: ModifierVarieteInput,
): VarieteRecord {
  const parsed = modifierVarieteSchema.parse(input);

  const existante = db.select().from(variete).where(eq(variete.id, id)).get();
  if (!existante) {
    throw new NotFoundError(`Variété introuvable (id=${id}).`);
  }

  const nextCultureId = parsed.cultureId ?? existante.cultureId;
  if (parsed.cultureId !== undefined && parsed.cultureId !== existante.cultureId) {
    const cult = db
      .select({ id: culture.id })
      .from(culture)
      .where(eq(culture.id, parsed.cultureId))
      .get();
    if (!cult) {
      throw new NotFoundError(`Culture introuvable (id=${parsed.cultureId}).`);
    }
  }

  const nextTempMin =
    parsed.temperatureGerminationMin !== undefined
      ? parsed.temperatureGerminationMin
      : existante.temperatureGerminationMin;
  const nextTempMax =
    parsed.temperatureGerminationMax !== undefined
      ? parsed.temperatureGerminationMax
      : existante.temperatureGerminationMax;

  if (nextTempMin != null && nextTempMax != null && nextTempMin > nextTempMax) {
    throw new ValidationError(
      "temperatureGerminationMin doit être inférieure ou égale à temperatureGerminationMax.",
    );
  }

  const nextDureeMin =
    parsed.dureeGerminationMin !== undefined
      ? parsed.dureeGerminationMin
      : existante.dureeGerminationMin;
  const nextDureeMax =
    parsed.dureeGerminationMax !== undefined
      ? parsed.dureeGerminationMax
      : existante.dureeGerminationMax;

  if (
    nextDureeMin != null &&
    nextDureeMax != null &&
    nextDureeMin > nextDureeMax
  ) {
    throw new ValidationError(
      "dureeGerminationMin doit être inférieure ou égale à dureeGerminationMax.",
    );
  }

  try {
    return db
      .update(variete)
      .set({
        nom: parsed.nom ?? existante.nom,
        cultureId: nextCultureId,
        periodeSemis:
          parsed.periodeSemis !== undefined
            ? parsed.periodeSemis
            : existante.periodeSemis,
        periodeRecolte:
          parsed.periodeRecolte !== undefined
            ? parsed.periodeRecolte
            : existante.periodeRecolte,
        temperatureGerminationMin: nextTempMin,
        temperatureGerminationMax: nextTempMax,
        eclairageGermination:
          parsed.eclairageGermination !== undefined
            ? parsed.eclairageGermination
            : existante.eclairageGermination,
        dureeGerminationMin: nextDureeMin,
        dureeGerminationMax: nextDureeMax,
      })
      .where(eq(variete.id, id))
      .returning()
      .get();
  } catch (err) {
    if (getSqliteErrorCode(err) === "SQLITE_CONSTRAINT_UNIQUE") {
      throw new ConflictError(
        `La variété « ${parsed.nom ?? existante.nom} » existe déjà pour cette culture.`,
      );
    }
    throw err;
  }
}

export function supprimerVariete(db: DbOrTx, id: number): VarieteRecord {
  const existante = db.select().from(variete).where(eq(variete.id, id)).get();
  if (!existante) {
    throw new NotFoundError(`Variété introuvable (id=${id}).`);
  }

  try {
    db.delete(variete).where(eq(variete.id, id)).run();
    return existante;
  } catch (err) {
    if (isForeignKeyConstraintError(err)) {
      throw new ConflictError(
        `Impossible de supprimer la variété « ${existante.nom} » car elle est encore utilisée (lots, plants, plans ou gaspillages).`,
      );
    }
    throw err;
  }
}

// ============================================================================
// F-CS-04 — CRUD Association symbiotique
// ============================================================================

export function creerAssociationSymbiotique(
  db: DbOrTx,
  input: CreerAssociationSymbiotiqueInput,
): AssociationSymbiotiqueRecord {
  const parsed = creerAssociationSymbiotiqueSchema.parse(input);

  const cultA = db
    .select({ id: culture.id })
    .from(culture)
    .where(eq(culture.id, parsed.cultureAId))
    .get();
  if (!cultA) {
    throw new NotFoundError(`Culture A introuvable (id=${parsed.cultureAId}).`);
  }

  const cultB = db
    .select({ id: culture.id })
    .from(culture)
    .where(eq(culture.id, parsed.cultureBId))
    .get();
  if (!cultB) {
    throw new NotFoundError(`Culture B introuvable (id=${parsed.cultureBId}).`);
  }

  try {
    return db
      .insert(associationSymbiotique)
      .values({
        cultureAId: parsed.cultureAId,
        cultureBId: parsed.cultureBId,
        benefice: parsed.benefice ?? null,
      })
      .returning()
      .get();
  } catch (err) {
    if (getSqliteErrorCode(err) === "SQLITE_CONSTRAINT_UNIQUE") {
      throw new ConflictError(
        "Cette association symbiotique entre ces deux cultures existe déjà.",
      );
    }
    throw err;
  }
}

export function modifierAssociationSymbiotique(
  db: DbOrTx,
  id: number,
  input: ModifierAssociationSymbiotiqueInput,
): AssociationSymbiotiqueRecord {
  const parsed = modifierAssociationSymbiotiqueSchema.parse(input);

  const existante = db
    .select()
    .from(associationSymbiotique)
    .where(eq(associationSymbiotique.id, id))
    .get();
  if (!existante) {
    throw new NotFoundError(`Association symbiotique introuvable (id=${id}).`);
  }

  const nextA = parsed.cultureAId ?? existante.cultureAId;
  const nextB = parsed.cultureBId ?? existante.cultureBId;

  if (nextA === nextB) {
    throw new ValidationError(
      "Une association symbiotique doit relier deux cultures différentes (cultureAId !== cultureBId).",
    );
  }

  if (parsed.cultureAId !== undefined) {
    const cultA = db
      .select({ id: culture.id })
      .from(culture)
      .where(eq(culture.id, parsed.cultureAId))
      .get();
    if (!cultA) {
      throw new NotFoundError(
        `Culture A introuvable (id=${parsed.cultureAId}).`,
      );
    }
  }

  if (parsed.cultureBId !== undefined) {
    const cultB = db
      .select({ id: culture.id })
      .from(culture)
      .where(eq(culture.id, parsed.cultureBId))
      .get();
    if (!cultB) {
      throw new NotFoundError(
        `Culture B introuvable (id=${parsed.cultureBId}).`,
      );
    }
  }

  try {
    return db
      .update(associationSymbiotique)
      .set({
        cultureAId: nextA,
        cultureBId: nextB,
        benefice:
          parsed.benefice !== undefined ? parsed.benefice : existante.benefice,
      })
      .where(eq(associationSymbiotique.id, id))
      .returning()
      .get();
  } catch (err) {
    if (getSqliteErrorCode(err) === "SQLITE_CONSTRAINT_UNIQUE") {
      throw new ConflictError(
        "Cette association symbiotique entre ces deux cultures existe déjà.",
      );
    }
    throw err;
  }
}

export function supprimerAssociationSymbiotique(
  db: DbOrTx,
  id: number,
): AssociationSymbiotiqueRecord {
  const existante = db
    .select()
    .from(associationSymbiotique)
    .where(eq(associationSymbiotique.id, id))
    .get();
  if (!existante) {
    throw new NotFoundError(`Association symbiotique introuvable (id=${id}).`);
  }

  db.delete(associationSymbiotique)
    .where(eq(associationSymbiotique.id, id))
    .run();
  return existante;
}

// ============================================================================
// F-CS-05 — CRUD Fournisseur
// ============================================================================

export function creerFournisseur(
  db: DbOrTx,
  input: CreerFournisseurInput,
): FournisseurRecord {
  const parsed = creerFournisseurSchema.parse(input);
  try {
    return db
      .insert(fournisseur)
      .values({ nom: parsed.nom })
      .returning()
      .get();
  } catch (err) {
    if (getSqliteErrorCode(err) === "SQLITE_CONSTRAINT_UNIQUE") {
      throw new ConflictError(
        `Un fournisseur nommé « ${parsed.nom} » existe déjà.`,
      );
    }
    throw err;
  }
}

export function modifierFournisseur(
  db: DbOrTx,
  id: number,
  input: ModifierFournisseurInput,
): FournisseurRecord {
  const parsed = modifierFournisseurSchema.parse(input);

  const existant = db
    .select()
    .from(fournisseur)
    .where(eq(fournisseur.id, id))
    .get();
  if (!existant) {
    throw new NotFoundError(`Fournisseur introuvable (id=${id}).`);
  }

  try {
    return db
      .update(fournisseur)
      .set({ nom: parsed.nom })
      .where(eq(fournisseur.id, id))
      .returning()
      .get();
  } catch (err) {
    if (getSqliteErrorCode(err) === "SQLITE_CONSTRAINT_UNIQUE") {
      throw new ConflictError(
        `Un fournisseur nommé « ${parsed.nom} » existe déjà.`,
      );
    }
    throw err;
  }
}

export function supprimerFournisseur(
  db: DbOrTx,
  id: number,
): FournisseurRecord {
  const existant = db
    .select()
    .from(fournisseur)
    .where(eq(fournisseur.id, id))
    .get();
  if (!existant) {
    throw new NotFoundError(`Fournisseur introuvable (id=${id}).`);
  }

  try {
    db.delete(fournisseur).where(eq(fournisseur.id, id)).run();
    return existant;
  } catch (err) {
    if (isForeignKeyConstraintError(err)) {
      throw new ConflictError(
        `Impossible de supprimer le fournisseur « ${existant.nom} » car il est encore référencé par des lots, plants ou achats.`,
      );
    }
    throw err;
  }
}

// ============================================================================
// F-CS-07 — CRUD Lot de graines
// ============================================================================

function verifierReferencesLot(
  db: DbOrTx,
  refs: {
    varieteId: number;
    fournisseurId: number | null;
    plantProductionId: number | null;
  },
): void {
  const v = db
    .select({ id: variete.id })
    .from(variete)
    .where(eq(variete.id, refs.varieteId))
    .get();
  if (!v) {
    throw new NotFoundError(`Variété introuvable (id=${refs.varieteId}).`);
  }

  if (refs.fournisseurId !== null) {
    const f = db
      .select({ id: fournisseur.id })
      .from(fournisseur)
      .where(eq(fournisseur.id, refs.fournisseurId))
      .get();
    if (!f) {
      throw new NotFoundError(
        `Fournisseur introuvable (id=${refs.fournisseurId}).`,
      );
    }
  }

  if (refs.plantProductionId !== null) {
    const p = db
      .select({ id: plant.id })
      .from(plant)
      .where(eq(plant.id, refs.plantProductionId))
      .get();
    if (!p) {
      throw new NotFoundError(
        `Plant de production introuvable (id=${refs.plantProductionId}).`,
      );
    }
  }
}

export function creerLotGraines(
  db: DbOrTx,
  input: CreerLotGrainesInput,
): LotGrainesRecord {
  const parsed = creerLotGrainesSchema.parse(input);

  verifierReferencesLot(db, {
    varieteId: parsed.varieteId,
    fournisseurId: parsed.fournisseurId ?? null,
    plantProductionId: parsed.plantProductionId ?? null,
  });

  return db
    .insert(lotGraines)
    .values({
      varieteId: parsed.varieteId,
      typeSemence: parsed.typeSemence,
      origine: parsed.origine,
      fournisseurId: parsed.fournisseurId ?? null,
      referenceFournisseur: parsed.referenceFournisseur ?? null,
      dateAchat: parsed.dateAchat ?? null,
      plantProductionId: parsed.plantProductionId ?? null,
      dateRecolteGraines: parsed.dateRecolteGraines ?? null,
      quantiteInitiale: parsed.quantiteInitiale,
      unite: parsed.unite,
    })
    .returning()
    .get();
}

export function modifierLotGraines(
  db: DbOrTx,
  id: number,
  input: ModifierLotGrainesInput,
): LotGrainesRecord {
  const parsed = modifierLotGrainesSchema.parse(input);

  const existant = db
    .select()
    .from(lotGraines)
    .where(eq(lotGraines.id, id))
    .get();
  if (!existant) {
    throw new NotFoundError(`Lot de graines introuvable (id=${id}).`);
  }

  const merged = {
    varieteId: parsed.varieteId ?? existant.varieteId,
    typeSemence: parsed.typeSemence ?? existant.typeSemence,
    origine: parsed.origine ?? existant.origine,
    fournisseurId:
      parsed.fournisseurId !== undefined
        ? parsed.fournisseurId
        : existant.fournisseurId,
    referenceFournisseur:
      parsed.referenceFournisseur !== undefined
        ? parsed.referenceFournisseur
        : existant.referenceFournisseur,
    dateAchat:
      parsed.dateAchat !== undefined ? parsed.dateAchat : existant.dateAchat,
    plantProductionId:
      parsed.plantProductionId !== undefined
        ? parsed.plantProductionId
        : existant.plantProductionId,
    dateRecolteGraines:
      parsed.dateRecolteGraines !== undefined
        ? parsed.dateRecolteGraines
        : existant.dateRecolteGraines,
    quantiteInitiale: parsed.quantiteInitiale ?? existant.quantiteInitiale,
    unite: parsed.unite ?? existant.unite,
  };

  // Revalide intégralement les contraintes conditionnelles sur l'état fusionné
  creerLotGrainesSchema.parse(merged);

  verifierReferencesLot(db, {
    varieteId: merged.varieteId,
    fournisseurId: merged.fournisseurId,
    plantProductionId: merged.plantProductionId,
  });

  return db
    .update(lotGraines)
    .set(merged)
    .where(eq(lotGraines.id, id))
    .returning()
    .get();
}

export function supprimerLotGraines(db: DbOrTx, id: number): LotGrainesRecord {
  const existant = db
    .select()
    .from(lotGraines)
    .where(eq(lotGraines.id, id))
    .get();
  if (!existant) {
    throw new NotFoundError(`Lot de graines introuvable (id=${id}).`);
  }

  try {
    db.delete(lotGraines).where(eq(lotGraines.id, id)).run();
    return existant;
  } catch (err) {
    if (isForeignKeyConstraintError(err)) {
      throw new ConflictError(
        `Impossible de supprimer le lot de graines (id=${id}) car il est déjà utilisé par des semis (plants ou groupes).`,
      );
    }
    throw err;
  }
}

// ============================================================================
// F-CS-08 — Créer un lot de graines à partir de la production interne
// ============================================================================

export function creerLotProductionInterne(
  db: AppDatabase,
  input: CreerLotProductionInterneInput,
): LotGrainesRecord {
  const parsed = creerLotProductionInterneSchema.parse(input);

  return db.transaction((tx) => {
    const plantSource = tx
      .select()
      .from(plant)
      .where(eq(plant.id, parsed.plantId))
      .get();

    if (!plantSource) {
      throw new NotFoundError(
        `Plant de production introuvable (id=${parsed.plantId}).`,
      );
    }

    if (!plantSource.productionGraines) {
      throw new ValidationError(
        `Le plant #${plantSource.id} n'est pas marqué en production de graines (productionGraines = true requis).`,
      );
    }

    const varieteRow = tx
      .select({ nom: variete.nom })
      .from(variete)
      .where(eq(variete.id, plantSource.varieteId))
      .get();

    const createdLot = tx
      .insert(lotGraines)
      .values({
        varieteId: plantSource.varieteId,
        typeSemence: parsed.typeSemence,
        origine: "production interne",
        fournisseurId: null,
        referenceFournisseur: null,
        dateAchat: null,
        plantProductionId: plantSource.id,
        dateRecolteGraines: parsed.dateRecolteGraines,
        quantiteInitiale: parsed.quantiteInitiale,
        unite: parsed.unite,
      })
      .returning()
      .get();

    enregistrerOperation(tx, {
      date: parsed.dateRecolteGraines,
      typeOperation: "production de graines",
      details: `Récolte de graines sur le plant #${plantSource.id} (${varieteRow?.nom ?? `variété #${plantSource.varieteId}`}) — création du lot #${createdLot.id}`,
      resultat: `${parsed.quantiteInitiale} ${parsed.unite} (${parsed.typeSemence})`,
      operationSource: `lot_graines:${createdLot.id}`,
    });

    return createdLot;
  });
}

// ============================================================================
// F-CS-09 — CRUD Consommable de semis
// ============================================================================

export function creerConsommable(
  db: DbOrTx,
  input: CreerConsommableInput,
): ConsommableSemisRecord {
  const parsed = creerConsommableSchema.parse(input);

  try {
    return db
      .insert(consommableSemis)
      .values({
        type: parsed.type,
        stock: parsed.stock,
        seuilAlerte: parsed.seuilAlerte,
      })
      .returning()
      .get();
  } catch (err) {
    if (getSqliteErrorCode(err) === "SQLITE_CONSTRAINT_UNIQUE") {
      throw new ConflictError(
        `Un consommable de type « ${parsed.type} » existe déjà.`,
      );
    }
    throw err;
  }
}

export function modifierConsommable(
  db: DbOrTx,
  id: number,
  input: ModifierConsommableInput,
): ConsommableSemisRecord {
  const parsed = modifierConsommableSchema.parse(input);

  const existant = db
    .select()
    .from(consommableSemis)
    .where(eq(consommableSemis.id, id))
    .get();
  if (!existant) {
    throw new NotFoundError(`Consommable de semis introuvable (id=${id}).`);
  }

  return db
    .update(consommableSemis)
    .set({
      stock: parsed.stock ?? existant.stock,
      seuilAlerte: parsed.seuilAlerte ?? existant.seuilAlerte,
    })
    .where(eq(consommableSemis.id, id))
    .returning()
    .get();
}

export function supprimerConsommable(
  db: DbOrTx,
  id: number,
): ConsommableSemisRecord {
  const existant = db
    .select()
    .from(consommableSemis)
    .where(eq(consommableSemis.id, id))
    .get();
  if (!existant) {
    throw new NotFoundError(`Consommable de semis introuvable (id=${id}).`);
  }

  db.delete(consommableSemis).where(eq(consommableSemis.id, id)).run();
  return existant;
}
