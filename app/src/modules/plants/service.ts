import { and, asc, desc, eq } from "drizzle-orm";
import {
  affectationOccupation,
  consommableSemis,
  culture,
  emplacement,
  fournisseur,
  groupePlants,
  historiqueEtatGroupe,
  historiqueEtatPlant,
  lotGraines,
  mouvement,
  placementPlateau,
  planOccupation,
  plant,
  variete,
} from "@/db/schema";
import type {
  EtatPlant,
  StatutPlateau,
  TypeOperation,
} from "@/db/schema/00-enums";
import {
  calculerStatutPlateau,
  enregistrerPlacementPlateau,
  suggererPlacementPlateau,
  todayIso,
  verifierCapaciteEmplacement,
  type DbOrTx,
  type PlacementPlateauVue,
  type SuggestionPlacementResult,
} from "@/modules/emplacements";
import {
  enregistrerOperation,
  type JournalOperationRecord,
} from "@/modules/tracabilite";
import {
  InvalidTransitionError,
  NotFoundError,
  ValidationError,
} from "@/shared/errors";
import type {
  GroupePlantsRecord,
  HistoriqueEtatGroupeRecord,
  HistoriqueEtatPlantRecord,
  MouvementRecord,
  PlantRecord,
} from "./queries";
import {
  changerEtatSchema,
  enregistrerAchatPlantsSchema,
  enregistrerArrachageSchema,
  enregistrerGerminationSchema,
  enregistrerRepiquageSchema,
  enregistrerSemisDirectSchema,
  enregistrerSemisPlateauSchema,
  scinderPlantSchema,
  selectionnerProductionGrainesSchema,
  type ChangerEtatInput,
  type EnregistrerAchatPlantsInput,
  type EnregistrerArrachageInput,
  type EnregistrerGerminationInput,
  type EnregistrerRepiquageInput,
  type EnregistrerSemisDirectInput,
  type EnregistrerSemisPlateauInput,
  type ScinderPlantInput,
  type SelectionnerProductionGrainesInput,
} from "./schemas";
import {
  verifierTransitionGroupe,
  verifierTransitionPlant,
} from "./transitions";

function ajouterJoursIso(dateIso: string, jours: number): string {
  const [y, m, d] = dateIso.split("-").map(Number);
  const dt = new Date(Date.UTC(y!, m! - 1, d! + jours));
  return dt.toISOString().slice(0, 10);
}

function calculerDateCibleGerminationDefaut(
  dateSemis: string,
  dureeMin: number | null,
  dureeMax: number | null,
): string | null {
  const duree = dureeMax ?? dureeMin;
  if (duree === null || duree <= 0) return null;
  return ajouterJoursIso(dateSemis, duree);
}

function prochainOrdreHistoriquePlant(tx: DbOrTx, plantId: number): number {
  const dernier = tx
    .select({ ordre: historiqueEtatPlant.ordre })
    .from(historiqueEtatPlant)
    .where(eq(historiqueEtatPlant.plantId, plantId))
    .orderBy(desc(historiqueEtatPlant.ordre), desc(historiqueEtatPlant.id))
    .limit(1)
    .get();
  return (dernier?.ordre ?? 0) + 1;
}

function prochainOrdreHistoriqueGroupe(tx: DbOrTx, groupeId: number): number {
  const dernier = tx
    .select({ ordre: historiqueEtatGroupe.ordre })
    .from(historiqueEtatGroupe)
    .where(eq(historiqueEtatGroupe.groupeId, groupeId))
    .orderBy(desc(historiqueEtatGroupe.ordre), desc(historiqueEtatGroupe.id))
    .limit(1)
    .get();
  return (dernier?.ordre ?? 0) + 1;
}

function decrementerEasyplug(
  tx: DbOrTx,
  quantite: number,
): typeof consommableSemis.$inferSelect | null {
  if (quantite <= 0) return null;
  const existant = tx
    .select()
    .from(consommableSemis)
    .where(eq(consommableSemis.type, "easyplug"))
    .get();

  if (!existant) {
    return null;
  }

  return tx
    .update(consommableSemis)
    .set({ stock: Math.max(0, existant.stock - quantite) })
    .where(eq(consommableSemis.id, existant.id))
    .returning()
    .get();
}

function typeOperationPourTransition(etat: EtatPlant): TypeOperation {
  switch (etat) {
    case "semé":
      return "semis";
    case "germé":
      return "germination";
    case "en production de graines":
      return "production de graines";
    case "arraché":
      return "arrachage";
    default:
      return "note libre";
  }
}

// ============================================================================
// F-PL-01 — Enregistrer un semis en plateau
// ============================================================================

export interface SemisPlateauResult {
  plants: PlantRecord[];
  placements: PlacementPlateauVue[];
  suggestions: Record<number, SuggestionPlacementResult>;
  consommableEasyplug: typeof consommableSemis.$inferSelect | null;
  journalEntry: JournalOperationRecord;
}

