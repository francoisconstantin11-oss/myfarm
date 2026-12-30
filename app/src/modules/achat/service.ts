import { eq } from "drizzle-orm";
import {
  achatARealiser,
  fournisseur,
  journalOperations,
  planSemis,
  variete,
} from "@/db/schema";
import type { UniteQuantiteGraines } from "@/db/schema/00-enums";
import {
  creerLotGraines,
  type LotGrainesRecord,
} from "@/modules/cultures-semences";
import {
  todayIso,
  verifierCapaciteEmplacement,
  type DbOrTx,
} from "@/modules/emplacements";
import {
  enregistrerAchatPlants,
  type PlantRecord,
} from "@/modules/plants";
import {
  enregistrerOperation,
  type JournalOperationRecord,
} from "@/modules/tracabilite";
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from "@/shared/errors";
import {
  obtenirAchat,
  type AchatARealiserRecord,
  type AchatEnrichi,
} from "./queries";
import {
  creerAchatARealiserSchema,
  enregistrerAchatRealiseSchema,
  type CreerAchatARealiserInput,
  type EnregistrerAchatRealiseInput,
} from "./schemas";

// ============================================================================
// F-AC-01 — Créer un achat à réaliser
// ============================================================================

export function creerAchatARealiser(
  dbOrTx: DbOrTx,
  input: CreerAchatARealiserInput,
): AchatEnrichi {
  const parsed = creerAchatARealiserSchema.parse(input);

  return dbOrTx.transaction((tx) => {
    const varRow = tx
      .select({ id: variete.id, nom: variete.nom })
      .from(variete)
      .where(eq(variete.id, parsed.varieteId))
      .get();

    if (!varRow) {
      throw new NotFoundError(`Variété introuvable (id=${parsed.varieteId}).`);
    }

    if (parsed.planSemisId != null) {
      const planRow = tx
        .select({ id: planSemis.id })
        .from(planSemis)
        .where(eq(planSemis.id, parsed.planSemisId))
        .get();

      if (!planRow) {
        throw new NotFoundError(
          `Plan de semis introuvable (id=${parsed.planSemisId}).`,
        );
      }
    }

    const created = tx
      .insert(achatARealiser)
      .values({
        type: parsed.type,
        varieteId: varRow.id,
        quantite: parsed.quantite,
        unite: parsed.unite,
        dateCible: parsed.dateCible,
        origine: parsed.origine,
        planSemisId: parsed.planSemisId ?? null,
        statut: "à acheter",
        fournisseurId: null,
        referenceFournisseur: null,
        dateAchat: null,
        lotCreeId: null,
      })
      .returning()
      .get();

    enregistrerOperation(tx, {
      date: todayIso(),
      typeOperation: "achat",
      details: `Création d'un achat à réaliser #${created.id} (${parsed.type}) : ${parsed.quantite} ${parsed.unite} de ${varRow.nom} — date cible ${parsed.dateCible}`,
      resultat:
        parsed.origine === "planification"
          ? `Statut : à acheter (issu du plan de semis #${parsed.planSemisId})`
          : "Statut : à acheter (saisie manuelle)",
      operationSource: `achat_a_realiser:${created.id}`,
    });

    return obtenirAchat(tx, created.id);
  });
}

// ============================================================================
// F-AC-02 — Enregistrer l'achat réalisé (statut → acheté)
// ============================================================================

export interface EnregistrerAchatRealiseResult {
  achat: AchatEnrichi;
  lotCree?: LotGrainesRecord;
  plantsCrees?: PlantRecord[];
  journalEntry: JournalOperationRecord;
}