export function enregistrerSemisPlateau(
  dbOrTx: DbOrTx,
  input: EnregistrerSemisPlateauInput,
): SemisPlateauResult {
  const parsed = enregistrerSemisPlateauSchema.parse(input);
  const dateSemis = parsed.dateSemis ?? todayIso();

  return dbOrTx.transaction((tx) => {
    const varRow = tx
      .select({
        variete,
        cultureNom: culture.nom,
      })
      .from(variete)
      .innerJoin(culture, eq(variete.cultureId, culture.id))
      .where(eq(variete.id, parsed.varieteId))
      .get();

    if (!varRow) {
      throw new NotFoundError(`Variété introuvable (id=${parsed.varieteId}).`);
    }

    const lotRow = tx
      .select()
      .from(lotGraines)
      .where(eq(lotGraines.id, parsed.lotGrainesId))
      .get();

    if (!lotRow) {
      throw new NotFoundError(
        `Lot de graines introuvable (id=${parsed.lotGrainesId}).`,
      );
    }

    if (lotRow.varieteId !== varRow.variete.id) {
      throw new ValidationError(
        `Le lot de graines #${lotRow.id} ne correspond pas à la variété « ${varRow.variete.nom} ».`,
      );
    }

    const plateauIdsSet = new Set<number>();

    for (const alveoleId of parsed.alveoleIds) {
      const check = verifierCapaciteEmplacement(tx, alveoleId, 1, {
        strictAlveole: true,
      });

      if (check.emplacement.type !== "alvéole") {
        throw new ValidationError(
          `L'emplacement #${alveoleId} n'est pas une alvéole de plateau (type : ${check.emplacement.type}).`,
        );
      }
      if (check.emplacement.plateauId === null) {
        throw new ValidationError(
          `L'alvéole #${alveoleId} n'est rattachée à aucun plateau de semis.`,
        );
      }
      plateauIdsSet.add(check.emplacement.plateauId);
    }

    const dateCibleGermination =
      parsed.dateCibleGermination !== undefined
        ? parsed.dateCibleGermination
        : calculerDateCibleGerminationDefaut(
            dateSemis,
            varRow.variete.dureeGerminationMin,
            varRow.variete.dureeGerminationMax,
          );

    const createdPlants: PlantRecord[] = [];
    for (const alveoleId of parsed.alveoleIds) {
      const created = tx
        .insert(plant)
        .values({
          varieteId: varRow.variete.id,
          origine: "semis",
          lotGrainesId: lotRow.id,
          dateSemis,
          nombreGraines: parsed.nombreGrainesParPlug,
          fournisseurId: null,
          referenceFournisseur: null,
          dateAchat: null,
          emplacementId: alveoleId,
          etat: "semé",
          productionGraines: false,
          dateCibleGermination,
          dateCibleRecolte: parsed.dateCibleRecolte ?? null,
          dateArrachage: null,
        })
        .returning()
        .get();

      tx.insert(historiqueEtatPlant)
        .values({
          plantId: created.id,
          etat: "semé",
          date: dateSemis,
          ordre: 1,
        })
        .run();

      createdPlants.push(created);
    }

    const consommableEasyplug = decrementerEasyplug(
      tx,
      parsed.alveoleIds.length,
    );

    const placements: PlacementPlateauVue[] = [];
    const suggestions: Record<number, SuggestionPlacementResult> = {};

    for (const plateauId of plateauIdsSet) {
      const suggestion = suggererPlacementPlateau(tx, plateauId, {
        dateReference: dateSemis,
      });
      suggestions[plateauId] = suggestion;

      const statut =
        parsed.placementOverride?.statut ??
        (parsed.placementValide ? "validé" : "suggéré");

      const placement = enregistrerPlacementPlateau(tx, {
        plateauId,
        date: dateSemis,
        lieu: parsed.placementOverride?.lieu ?? suggestion.lieu,
        exposition:
          parsed.placementOverride?.exposition ?? suggestion.exposition,
        statut,
      });
      placements.push(placement);
    }

    const totalGraines = parsed.alveoleIds.length * parsed.nombreGrainesParPlug;
    const journalEntry = enregistrerOperation(tx, {
      date: dateSemis,
      typeOperation: "semis",
      details: `Semis en plateau de ${varRow.variete.nom} (${parsed.alveoleIds.length} plug(s), lot #${lotRow.id})`,
      resultat: `${createdPlants.length} plant(s) créés, ${totalGraines} graine(s) semée(s)`,
      operationSource: `lot_graines:${lotRow.id}`,
    });

    return {
      plants: createdPlants,
      placements,
      suggestions,
      consommableEasyplug,
      journalEntry,
    };
  });
}

// ============================================================================
// F-PL-02 — Enregistrer un semis direct
// ============================================================================

export interface SemisDirectResult {
  groupe: GroupePlantsRecord;
  journalEntry: JournalOperationRecord;
}

export function enregistrerSemisDirect(
  dbOrTx: DbOrTx,
  input: EnregistrerSemisDirectInput,
): SemisDirectResult {
  const parsed = enregistrerSemisDirectSchema.parse(input);
  const dateSemis = parsed.dateSemis ?? todayIso();

  return dbOrTx.transaction((tx) => {
    const varRow = tx
      .select()
      .from(variete)
      .where(eq(variete.id, parsed.varieteId))
      .get();

    if (!varRow) {
      throw new NotFoundError(`Variété introuvable (id=${parsed.varieteId}).`);
    }

    const lotRow = tx
      .select()
      .from(lotGraines)
      .where(eq(lotGraines.id, parsed.lotGrainesId))
      .get();

    if (!lotRow) {
      throw new NotFoundError(
        `Lot de graines introuvable (id=${parsed.lotGrainesId}).`,
      );
    }

    if (lotRow.varieteId !== varRow.id) {
      throw new ValidationError(
        `Le lot de graines #${lotRow.id} ne correspond pas à la variété « ${varRow.nom} ».`,
      );
    }

    const empRow = tx
      .select()
      .from(emplacement)
      .where(eq(emplacement.id, parsed.emplacementId))
      .get();

    if (!empRow) {
      throw new NotFoundError(
        `Emplacement introuvable (id=${parsed.emplacementId}).`,
      );
    }

    if (empRow.type !== "zone de bac" && empRow.type !== "seau") {
      throw new ValidationError(
        `Un semis direct ne peut être réalisé que dans une zone de bac ou un seau (type reçu : ${empRow.type}).`,
      );
    }

    const dateCibleGermination =
      parsed.dateCibleGermination !== undefined
        ? parsed.dateCibleGermination
        : calculerDateCibleGerminationDefaut(
            dateSemis,
            varRow.dureeGerminationMin,
            varRow.dureeGerminationMax,
          );

    const createdGroupe = tx
      .insert(groupePlants)
      .values({
        varieteId: varRow.id,
        emplacementId: empRow.id,
        lotGrainesId: lotRow.id,
        nombreGraines: parsed.nombreGraines,
        dateSemis,
        etat: "semé",
        dateCibleGermination,
        dateCibleRecolte: parsed.dateCibleRecolte ?? null,
        dateArrachage: null,
      })
      .returning()
      .get();

    tx.insert(historiqueEtatGroupe)
      .values({
        groupeId: createdGroupe.id,
        etat: "semé",
        date: dateSemis,
        ordre: 1,
      })
      .run();

    const journalEntry = enregistrerOperation(tx, {
      date: dateSemis,
      typeOperation: "semis",
      details: `Semis direct de ${varRow.nom} dans ${empRow.type} #${empRow.id} (lot #${lotRow.id})`,
      resultat: `Groupe #${createdGroupe.id} créé (~${parsed.nombreGraines} graines)`,
      operationSource: `groupe_plants:${createdGroupe.id}`,
    });

    return {
      groupe: createdGroupe,
      journalEntry,
    };
  });
}

// ============================================================================
// F-PL-03 — Enregistrer la germination (Plant & Groupe)
// ============================================================================

export interface GerminationPlantResult {
  plant: PlantRecord;
  historiqueEntry: HistoriqueEtatPlantRecord;
  suggestionPlacement: SuggestionPlacementResult | null;
  placementCree: PlacementPlateauVue | null;
  journalEntry: JournalOperationRecord;
}

export function enregistrerGerminationPlant(
  dbOrTx: DbOrTx,
  plantId: number,
  input: EnregistrerGerminationInput = {},
): GerminationPlantResult {
  const parsed = enregistrerGerminationSchema.parse(input);
  const date = parsed.date ?? todayIso();

  return dbOrTx.transaction((tx) => {
    const existing = tx
      .select()
      .from(plant)
      .where(eq(plant.id, plantId))
      .get();

    if (!existing) {
      throw new NotFoundError(`Plant introuvable (id=${plantId}).`);
    }

    verifierTransitionPlant(existing.etat, "germé");

    const varRow = tx
      .select({ nom: variete.nom })
      .from(variete)
      .where(eq(variete.id, existing.varieteId))
      .get();

    const empRow = tx
      .select()
      .from(emplacement)
      .where(eq(emplacement.id, existing.emplacementId))
      .get();

    const updated = tx
      .update(plant)
      .set({ etat: "germé" })
      .where(eq(plant.id, plantId))
      .returning()
      .get();

    const ordre = prochainOrdreHistoriquePlant(tx, plantId);
    const historiqueEntry = tx
      .insert(historiqueEtatPlant)
      .values({
        plantId,
        etat: "germé",
        date,
        ordre,
      })
      .returning()
      .get();

    let suggestionPlacement: SuggestionPlacementResult | null = null;
    let placementCree: PlacementPlateauVue | null = null;

    if (empRow && empRow.type === "alvéole" && empRow.plateauId !== null) {
      suggestionPlacement = suggererPlacementPlateau(tx, empRow.plateauId, {
        dateReference: date,
      });

      const dernierPlacement = tx
        .select()
        .from(placementPlateau)
        .where(eq(placementPlateau.plateauId, empRow.plateauId))
        .orderBy(desc(placementPlateau.date), desc(placementPlateau.id))
        .limit(1)
        .get();

      const expositionChangee =
        !dernierPlacement ||
        dernierPlacement.exposition !== suggestionPlacement.exposition;

      if (expositionChangee && parsed.creerSuggestionPlacement !== false) {
        placementCree = enregistrerPlacementPlateau(tx, {
          plateauId: empRow.plateauId,
          date,
          lieu: dernierPlacement?.lieu ?? suggestionPlacement.lieu,
          exposition: suggestionPlacement.exposition,
          statut: "suggéré",
        });
      }
    }

    const journalEntry = enregistrerOperation(tx, {
      date,
      typeOperation: "germination",
      details: `Germination du plant #${plantId} (${varRow?.nom ?? `variété #${existing.varieteId}`})`,
      resultat: placementCree
        ? `semé → germé (suggestion plateau : ${placementCree.exposition})`
        : "semé → germé",
      operationSource: `plant:${plantId}`,
    });

    return {
      plant: updated,
      historiqueEntry,
      suggestionPlacement,
      placementCree,
      journalEntry,
    };
  });
}

export interface GerminationGroupeResult {
  groupe: GroupePlantsRecord;
  historiqueEntries: HistoriqueEtatGroupeRecord[];
  journalEntry: JournalOperationRecord;
}