export function enregistrerAchatRealise(
  dbOrTx: DbOrTx,
  achatId: number,
  input: EnregistrerAchatRealiseInput,
): EnregistrerAchatRealiseResult {
  const parsed = enregistrerAchatRealiseSchema.parse(input);

  return dbOrTx.transaction((tx) => {
    const existing = tx
      .select()
      .from(achatARealiser)
      .where(eq(achatARealiser.id, achatId))
      .get();

    if (!existing) {
      throw new NotFoundError(`Achat à réaliser introuvable (id=${achatId}).`);
    }

    if (existing.statut !== "à acheter") {
      throw new ConflictError(
        `L'achat #${achatId} a déjà été réalisé (statut courant : « ${existing.statut} »).`,
        { achatId, statut: existing.statut },
      );
    }

    const fournRow = tx
      .select()
      .from(fournisseur)
      .where(eq(fournisseur.id, parsed.fournisseurId))
      .get();

    if (!fournRow) {
      throw new NotFoundError(
        `Fournisseur introuvable (id=${parsed.fournisseurId}).`,
      );
    }

    const varRow = tx
      .select({ id: variete.id, nom: variete.nom })
      .from(variete)
      .where(eq(variete.id, existing.varieteId))
      .get();

    if (!varRow) {
      throw new NotFoundError(
        `Variété introuvable (id=${existing.varieteId}).`,
      );
    }

    const refFournisseur = parsed.referenceFournisseur ?? null;

    if (existing.type === "graine") {
      if (existing.unite !== "graines" && existing.unite !== "grammes") {
        throw new ValidationError(
          `Unité incompatible pour un achat de graines : « ${existing.unite} ».`,
        );
      }

      const uniteGraines: UniteQuantiteGraines = existing.unite;
      const typeSemence = parsed.typeSemence ?? "fertile";

      const lotCree = creerLotGraines(tx, {
        varieteId: existing.varieteId,
        typeSemence,
        origine: "achat",
        fournisseurId: fournRow.id,
        referenceFournisseur: refFournisseur,
        dateAchat: parsed.dateAchat,
        plantProductionId: null,
        dateRecolteGraines: null,
        quantiteInitiale: existing.quantite,
        unite: uniteGraines,
      });

      tx.update(achatARealiser)
        .set({
          statut: "acheté",
          fournisseurId: fournRow.id,
          referenceFournisseur: refFournisseur,
          dateAchat: parsed.dateAchat,
          lotCreeId: lotCree.id,
        })
        .where(eq(achatARealiser.id, existing.id))
        .run();

      const journalEntry = enregistrerOperation(tx, {
        date: parsed.dateAchat,
        typeOperation: "achat",
        details: `Achat réalisé #${existing.id} — ${existing.quantite} ${existing.unite} de ${varRow.nom} chez ${fournRow.nom}${refFournisseur ? ` (réf. ${refFournisseur})` : ""}`,
        resultat: `Statut → acheté ; nouveau lot de graines #${lotCree.id} créé (${typeSemence})`,
        operationSource: `achat_a_realiser:${existing.id}`,
      });

      return {
        achat: obtenirAchat(tx, existing.id),
        lotCree,
        journalEntry,
      };
    }

    // existing.type === "plant"
    const nbPlants = Math.round(existing.quantite);
    if (nbPlants < 1) {
      throw new ValidationError(
        `La quantité de plants de l'achat #${existing.id} est invalide (${existing.quantite}).`,
      );
    }

    if (!parsed.emplacementIds || parsed.emplacementIds.length === 0) {
      throw new ValidationError(
        "emplacementIds est obligatoire pour enregistrer un achat de plants.",
      );
    }

    let emplacementIdsEffectifs: number[];

    if (parsed.emplacementIds.length === nbPlants) {
      emplacementIdsEffectifs = parsed.emplacementIds;
    } else if (parsed.emplacementIds.length === 1 && nbPlants > 1) {
      const seulEmplacementId = parsed.emplacementIds[0]!;
      const check = verifierCapaciteEmplacement(tx, seulEmplacementId, nbPlants);

      if (check.emplacement.type === "alvéole") {
        throw new ValidationError(
          `Un plant acheté ne peut pas être installé dans une alvéole de plateau (emplacement #${seulEmplacementId}).`,
        );
      }

      if (check.capaciteMax !== null) {
        throw new ValidationError(
          `L'emplacement #${seulEmplacementId} ne dispose pas d'une capacité illimitée pour accueillir ${nbPlants} plants.`,
        );
      }

      emplacementIdsEffectifs = Array.from(
        { length: nbPlants },
        () => seulEmplacementId,
      );
    } else {
      throw new ValidationError(
        `Le nombre d'emplacements fournis (${parsed.emplacementIds.length}) doit correspondre à la quantité de plants (${nbPlants}), ou désigner un unique emplacement de capacité illimitée.`,
        {
          attendus: nbPlants,
          recus: parsed.emplacementIds.length,
        },
      );
    }

    const achatPlantsResult = enregistrerAchatPlants(tx, {
      varieteId: existing.varieteId,
      fournisseurId: fournRow.id,
      referenceFournisseur: refFournisseur,
      dateAchat: parsed.dateAchat,
      emplacementIds: emplacementIdsEffectifs,
      dateCibleRecolte: parsed.dateCibleRecolte ?? null,
    });

    tx.update(achatARealiser)
      .set({
        statut: "acheté",
        fournisseurId: fournRow.id,
        referenceFournisseur: refFournisseur,
        dateAchat: parsed.dateAchat,
      })
      .where(eq(achatARealiser.id, existing.id))
      .run();

    // Enrichit l'entrée de journal créée par F-PL-09 dans la même transaction pour
    // éviter un double log redondant tout en traçant l'achat #id + les plants créés.
    const plantsIdsTexte = achatPlantsResult.plants
      .map((p) => `#${p.id}`)
      .join(", ");

    const journalEntry = tx
      .update(journalOperations)
      .set({
        details: `Achat réalisé #${existing.id} — ${achatPlantsResult.plants.length} plant(s) de ${varRow.nom} chez ${fournRow.nom}${refFournisseur ? ` (réf. ${refFournisseur})` : ""}`,
        resultat: `Statut → acheté ; ${achatPlantsResult.plants.length} plant(s) créés en croissance (${plantsIdsTexte})`,
        operationSource: `achat_a_realiser:${existing.id}`,
      })
      .where(eq(journalOperations.id, achatPlantsResult.journalEntry.id))
      .returning()
      .get();

    return {
      achat: obtenirAchat(tx, existing.id),
      plantsCrees: achatPlantsResult.plants,
      journalEntry,
    };
  });
}

// ============================================================================
// F-AC-03 — Supprimer un achat à réaliser (tant qu'il n'est pas acheté)
// ============================================================================

export function supprimerAchat(
  dbOrTx: DbOrTx,
  id: number,
): AchatARealiserRecord {
  return dbOrTx.transaction((tx) => {
    const existing = tx
      .select()
      .from(achatARealiser)
      .where(eq(achatARealiser.id, id))
      .get();

    if (!existing) {
      throw new NotFoundError(`Achat à réaliser introuvable (id=${id}).`);
    }

    if (existing.statut === "acheté") {
      throw new ConflictError(
        `Impossible de supprimer l'achat #${id} car il est déjà réalisé (statut « acheté »).`,
        { achatId: id, statut: existing.statut },
      );
    }

    tx.delete(achatARealiser).where(eq(achatARealiser.id, id)).run();
    return existing;
  });
}