export function enregistrerGerminationGroupe(
  dbOrTx: DbOrTx,
  groupeId: number,
  input: EnregistrerGerminationInput = {},
): GerminationGroupeResult {
  const parsed = enregistrerGerminationSchema.parse(input);
  const date = parsed.date ?? todayIso();

  return dbOrTx.transaction((tx) => {
    const existing = tx
      .select()
      .from(groupePlants)
      .where(eq(groupePlants.id, groupeId))
      .get();

    if (!existing) {
      throw new NotFoundError(`Groupe de plants introuvable (id=${groupeId}).`);
    }

    // Semis direct : semé → germé → en croissance immédiatement
    verifierTransitionGroupe(existing.etat, "germé");
    verifierTransitionGroupe("germé", "en croissance");

    const varRow = tx
      .select({ nom: variete.nom })
      .from(variete)
      .where(eq(variete.id, existing.varieteId))
      .get();

    const updated = tx
      .update(groupePlants)
      .set({ etat: "en croissance" })
      .where(eq(groupePlants.id, groupeId))
      .returning()
      .get();

    const ordreBase = prochainOrdreHistoriqueGroupe(tx, groupeId);
    const histGerme = tx
      .insert(historiqueEtatGroupe)
      .values({
        groupeId,
        etat: "germé",
        date,
        ordre: ordreBase,
      })
      .returning()
      .get();

    const histCroissance = tx
      .insert(historiqueEtatGroupe)
      .values({
        groupeId,
        etat: "en croissance",
        date,
        ordre: ordreBase + 1,
      })
      .returning()
      .get();

    const journalEntry = enregistrerOperation(tx, {
      date,
      typeOperation: "germination",
      details: `Germination du groupe de plants #${groupeId} (${varRow?.nom ?? `variété #${existing.varieteId}`})`,
      resultat: "semé → germé → en croissance",
      operationSource: `groupe_plants:${groupeId}`,
    });

    return {
      groupe: updated,
      historiqueEntries: [histGerme, histCroissance],
      journalEntry,
    };
  });
}

// ============================================================================
// F-PL-04 — Scinder un plant (germination multiple)
// ============================================================================

export interface ScissionPlantResult {
  plantOrigine: PlantRecord;
  plantsCrees: PlantRecord[];
  consommableEasyplug: typeof consommableSemis.$inferSelect | null;
  journalEntry: JournalOperationRecord;
}

export function scinderPlant(
  dbOrTx: DbOrTx,
  plantId: number,
  input: ScinderPlantInput,
): ScissionPlantResult {
  const parsed = scinderPlantSchema.parse(input);
  const date = parsed.date ?? todayIso();
  const consommerEasyplug = parsed.consommerEasyplug ?? true;

  return dbOrTx.transaction((tx) => {
    const source = tx
      .select()
      .from(plant)
      .where(eq(plant.id, plantId))
      .get();

    if (!source) {
      throw new NotFoundError(`Plant introuvable (id=${plantId}).`);
    }

    if (source.etat !== "semé" && source.etat !== "germé") {
      throw new InvalidTransitionError(
        `Impossible de scinder le plant #${plantId} : l'état doit être « semé » ou « germé » (état courant : « ${source.etat} »).`,
        { plantId, etatCourant: source.etat },
      );
    }

    const empSource = tx
      .select()
      .from(emplacement)
      .where(eq(emplacement.id, source.emplacementId))
      .get();

    if (!empSource || empSource.type !== "alvéole") {
      throw new ValidationError(
        `La scission ne s'applique qu'à un plant issu d'un semis en plateau (alvéole).`,
      );
    }

    for (const destId of parsed.alveoleDestinationIds) {
      const check = verifierCapaciteEmplacement(tx, destId, 1, {
        strictAlveole: true,
      });
      if (check.emplacement.type !== "alvéole") {
        throw new ValidationError(
          `L'emplacement de destination #${destId} n'est pas une alvéole (type : ${check.emplacement.type}).`,
        );
      }
      if (check.emplacement.plateauId === null) {
        throw new ValidationError(
          `L'alvéole de destination #${destId} n'est rattachée à aucun plateau.`,
        );
      }
    }

    const histSource = tx
      .select()
      .from(historiqueEtatPlant)
      .where(eq(historiqueEtatPlant.plantId, source.id))
      .orderBy(asc(historiqueEtatPlant.ordre), asc(historiqueEtatPlant.id))
      .all();

    const varRow = tx
      .select({ nom: variete.nom })
      .from(variete)
      .where(eq(variete.id, source.varieteId))
      .get();

    const plantsCrees: PlantRecord[] = [];

    for (const destId of parsed.alveoleDestinationIds) {
      const nouveauPlant = tx
        .insert(plant)
        .values({
          varieteId: source.varieteId,
          origine: source.origine,
          lotGrainesId: source.lotGrainesId,
          dateSemis: source.dateSemis,
          // Les graines ont déjà été décomptées sur le plug d'origine : 0 pour éviter le double comptage du stock_restant
          nombreGraines: 0,
          fournisseurId: source.fournisseurId,
          referenceFournisseur: source.referenceFournisseur,
          dateAchat: source.dateAchat,
          emplacementId: destId,
          etat: source.etat,
          productionGraines: false,
          dateCibleGermination: source.dateCibleGermination,
          dateCibleRecolte: source.dateCibleRecolte,
          dateArrachage: null,
        })
        .returning()
        .get();

      if (histSource.length > 0) {
        tx.insert(historiqueEtatPlant)
          .values(
            histSource.map((h) => ({
              plantId: nouveauPlant.id,
              etat: h.etat,
              date: h.date,
              ordre: h.ordre,
            })),
          )
          .run();
      } else {
        tx.insert(historiqueEtatPlant)
          .values({
            plantId: nouveauPlant.id,
            etat: source.etat,
            date,
            ordre: 1,
          })
          .run();
      }

      plantsCrees.push(nouveauPlant);
    }

    const consommableEasyplug = consommerEasyplug
      ? decrementerEasyplug(tx, parsed.alveoleDestinationIds.length)
      : null;

    const journalEntry = enregistrerOperation(tx, {
      date,
      typeOperation: "germination",
      details: `Scission du plant #${source.id} (${varRow?.nom ?? `variété #${source.varieteId}`}) — germination multiple`,
      resultat: `${plantsCrees.length} nouveau(x) plant(s) créé(s) (#${plantsCrees.map((p) => p.id).join(", #")})`,
      operationSource: `plant:${source.id}`,
    });

    return {
      plantOrigine: source,
      plantsCrees,
      consommableEasyplug,
      journalEntry,
    };
  });
}

// ============================================================================
// F-PL-05 — Enregistrer un repiquage
// ============================================================================

export interface RepiquageResult {
  plant: PlantRecord;
  mouvement: MouvementRecord;
  historiqueEntry: HistoriqueEtatPlantRecord | null;
  plateauOrigineId: number | null;
  statutPlateauOrigine: StatutPlateau | null;
  plateauLibere: boolean;
  journalEntry: JournalOperationRecord;
}

export function enregistrerRepiquage(
  dbOrTx: DbOrTx,
  plantId: number,
  input: EnregistrerRepiquageInput,
): RepiquageResult {
  const parsed = enregistrerRepiquageSchema.parse(input);
  const date = parsed.date ?? todayIso();

  return dbOrTx.transaction((tx) => {
    const existing = tx
      .select()
      .from(plant)
      .where(eq(plant.id, plantId))
      .get();

    if (!existing) {
      throw new NotFoundError(`Plant introuvable (id=${plantId}).`);
    }

    if (existing.etat === "arraché" || existing.etat === "semé") {
      throw new InvalidTransitionError(
        `Impossible de repiquer le plant #${plantId} à l'état « ${existing.etat} ». Le plant doit au moins être germé.`,
        { plantId, etatCourant: existing.etat },
      );
    }

    if (existing.emplacementId === parsed.emplacementDestinationId) {
      throw new ValidationError(
        `L'emplacement de destination (#${parsed.emplacementDestinationId}) est identique à l'emplacement actuel du plant.`,
      );
    }

    const empOrigine = tx
      .select()
      .from(emplacement)
      .where(eq(emplacement.id, existing.emplacementId))
      .get();

    if (!empOrigine) {
      throw new NotFoundError(
        `Emplacement d'origine introuvable (id=${existing.emplacementId}).`,
      );
    }

    // Vérifie existence + capacité (godet = 1 -> CapacityError)
    const checkDest = verifierCapaciteEmplacement(
      tx,
      parsed.emplacementDestinationId,
      1,
    );

    if (checkDest.emplacement.type === "alvéole") {
      throw new ValidationError(
        `Un repiquage ne peut cibler qu'un godet, un seau ou une zone de bac (type reçu : alvéole).`,
      );
    }

    const varRow = tx
      .select({ nom: variete.nom })
      .from(variete)
      .where(eq(variete.id, existing.varieteId))
      .get();

    let nextEtat: EtatPlant = existing.etat;
    if (existing.etat === "germé") {
      verifierTransitionPlant(existing.etat, "en croissance");
      nextEtat = "en croissance";
    }

    const createdMouvement = tx
      .insert(mouvement)
      .values({
        plantId: existing.id,
        date,
        emplacementOrigineId: existing.emplacementId,
        emplacementDestinationId: parsed.emplacementDestinationId,
      })
      .returning()
      .get();

    const updated = tx
      .update(plant)
      .set({
        emplacementId: parsed.emplacementDestinationId,
        etat: nextEtat,
      })
      .where(eq(plant.id, existing.id))
      .returning()
      .get();

    let historiqueEntry: HistoriqueEtatPlantRecord | null = null;
    if (nextEtat !== existing.etat) {
      const ordre = prochainOrdreHistoriquePlant(tx, existing.id);
      historiqueEntry = tx
        .insert(historiqueEtatPlant)
        .values({
          plantId: existing.id,
          etat: nextEtat,
          date,
          ordre,
        })
        .returning()
        .get();
    }

    let plateauOrigineId: number | null = null;
    let statutPlateauOrigine: StatutPlateau | null = null;
    let plateauLibere = false;

    if (empOrigine.type === "alvéole" && empOrigine.plateauId !== null) {
      plateauOrigineId = empOrigine.plateauId;
      statutPlateauOrigine = calculerStatutPlateau(tx, plateauOrigineId);
      plateauLibere = statutPlateauOrigine === "disponible";
    }

    const journalEntry = enregistrerOperation(tx, {
      date,
      typeOperation: "repiquage",
      details: `Repiquage du plant #${existing.id} (${varRow?.nom ?? `variété #${existing.varieteId}`}) : emplacement #${empOrigine.id} → #${parsed.emplacementDestinationId}`,
      resultat: plateauLibere
        ? `État : ${nextEtat} ; plateau #${plateauOrigineId} libéré (disponible)`
        : `État : ${nextEtat}`,
      operationSource: `plant:${existing.id}`,
    });

    return {
      plant: updated,
      mouvement: createdMouvement,
      historiqueEntry,
      plateauOrigineId,
      statutPlateauOrigine,
      plateauLibere,
      journalEntry,
    };
  });
}

// ============================================================================
// F-PL-06 — Changer manuellement l'état d'un plant ou d'un groupe
// ============================================================================

export interface ChangerEtatPlantResult {
  plant: PlantRecord;
  historiqueEntry: HistoriqueEtatPlantRecord;
  journalEntry: JournalOperationRecord;
}

export function changerEtatPlant(
  dbOrTx: DbOrTx,
  plantId: number,
  input: ChangerEtatInput,
): ChangerEtatPlantResult {
  const parsed = changerEtatSchema.parse(input);
  const date = parsed.date ?? todayIso();

  return dbOrTx.transaction((tx) => {
    const existing = tx
      .select()
      .from(plant)
      .where(eq(plant.id, plantId))
      .get();

    if (!existing) {
      throw new NotFoundError(`Plant introuvable (id=${plantId}).`);
    }

    verifierTransitionPlant(existing.etat, parsed.nouvelEtat);

    const varRow = tx
      .select({ nom: variete.nom })
      .from(variete)
      .where(eq(variete.id, existing.varieteId))
      .get();

    const updated = tx
      .update(plant)
      .set({
        etat: parsed.nouvelEtat,
        ...(parsed.nouvelEtat === "arraché" ? { dateArrachage: date } : {}),
        ...(parsed.nouvelEtat === "en production de graines"
          ? { productionGraines: true }
          : {}),
      })
      .where(eq(plant.id, plantId))
      .returning()
      .get();

    const ordre = prochainOrdreHistoriquePlant(tx, plantId);
    const historiqueEntry = tx
      .insert(historiqueEtatPlant)
      .values({
        plantId,
        etat: parsed.nouvelEtat,
        date,
        ordre,
      })
      .returning()
      .get();

    const journalEntry = enregistrerOperation(tx, {
      date,
      typeOperation: typeOperationPourTransition(parsed.nouvelEtat),
      details:
        parsed.details ??
        `Changement d'état du plant #${plantId} (${varRow?.nom ?? `variété #${existing.varieteId}`})`,
      resultat: `${existing.etat} → ${parsed.nouvelEtat}`,
      operationSource: `plant:${plantId}`,
    });

    return {
      plant: updated,
      historiqueEntry,
      journalEntry,
    };
  });
}

export interface ChangerEtatGroupeResult {
  groupe: GroupePlantsRecord;
  historiqueEntry: HistoriqueEtatGroupeRecord;
  journalEntry: JournalOperationRecord;
}

export function changerEtatGroupe(
  dbOrTx: DbOrTx,
  groupeId: number,
  input: ChangerEtatInput,
): ChangerEtatGroupeResult {
  const parsed = changerEtatSchema.parse(input);
  const date = parsed.date ?? todayIso();

  return dbOrTx.transaction((tx) => {
    const existing = tx
      .select()
      .from(groupePlants)
      .where(eq(groupePlants.id, groupeId))
      .get();

    if (!existing) {
      throw new NotFoundError(`Groupe de plants introuvable (id=${groupeId}).`);
    }

    verifierTransitionGroupe(existing.etat, parsed.nouvelEtat);

    const varRow = tx
      .select({ nom: variete.nom })
      .from(variete)
      .where(eq(variete.id, existing.varieteId))
      .get();

    const updated = tx
      .update(groupePlants)
      .set({
        etat: parsed.nouvelEtat,
        ...(parsed.nouvelEtat === "arraché" ? { dateArrachage: date } : {}),
      })
      .where(eq(groupePlants.id, groupeId))
      .returning()
      .get();

    const ordre = prochainOrdreHistoriqueGroupe(tx, groupeId);
    const historiqueEntry = tx
      .insert(historiqueEtatGroupe)
      .values({
        groupeId,
        etat: parsed.nouvelEtat,
        date,
        ordre,
      })
      .returning()
      .get();

    const journalEntry = enregistrerOperation(tx, {
      date,
      typeOperation: typeOperationPourTransition(parsed.nouvelEtat),
      details:
        parsed.details ??
        `Changement d'état du groupe #${groupeId} (${varRow?.nom ?? `variété #${existing.varieteId}`})`,
      resultat: `${existing.etat} → ${parsed.nouvelEtat}`,
      operationSource: `groupe_plants:${groupeId}`,
    });

    return {
      groupe: updated,
      historiqueEntry,
      journalEntry,
    };
  });
}

// ============================================================================
// F-PL-07 — Sélectionner un plant pour la production de graines
// ============================================================================

export interface SelectionProductionGrainesResult {
  plant: PlantRecord;
  historiqueEntry: HistoriqueEtatPlantRecord;
  affectationProlongee: typeof affectationOccupation.$inferSelect | null;
  journalEntry: JournalOperationRecord;
}

export function selectionnerProductionGraines(
  dbOrTx: DbOrTx,
  plantId: number,
  input: SelectionnerProductionGrainesInput = {},
): SelectionProductionGrainesResult {
  const parsed = selectionnerProductionGrainesSchema.parse(input);
  const date = parsed.date ?? todayIso();

  return dbOrTx.transaction((tx) => {
    const existing = tx
      .select()
      .from(plant)
      .where(eq(plant.id, plantId))
      .get();

    if (!existing) {
      throw new NotFoundError(`Plant introuvable (id=${plantId}).`);
    }

    verifierTransitionPlant(existing.etat, "en production de graines");

    const varRow = tx
      .select({ nom: variete.nom })
      .from(variete)
      .where(eq(variete.id, existing.varieteId))
      .get();

    const updated = tx
      .update(plant)
      .set({
        productionGraines: true,
        etat: "en production de graines",
      })
      .where(eq(plant.id, plantId))
      .returning()
      .get();

    const ordre = prochainOrdreHistoriquePlant(tx, plantId);
    const historiqueEntry = tx
      .insert(historiqueEtatPlant)
      .values({
        plantId,
        etat: "en production de graines",
        date,
        ordre,
      })
      .returning()
      .get();

    let affectationProlongee: typeof affectationOccupation.$inferSelect | null =
      null;

    if (parsed.nouvelleDateFin) {
      let cibleAff: typeof affectationOccupation.$inferSelect | undefined;

      if (parsed.affectationId !== undefined) {
        cibleAff = tx
          .select()
          .from(affectationOccupation)
          .where(eq(affectationOccupation.id, parsed.affectationId))
          .get();
        if (!cibleAff) {
          throw new NotFoundError(
            `Affectation d'occupation introuvable (id=${parsed.affectationId}).`,
          );
        }
      } else {
        const dernierPlan = tx
          .select()
          .from(planOccupation)
          .where(eq(planOccupation.statutValidation, "validé"))
          .orderBy(desc(planOccupation.dateValidation), desc(planOccupation.id))
          .limit(1)
          .get();

        if (dernierPlan) {
          cibleAff = tx
            .select()
            .from(affectationOccupation)
            .where(
              and(
                eq(affectationOccupation.planOccupationId, dernierPlan.id),
                eq(affectationOccupation.emplacementId, existing.emplacementId),
                eq(affectationOccupation.varieteId, existing.varieteId),
              ),
            )
            .orderBy(
              desc(affectationOccupation.dateFin),
              desc(affectationOccupation.id),
            )
            .limit(1)
            .get();
        }
      }

      if (cibleAff) {
        if (parsed.nouvelleDateFin < cibleAff.dateDebut) {
          throw new ValidationError(
            `La nouvelle date de fin (${parsed.nouvelleDateFin}) ne peut pas être antérieure à la date de début de l'affectation (${cibleAff.dateDebut}).`,
          );
        }

        affectationProlongee = tx
          .update(affectationOccupation)
          .set({ dateFin: parsed.nouvelleDateFin })
          .where(eq(affectationOccupation.id, cibleAff.id))
          .returning()
          .get();
      }
    }

    const journalEntry = enregistrerOperation(tx, {
      date,
      typeOperation: "production de graines",
      details: `Sélection du plant #${plantId} (${varRow?.nom ?? `variété #${existing.varieteId}`}) pour la production de graines`,
      resultat: affectationProlongee
        ? `${existing.etat} → en production de graines (occupation prolongée jusqu'au ${affectationProlongee.dateFin})`
        : `${existing.etat} → en production de graines`,
      operationSource: `plant:${plantId}`,
    });

    return {
      plant: updated,
      historiqueEntry,
      affectationProlongee,
      journalEntry,
    };
  });
}

// ============================================================================
// F-PL-08 — Enregistrer l'arrachage (Plant & Groupe — transaction composable)
// ============================================================================

export interface ArrachagePlantResult {
  plant: PlantRecord;
  historiqueEntry: HistoriqueEtatPlantRecord;
  plateauOrigineId: number | null;
  statutPlateauOrigine: StatutPlateau | null;
  plateauLibere: boolean;
  journalEntry: JournalOperationRecord;
}

export function enregistrerArrachagePlant(
  dbOrTx: DbOrTx,
  plantId: number,
  input: EnregistrerArrachageInput = {},
): ArrachagePlantResult {
  const parsed = enregistrerArrachageSchema.parse(input);
  const date = parsed.date ?? todayIso();

  return dbOrTx.transaction((tx) => {
    const existing = tx
      .select()
      .from(plant)
      .where(eq(plant.id, plantId))
      .get();

    if (!existing) {
      throw new NotFoundError(`Plant introuvable (id=${plantId}).`);
    }

    verifierTransitionPlant(existing.etat, "arraché");

    const varRow = tx
      .select({ nom: variete.nom })
      .from(variete)
      .where(eq(variete.id, existing.varieteId))
      .get();

    const empRow = tx
      .select()
      .from(emplacement)
      .where(eq(emplacement.id, existing.emplacementId))
      .get();

    const updated = tx
      .update(plant)
      .set({
        etat: "arraché",
        dateArrachage: date,
      })
      .where(eq(plant.id, plantId))
      .returning()
      .get();

    const ordre = prochainOrdreHistoriquePlant(tx, plantId);
    const historiqueEntry = tx
      .insert(historiqueEtatPlant)
      .values({
        plantId,
        etat: "arraché",
        date,
        ordre,
      })
      .returning()
      .get();

    let plateauOrigineId: number | null = null;
    let statutPlateauOrigine: StatutPlateau | null = null;
    let plateauLibere = false;

    if (empRow && empRow.type === "alvéole" && empRow.plateauId !== null) {
      plateauOrigineId = empRow.plateauId;
      statutPlateauOrigine = calculerStatutPlateau(tx, plateauOrigineId);
      plateauLibere = statutPlateauOrigine === "disponible";
    }

    const journalEntry = enregistrerOperation(tx, {
      date,
      typeOperation: "arrachage",
      details: parsed.motif
        ? `Arrachage du plant #${plantId} (${varRow?.nom ?? `variété #${existing.varieteId}`}) — ${parsed.motif}`
        : `Arrachage du plant #${plantId} (${varRow?.nom ?? `variété #${existing.varieteId}`})`,
      resultat: `${existing.etat} → arraché (emplacement #${existing.emplacementId} libéré)`,
      operationSource: `plant:${plantId}`,
    });

    return {
      plant: updated,
      historiqueEntry,
      plateauOrigineId,
      statutPlateauOrigine,
      plateauLibere,
      journalEntry,
    };
  });
}

export interface ArrachageGroupeResult {
  groupe: GroupePlantsRecord;
  historiqueEntry: HistoriqueEtatGroupeRecord;
  journalEntry: JournalOperationRecord;
}

export function enregistrerArrachageGroupe(
  dbOrTx: DbOrTx,
  groupeId: number,
  input: EnregistrerArrachageInput = {},
): ArrachageGroupeResult {
  const parsed = enregistrerArrachageSchema.parse(input);
  const date = parsed.date ?? todayIso();

  return dbOrTx.transaction((tx) => {
    const existing = tx
      .select()
      .from(groupePlants)
      .where(eq(groupePlants.id, groupeId))
      .get();

    if (!existing) {
      throw new NotFoundError(`Groupe de plants introuvable (id=${groupeId}).`);
    }

    verifierTransitionGroupe(existing.etat, "arraché");

    const varRow = tx
      .select({ nom: variete.nom })
      .from(variete)
      .where(eq(variete.id, existing.varieteId))
      .get();

    const updated = tx
      .update(groupePlants)
      .set({
        etat: "arraché",
        dateArrachage: date,
      })
      .where(eq(groupePlants.id, groupeId))
      .returning()
      .get();

    const ordre = prochainOrdreHistoriqueGroupe(tx, groupeId);
    const historiqueEntry = tx
      .insert(historiqueEtatGroupe)
      .values({
        groupeId,
        etat: "arraché",
        date,
        ordre,
      })
      .returning()
      .get();

    const journalEntry = enregistrerOperation(tx, {
      date,
      typeOperation: "arrachage",
      details: parsed.motif
        ? `Arrachage du groupe #${groupeId} (${varRow?.nom ?? `variété #${existing.varieteId}`}) — ${parsed.motif}`
        : `Arrachage du groupe #${groupeId} (${varRow?.nom ?? `variété #${existing.varieteId}`})`,
      resultat: `${existing.etat} → arraché (emplacement #${existing.emplacementId} libéré)`,
      operationSource: `groupe_plants:${groupeId}`,
    });

    return {
      groupe: updated,
      historiqueEntry,
      journalEntry,
    };
  });
}

// ============================================================================
// F-PL-09 — Enregistrer l'achat de plants (composable avec F-AC-02)
// ============================================================================

export interface AchatPlantsResult {
  plants: PlantRecord[];
  journalEntry: JournalOperationRecord;
}

export function enregistrerAchatPlants(
  dbOrTx: DbOrTx,
  input: EnregistrerAchatPlantsInput,
): AchatPlantsResult {
  const parsed = enregistrerAchatPlantsSchema.parse(input);
  const dateAchat = parsed.dateAchat ?? todayIso();

  return dbOrTx.transaction((tx) => {
    const varRow = tx
      .select()
      .from(variete)
      .where(eq(variete.id, parsed.varieteId))
      .get();

    if (!varRow) {
      throw new NotFoundError(`Variété introuvable (id=${parsed.varieteId}).`);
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

    const createdPlants: PlantRecord[] = [];

    for (const emplacementId of parsed.emplacementIds) {
      const check = verifierCapaciteEmplacement(tx, emplacementId, 1);

      if (check.emplacement.type === "alvéole") {
        throw new ValidationError(
          `Un plant acheté ne peut pas être installé dans une alvéole de plateau (emplacement #${emplacementId}).`,
        );
      }

      const created = tx
        .insert(plant)
        .values({
          varieteId: varRow.id,
          origine: "achat",
          lotGrainesId: null,
          dateSemis: null,
          nombreGraines: null,
          fournisseurId: fournRow.id,
          referenceFournisseur: parsed.referenceFournisseur ?? null,
          dateAchat,
          emplacementId,
          etat: "en croissance",
          productionGraines: false,
          dateCibleGermination: null,
          dateCibleRecolte: parsed.dateCibleRecolte ?? null,
          dateArrachage: null,
        })
        .returning()
        .get();

      tx.insert(historiqueEtatPlant)
        .values({
          plantId: created.id,
          etat: "en croissance",
          date: dateAchat,
          ordre: 1,
        })
        .run();

      createdPlants.push(created);
    }

    const journalEntry = enregistrerOperation(tx, {
      date: dateAchat,
      typeOperation: "achat",
      details: `Achat de ${createdPlants.length} plant(s) de ${varRow.nom} chez ${fournRow.nom}${parsed.referenceFournisseur ? ` (réf. ${parsed.referenceFournisseur})` : ""}`,
      resultat: `${createdPlants.length} plant(s) créés directement à l'état « en croissance »`,
      operationSource: `plant:${createdPlants[0]!.id}`,
    });

    return {
      plants: createdPlants,
      journalEntry,
    };
  });
}
