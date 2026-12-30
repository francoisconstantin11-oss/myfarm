import { and, asc, eq, inArray, ne, or } from "drizzle-orm";
import {
  affectationOccupation,
  agencementVisuel,
  bac,
  emplacement,
  groupePlants,
  instructionOccupation,
  mouvement,
  placementPlateau,
  planSemis,
  plant,
  plateauSemis,
  tour,
} from "@/db/schema";
import type {
  Exposition,
  Lieu,
  StatutPlateau,
} from "@/db/schema/00-enums";
import { STRUCTURE_MYFARM_PASSION } from "@/shared/domain/constants";
import {
  CapacityError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from "@/shared/errors";
import {
  listerAgencement,
  todayIso,
  type AgencementVisuelVue,
  type DbOrTx,
  type PlacementPlateauVue,
} from "./queries";
import {
  creerBacSchema,
  creerEmplacementSchema,
  creerPlateauSchema,
  creerTourSchema,
  creerZoneBacSchema,
  enregistrerPlacementPlateauSchema,
  mettreAJourAgencementSchema,
  modifierBacSchema,
  modifierEmplacementSchema,
  modifierPlateauSchema,
  modifierTourSchema,
  modifierZoneBacSchema,
  reordonnerZonesBacSchema,
  validerPlacementPlateauSchema,
  type AgencementItemInput,
  type CreerBacInput,
  type CreerEmplacementInput,
  type CreerPlateauInput,
  type CreerTourInput,
  type CreerZoneBacInput,
  type EnregistrerPlacementPlateauInput,
  type ModifierBacInput,
  type ModifierEmplacementInput,
  type ModifierPlateauInput,
  type ModifierTourInput,
  type ReordonnerZonesBacInput,
} from "./schemas";

function deriverNomSeau(numeroTour: string): string {
  const match = /^T(\d+)$/i.exec(numeroTour.trim());
  if (match && match[1]) {
    return `S${match[1]}`;
  }
  return `S-${numeroTour.trim()}`;
}

function verifierEmplacementsSupprimables(
  tx: DbOrTx,
  emplacementIds: number[],
  libelle: string,
): void {
  if (emplacementIds.length === 0) return;

  const plantsActifs = tx
    .select({ id: plant.id })
    .from(plant)
    .where(
      and(
        inArray(plant.emplacementId, emplacementIds),
        ne(plant.etat, "arraché"),
      ),
    )
    .all();

  if (plantsActifs.length > 0) {
    throw new ConflictError(
      `Impossible de supprimer ${libelle} : ${plantsActifs.length} plant(s) actif(s) y sont présents.`,
      { nbPlantsActifs: plantsActifs.length },
    );
  }

  const groupesActifs = tx
    .select({ id: groupePlants.id })
    .from(groupePlants)
    .where(
      and(
        inArray(groupePlants.emplacementId, emplacementIds),
        ne(groupePlants.etat, "arraché"),
      ),
    )
    .all();

  if (groupesActifs.length > 0) {
    throw new ConflictError(
      `Impossible de supprimer ${libelle} : ${groupesActifs.length} groupe(s) de plants actif(s) y sont présents.`,
      { nbGroupesActifs: groupesActifs.length },
    );
  }

  const plantsHist = tx
    .select({ id: plant.id })
    .from(plant)
    .where(inArray(plant.emplacementId, emplacementIds))
    .limit(1)
    .get();

  const groupesHist = tx
    .select({ id: groupePlants.id })
    .from(groupePlants)
    .where(inArray(groupePlants.emplacementId, emplacementIds))
    .limit(1)
    .get();

  const mouvHist = tx
    .select({ id: mouvement.id })
    .from(mouvement)
    .where(
      or(
        inArray(mouvement.emplacementOrigineId, emplacementIds),
        inArray(mouvement.emplacementDestinationId, emplacementIds),
      ),
    )
    .limit(1)
    .get();

  const planSemisRef = tx
    .select({ id: planSemis.id })
    .from(planSemis)
    .where(inArray(planSemis.emplacementCibleId, emplacementIds))
    .limit(1)
    .get();

  const instrRef = tx
    .select({ id: instructionOccupation.id })
    .from(instructionOccupation)
    .where(inArray(instructionOccupation.emplacementImposeId, emplacementIds))
    .limit(1)
    .get();

  const affRef = tx
    .select({ id: affectationOccupation.id })
    .from(affectationOccupation)
    .where(inArray(affectationOccupation.emplacementId, emplacementIds))
    .limit(1)
    .get();

  if (
    plantsHist ||
    groupesHist ||
    mouvHist ||
    planSemisRef ||
    instrRef ||
    affRef
  ) {
    throw new ConflictError(
      `Impossible de supprimer ${libelle} : des données historiques ou de planification y sont encore rattachées.`,
    );
  }
}

// ============================================================================
// F-EM-01 — CRUD Bac
// ============================================================================

export function creerBac(dbOrTx: DbOrTx, input: CreerBacInput) {
  const data = creerBacSchema.parse(input);
  const existing = dbOrTx
    .select({ id: bac.id })
    .from(bac)
    .where(eq(bac.numero, data.numero))
    .get();

  if (existing) {
    throw new ConflictError(`Un bac portant le numéro "${data.numero}" existe déjà.`);
  }

  return dbOrTx
    .insert(bac)
    .values({ numero: data.numero })
    .returning()
    .get();
}

export function modifierBac(
  dbOrTx: DbOrTx,
  bacId: number,
  input: ModifierBacInput,
) {
  const data = modifierBacSchema.parse(input);
  const existing = dbOrTx.select().from(bac).where(eq(bac.id, bacId)).get();
  if (!existing) {
    throw new NotFoundError(`Bac #${bacId} introuvable.`);
  }

  if (existing.numero !== data.numero) {
    const duplicate = dbOrTx
      .select({ id: bac.id })
      .from(bac)
      .where(eq(bac.numero, data.numero))
      .get();
    if (duplicate) {
      throw new ConflictError(
        `Un bac portant le numéro "${data.numero}" existe déjà.`,
      );
    }
  }

  return dbOrTx
    .update(bac)
    .set({ numero: data.numero })
    .where(eq(bac.id, bacId))
    .returning()
    .get();
}

export function supprimerBac(dbOrTx: DbOrTx, bacId: number) {
  return dbOrTx.transaction((tx) => {
    const existing = tx.select().from(bac).where(eq(bac.id, bacId)).get();
    if (!existing) {
      throw new NotFoundError(`Bac #${bacId} introuvable.`);
    }

    const zones = tx
      .select({ id: emplacement.id })
      .from(emplacement)
      .where(eq(emplacement.bacId, bacId))
      .all();

    verifierEmplacementsSupprimables(
      tx,
      zones.map((z) => z.id),
      `le bac ${existing.numero}`,
    );

    tx.delete(bac).where(eq(bac.id, bacId)).run();
    return existing;
  });
}

// ============================================================================
// F-EM-01 — CRUD Tour (génération automatique de 9 godets + 1 seau)
// ============================================================================

export function creerTour(dbOrTx: DbOrTx, input: CreerTourInput) {
  const data = creerTourSchema.parse(input);

  return dbOrTx.transaction((tx) => {
    const existing = tx
      .select({ id: tour.id })
      .from(tour)
      .where(eq(tour.numero, data.numero))
      .get();

    if (existing) {
      throw new ConflictError(
        `Une tour portant le numéro "${data.numero}" existe déjà.`,
      );
    }

    const createdTour = tx
      .insert(tour)
      .values({ numero: data.numero })
      .returning()
      .get();

    const godetsValues = Array.from(
      { length: STRUCTURE_MYFARM_PASSION.godetsParTour },
      (_, idx) => ({
        type: "godet" as const,
        tourId: createdTour.id,
        position: idx + 1,
      }),
    );

    const godets = tx
      .insert(emplacement)
      .values(godetsValues)
      .returning()
      .all();

    const seau = tx
      .insert(emplacement)
      .values({
        type: "seau",
        tourId: createdTour.id,
        nom: data.nomSeau ?? deriverNomSeau(data.numero),
      })
      .returning()
      .get();

    return {
      tour: createdTour,
      godets,
      seau,
    };
  });
}

export function modifierTour(
  dbOrTx: DbOrTx,
  tourId: number,
  input: ModifierTourInput,
) {
  const data = modifierTourSchema.parse(input);
  const existing = dbOrTx.select().from(tour).where(eq(tour.id, tourId)).get();
  if (!existing) {
    throw new NotFoundError(`Tour #${tourId} introuvable.`);
  }

  if (existing.numero !== data.numero) {
    const duplicate = dbOrTx
      .select({ id: tour.id })
      .from(tour)
      .where(eq(tour.numero, data.numero))
      .get();
    if (duplicate) {
      throw new ConflictError(
        `Une tour portant le numéro "${data.numero}" existe déjà.`,
      );
    }
  }

  return dbOrTx
    .update(tour)
    .set({ numero: data.numero })
    .where(eq(tour.id, tourId))
    .returning()
    .get();
}

export function supprimerTour(dbOrTx: DbOrTx, tourId: number) {
  return dbOrTx.transaction((tx) => {
    const existing = tx.select().from(tour).where(eq(tour.id, tourId)).get();
    if (!existing) {
      throw new NotFoundError(`Tour #${tourId} introuvable.`);
    }

    const emps = tx
      .select({ id: emplacement.id })
      .from(emplacement)
      .where(eq(emplacement.tourId, tourId))
      .all();

    verifierEmplacementsSupprimables(
      tx,
      emps.map((e) => e.id),
      `la tour ${existing.numero}`,
    );

    tx.delete(tour).where(eq(tour.id, tourId)).run();
    return existing;
  });
}

// ============================================================================
// F-EM-01 — CRUD Plateau de semis (24 alvéoles + remplacement numéro persistant)
// ============================================================================

export function creerPlateau(dbOrTx: DbOrTx, input: CreerPlateauInput) {
  const data = creerPlateauSchema.parse(input);

  return dbOrTx.transaction((tx) => {
    const existing = tx
      .select({ id: plateauSemis.id })
      .from(plateauSemis)
      .where(eq(plateauSemis.numero, data.numero))
      .get();

    if (existing) {
      throw new ConflictError(
        `Un plateau de semis portant le numéro "${data.numero}" existe déjà.`,
      );
    }

    const createdPlateau = tx
      .insert(plateauSemis)
      .values({ numero: data.numero })
      .returning()
      .get();

    const alveolesValues = Array.from(
      { length: STRUCTURE_MYFARM_PASSION.alveolesParPlateau },
      (_, idx) => ({
        type: "alvéole" as const,
        plateauId: createdPlateau.id,
        position: idx + 1,
      }),
    );

    const alveoles = tx
      .insert(emplacement)
      .values(alveolesValues)
      .returning()
      .all();

    return {
      plateau: createdPlateau,
      statut: "disponible" as StatutPlateau,
      alveoles,
    };
  });
}

export function modifierPlateau(
  dbOrTx: DbOrTx,
  plateauId: number,
  input: ModifierPlateauInput,
) {
  const data = modifierPlateauSchema.parse(input);
  const existing = dbOrTx
    .select()
    .from(plateauSemis)
    .where(eq(plateauSemis.id, plateauId))
    .get();
  if (!existing) {
    throw new NotFoundError(`Plateau de semis #${plateauId} introuvable.`);
  }

  if (existing.numero !== data.numero) {
    const duplicate = dbOrTx
      .select({ id: plateauSemis.id })
      .from(plateauSemis)
      .where(eq(plateauSemis.numero, data.numero))
      .get();
    if (duplicate) {
      throw new ConflictError(
        `Un plateau de semis portant le numéro "${data.numero}" existe déjà.`,
      );
    }
  }

  return dbOrTx
    .update(plateauSemis)
    .set({ numero: data.numero })
    .where(eq(plateauSemis.id, plateauId))
    .returning()
    .get();
}

/**
 * Remplace un plateau de semis physiquement endommagé en conservant
 * son numéro persistant (règle F-EM-01).
 * - Refuse le remplacement tant que des plants actifs occupent ses alvéoles.
 * - Si aucun historique ne référence l'ancien plateau, recrée un plateau neuf
 *   avec le même numéro et 24 nouvelles alvéoles (positions 1..24).
 * - Si un historique existe (plants arrachés, mouvements, plans de semis),
 *   conserve le numéro persistant en place et garantit l'intégrité des 24 alvéoles.
 */
export function remplacerPlateau(dbOrTx: DbOrTx, plateauId: number) {
  return dbOrTx.transaction((tx) => {
    const existing = tx
      .select()
      .from(plateauSemis)
      .where(eq(plateauSemis.id, plateauId))
      .get();
    if (!existing) {
      throw new NotFoundError(`Plateau de semis #${plateauId} introuvable.`);
    }

    const alveoles = tx
      .select()
      .from(emplacement)
      .where(
        and(
          eq(emplacement.plateauId, plateauId),
          eq(emplacement.type, "alvéole"),
        ),
      )
      .orderBy(asc(emplacement.position))
      .all();

    const alveoleIds = alveoles.map((a) => a.id);

    if (alveoleIds.length > 0) {
      const activePlants = tx
        .select({ id: plant.id })
        .from(plant)
        .where(
          and(
            inArray(plant.emplacementId, alveoleIds),
            ne(plant.etat, "arraché"),
          ),
        )
        .all();

      if (activePlants.length > 0) {
        throw new ConflictError(
          `Impossible de remplacer le plateau ${existing.numero} : il est actuellement occupé par ${activePlants.length} plant(s) actif(s).`,
        );
      }
    }

    const hasPlantRef =
      alveoleIds.length > 0 &&
      Boolean(
        tx
          .select({ id: plant.id })
          .from(plant)
          .where(inArray(plant.emplacementId, alveoleIds))
          .limit(1)
          .get(),
      );
    const hasMouvRef =
      alveoleIds.length > 0 &&
      Boolean(
        tx
          .select({ id: mouvement.id })
          .from(mouvement)
          .where(
            or(
              inArray(mouvement.emplacementOrigineId, alveoleIds),
              inArray(mouvement.emplacementDestinationId, alveoleIds),
            ),
          )
          .limit(1)
          .get(),
      );
    const hasPlanRef = Boolean(
      tx
        .select({ id: planSemis.id })
        .from(planSemis)
        .where(eq(planSemis.plateauCibleId, plateauId))
        .limit(1)
        .get(),
    );

    if (!hasPlantRef && !hasMouvRef && !hasPlanRef) {
      const numeroPersistant = existing.numero;
      tx.delete(plateauSemis).where(eq(plateauSemis.id, plateauId)).run();

      const nouveauPlateau = tx
        .insert(plateauSemis)
        .values({ numero: numeroPersistant })
        .returning()
        .get();

      const nouvellesAlveoles = tx
        .insert(emplacement)
        .values(
          Array.from(
            { length: STRUCTURE_MYFARM_PASSION.alveolesParPlateau },
            (_, idx) => ({
              type: "alvéole" as const,
              plateauId: nouveauPlateau.id,
              position: idx + 1,
            }),
          ),
        )
        .returning()
        .all();

      return {
        plateau: nouveauPlateau,
        statut: "disponible" as StatutPlateau,
        alveoles: nouvellesAlveoles,
        ancienPlateauId: plateauId,
        numeroConserve: true,
        reinitialiseEnPlace: false,
      };
    }

    // Historique présent : on conserve l'identité et le numéro persistant, et on complète si besoin les 24 alvéoles
    const existingPositions = new Set(alveoles.map((a) => a.position));
    const missingPositions: number[] = [];
    for (let pos = 1; pos <= STRUCTURE_MYFARM_PASSION.alveolesParPlateau; pos++) {
      if (!existingPositions.has(pos)) {
        missingPositions.push(pos);
      }
    }
    if (missingPositions.length > 0) {
      tx.insert(emplacement)
        .values(
          missingPositions.map((position) => ({
            type: "alvéole" as const,
            plateauId: existing.id,
            position,
          })),
        )
        .run();
    }

    const alveolesFinales = tx
      .select()
      .from(emplacement)
      .where(
        and(
          eq(emplacement.plateauId, existing.id),
          eq(emplacement.type, "alvéole"),
        ),
      )
      .orderBy(asc(emplacement.position))
      .all();

    return {
      plateau: existing,
      statut: "disponible" as StatutPlateau,
      alveoles: alveolesFinales,
      ancienPlateauId: existing.id,
      numeroConserve: true,
      reinitialiseEnPlace: true,
    };
  });
}

export function supprimerPlateau(dbOrTx: DbOrTx, plateauId: number) {
  return dbOrTx.transaction((tx) => {
    const existing = tx
      .select()
      .from(plateauSemis)
      .where(eq(plateauSemis.id, plateauId))
      .get();
    if (!existing) {
      throw new NotFoundError(`Plateau de semis #${plateauId} introuvable.`);
    }

    const planRef = tx
      .select({ id: planSemis.id })
      .from(planSemis)
      .where(eq(planSemis.plateauCibleId, plateauId))
      .limit(1)
      .get();

    if (planRef) {
      throw new ConflictError(
        `Impossible de supprimer le plateau ${existing.numero} : il est référencé par un plan de semis.`,
      );
    }

    const alveoles = tx
      .select({ id: emplacement.id })
      .from(emplacement)
      .where(eq(emplacement.plateauId, plateauId))
      .all();

    verifierEmplacementsSupprimables(
      tx,
      alveoles.map((a) => a.id),
      `le plateau ${existing.numero}`,
    );

    tx.delete(plateauSemis).where(eq(plateauSemis.id, plateauId)).run();
    return existing;
  });
}

// ============================================================================
// F-EM-02 — CRUD Emplacements & Zones dynamiques de bac
// ============================================================================

export function creerEmplacement(dbOrTx: DbOrTx, input: CreerEmplacementInput) {
  const data = creerEmplacementSchema.parse(input);

  return dbOrTx.transaction((tx) => {
    if (data.type === "godet") {
      const tRow = tx
        .select({ id: tour.id })
        .from(tour)
        .where(eq(tour.id, data.tourId!))
        .get();
      if (!tRow) {
        throw new NotFoundError(`Tour #${data.tourId} introuvable.`);
      }
      const dup = tx
        .select({ id: emplacement.id })
        .from(emplacement)
        .where(
          and(
            eq(emplacement.type, "godet"),
            eq(emplacement.tourId, data.tourId!),
            eq(emplacement.position, data.position!),
          ),
        )
        .get();
      if (dup) {
        throw new ConflictError(
          `Le godet position ${data.position} existe déjà sur la tour #${data.tourId}.`,
        );
      }
      return tx
        .insert(emplacement)
        .values({
          type: "godet",
          tourId: data.tourId!,
          position: data.position!,
        })
        .returning()
        .get();
    }

    if (data.type === "seau") {
      const tRow = tx
        .select()
        .from(tour)
        .where(eq(tour.id, data.tourId!))
        .get();
      if (!tRow) {
        throw new NotFoundError(`Tour #${data.tourId} introuvable.`);
      }
      const dup = tx
        .select({ id: emplacement.id })
        .from(emplacement)
        .where(
          and(
            eq(emplacement.type, "seau"),
            eq(emplacement.tourId, data.tourId!),
          ),
        )
        .get();
      if (dup) {
        throw new ConflictError(
          `La tour ${tRow.numero} possède déjà un seau.`,
        );
      }
      return tx
        .insert(emplacement)
        .values({
          type: "seau",
          tourId: data.tourId!,
          nom: data.nom ?? deriverNomSeau(tRow.numero),
        })
        .returning()
        .get();
    }

    if (data.type === "alvéole") {
      const pRow = tx
        .select({ id: plateauSemis.id })
        .from(plateauSemis)
        .where(eq(plateauSemis.id, data.plateauId!))
        .get();
      if (!pRow) {
        throw new NotFoundError(
          `Plateau de semis #${data.plateauId} introuvable.`,
        );
      }
      const dup = tx
        .select({ id: emplacement.id })
        .from(emplacement)
        .where(
          and(
            eq(emplacement.type, "alvéole"),
            eq(emplacement.plateauId, data.plateauId!),
            eq(emplacement.position, data.position!),
          ),
        )
        .get();
      if (dup) {
        throw new ConflictError(
          `L'alvéole position ${data.position} existe déjà sur le plateau #${data.plateauId}.`,
        );
      }
      return tx
        .insert(emplacement)
        .values({
          type: "alvéole",
          plateauId: data.plateauId!,
          position: data.position!,
        })
        .returning()
        .get();
    }

    // type === "zone de bac"
    return creerZoneBac(tx, {
      bacId: data.bacId!,
      nom: data.nom!,
      ordre: data.ordre ?? undefined,
    });
  });
}

export function modifierEmplacement(
  dbOrTx: DbOrTx,
  emplacementId: number,
  input: ModifierEmplacementInput,
) {
  const data = modifierEmplacementSchema.parse(input);
  const existing = dbOrTx
    .select()
    .from(emplacement)
    .where(eq(emplacement.id, emplacementId))
    .get();

  if (!existing) {
    throw new NotFoundError(`Emplacement #${emplacementId} introuvable.`);
  }

  return dbOrTx
    .update(emplacement)
    .set({
      ...(data.nom !== undefined ? { nom: data.nom } : {}),
      ...(data.ordre !== undefined ? { ordre: data.ordre } : {}),
      ...(data.position !== undefined ? { position: data.position } : {}),
    })
    .where(eq(emplacement.id, emplacementId))
    .returning()
    .get();
}

export function supprimerEmplacement(dbOrTx: DbOrTx, emplacementId: number) {
  return dbOrTx.transaction((tx) => {
    const existing = tx
      .select()
      .from(emplacement)
      .where(eq(emplacement.id, emplacementId))
      .get();
    if (!existing) {
      throw new NotFoundError(`Emplacement #${emplacementId} introuvable.`);
    }

    verifierEmplacementsSupprimables(
      tx,
      [emplacementId],
      `l'emplacement #${emplacementId}`,
    );

    tx.delete(emplacement).where(eq(emplacement.id, emplacementId)).run();
    return existing;
  });
}

export function creerZoneBac(dbOrTx: DbOrTx, input: CreerZoneBacInput) {
  const data = creerZoneBacSchema.parse(input);

  return dbOrTx.transaction((tx) => {
    const bacRow = tx
      .select()
      .from(bac)
      .where(eq(bac.id, data.bacId))
      .get();
    if (!bacRow) {
      throw new NotFoundError(`Bac #${data.bacId} introuvable.`);
    }

    let ordre = data.ordre;
    if (ordre === undefined) {
      const existingZones = tx
        .select({ ordre: emplacement.ordre })
        .from(emplacement)
        .where(
          and(
            eq(emplacement.type, "zone de bac"),
            eq(emplacement.bacId, data.bacId),
          ),
        )
        .all();
      const maxOrdre = existingZones.reduce(
        (acc, z) => (z.ordre !== null && z.ordre > acc ? z.ordre : acc),
        0,
      );
      ordre = maxOrdre + 1;
    }

    return tx
      .insert(emplacement)
      .values({
        type: "zone de bac",
        bacId: data.bacId,
        nom: data.nom,
        ordre,
      })
      .returning()
      .get();
  });
}

export function modifierZoneBac(
  dbOrTx: DbOrTx,
  zoneId: number,
  input: { nom?: string; ordre?: number },
) {
  const data = modifierZoneBacSchema.parse({ zoneId, ...input });

  const existing = dbOrTx
    .select()
    .from(emplacement)
    .where(eq(emplacement.id, data.zoneId))
    .get();

  if (!existing) {
    throw new NotFoundError(`Zone de bac #${data.zoneId} introuvable.`);
  }
  if (existing.type !== "zone de bac") {
    throw new ValidationError(
      `L'emplacement #${data.zoneId} n'est pas une zone de bac (type : ${existing.type}).`,
    );
  }

  return dbOrTx
    .update(emplacement)
    .set({
      ...(data.nom !== undefined ? { nom: data.nom } : {}),
      ...(data.ordre !== undefined ? { ordre: data.ordre } : {}),
    })
    .where(eq(emplacement.id, data.zoneId))
    .returning()
    .get();
}

export function reordonnerZonesBac(
  dbOrTx: DbOrTx,
  input: ReordonnerZonesBacInput,
) {
  const data = reordonnerZonesBacSchema.parse(input);

  return dbOrTx.transaction((tx) => {
    const bacRow = tx
      .select()
      .from(bac)
      .where(eq(bac.id, data.bacId))
      .get();
    if (!bacRow) {
      throw new NotFoundError(`Bac #${data.bacId} introuvable.`);
    }

    const zonesExistantes = tx
      .select()
      .from(emplacement)
      .where(
        and(
          eq(emplacement.type, "zone de bac"),
          eq(emplacement.bacId, data.bacId),
        ),
      )
      .all();

    const idsExistants = new Set(zonesExistantes.map((z) => z.id));

    for (const id of data.zoneIds) {
      if (!idsExistants.has(id)) {
        throw new ValidationError(
          `La zone #${id} n'appartient pas au bac ${bacRow.numero}.`,
        );
      }
    }

    if (data.zoneIds.length !== zonesExistantes.length) {
      throw new ValidationError(
        `Toutes les zones du bac ${bacRow.numero} (${zonesExistantes.length}) doivent être fournies pour le réordonnancement.`,
      );
    }

    data.zoneIds.forEach((zoneId, idx) => {
      tx.update(emplacement)
        .set({ ordre: idx + 1 })
        .where(eq(emplacement.id, zoneId))
        .run();
    });

    return tx
      .select()
      .from(emplacement)
      .where(
        and(
          eq(emplacement.type, "zone de bac"),
          eq(emplacement.bacId, data.bacId),
        ),
      )
      .orderBy(asc(emplacement.ordre), asc(emplacement.id))
      .all();
  });
}

export function supprimerZoneBac(dbOrTx: DbOrTx, zoneId: number) {
  return dbOrTx.transaction((tx) => {
    const existing = tx
      .select()
      .from(emplacement)
      .where(eq(emplacement.id, zoneId))
      .get();

    if (!existing) {
      throw new NotFoundError(`Zone de bac #${zoneId} introuvable.`);
    }
    if (existing.type !== "zone de bac") {
      throw new ValidationError(
        `L'emplacement #${zoneId} n'est pas une zone de bac (type : ${existing.type}).`,
      );
    }

    verifierEmplacementsSupprimables(
      tx,
      [zoneId],
      `la zone "${existing.nom ?? `#${zoneId}`}"`,
    );

    tx.delete(emplacement).where(eq(emplacement.id, zoneId)).run();
    return existing;
  });
}

// ============================================================================
// F-EM-02 — Vérification de capacité (godet = 1, autres illimités)
// ============================================================================

export interface VerificationCapaciteOptions {
  /**
   * Si true, vérifie également que l'alvéole ne dépasse pas 1 plant actif
   * (utile lors d'un semis initial ou d'une scission en alvéole libre).
   */
  strictAlveole?: boolean;
}

export interface VerificationCapaciteResult {
  emplacement: typeof emplacement.$inferSelect;
  capaciteMax: number | null;
  nbPlantsActifs: number;
  quantiteAjout: number;
  disponible: true;
}

export function verifierCapaciteEmplacement(
  dbOrTx: DbOrTx,
  emplacementId: number,
  quantiteAjout = 1,
  options: VerificationCapaciteOptions = {},
): VerificationCapaciteResult {
  if (!Number.isInteger(quantiteAjout) || quantiteAjout < 1) {
    throw new ValidationError(
      "La quantité à ajouter doit être un entier strictement positif.",
    );
  }

  const emp = dbOrTx
    .select()
    .from(emplacement)
    .where(eq(emplacement.id, emplacementId))
    .get();

  if (!emp) {
    throw new NotFoundError(`Emplacement #${emplacementId} introuvable.`);
  }

  const nbPlantsActifs = dbOrTx
    .select({ id: plant.id })
    .from(plant)
    .where(
      and(eq(plant.emplacementId, emplacementId), ne(plant.etat, "arraché")),
    )
    .all().length;

  if (emp.type === "godet") {
    const capaciteMax = STRUCTURE_MYFARM_PASSION.capaciteMaxGodet;
    if (nbPlantsActifs + quantiteAjout > capaciteMax) {
      throw new CapacityError(
        `Capacité dépassée pour le godet #${emplacementId} : capacité maximale = ${capaciteMax}, occupé = ${nbPlantsActifs}, ajout demandé = ${quantiteAjout}.`,
        {
          emplacementId,
          type: emp.type,
          capaciteMax,
          nbPlantsActifs,
          quantiteAjout,
        },
      );
    }
    return {
      emplacement: emp,
      capaciteMax,
      nbPlantsActifs,
      quantiteAjout,
      disponible: true,
    };
  }

  if (emp.type === "alvéole" && options.strictAlveole) {
    const capaciteMax = 1;
    if (nbPlantsActifs + quantiteAjout > capaciteMax) {
      throw new CapacityError(
        `L'alvéole #${emplacementId} est déjà occupée par ${nbPlantsActifs} plant(s) actif(s).`,
        {
          emplacementId,
          type: emp.type,
          capaciteMax,
          nbPlantsActifs,
          quantiteAjout,
        },
      );
    }
    return {
      emplacement: emp,
      capaciteMax,
      nbPlantsActifs,
      quantiteAjout,
      disponible: true,
    };
  }

  // seau, zone de bac, et alvéole (par défaut) : capacité illimitée
  return {
    emplacement: emp,
    capaciteMax: null,
    nbPlantsActifs,
    quantiteAjout,
    disponible: true,
  };
}

// ============================================================================
// F-EM-03 — Placement des plateaux (enregistrement & validation)
// ============================================================================

export function enregistrerPlacementPlateau(
  dbOrTx: DbOrTx,
  input: EnregistrerPlacementPlateauInput,
): PlacementPlateauVue {
  const data = enregistrerPlacementPlateauSchema.parse(input);

  const existingPlateau = dbOrTx
    .select({ id: plateauSemis.id })
    .from(plateauSemis)
    .where(eq(plateauSemis.id, data.plateauId))
    .get();

  if (!existingPlateau) {
    throw new NotFoundError(
      `Plateau de semis #${data.plateauId} introuvable.`,
    );
  }

  return dbOrTx
    .insert(placementPlateau)
    .values({
      plateauId: data.plateauId,
      date: data.date ?? todayIso(),
      lieu: data.lieu,
      exposition: data.exposition,
      statut: data.statut,
      createdAt: new Date().toISOString(),
    })
    .returning()
    .get();
}

export function validerPlacementPlateau(
  dbOrTx: DbOrTx,
  placementId: number,
  overrides?: { lieu?: Lieu; exposition?: Exposition; date?: string },
): PlacementPlateauVue {
  const data = validerPlacementPlateauSchema.parse({
    placementId,
    ...overrides,
  });

  const existing = dbOrTx
    .select()
    .from(placementPlateau)
    .where(eq(placementPlateau.id, data.placementId))
    .get();

  if (!existing) {
    throw new NotFoundError(
      `Placement de plateau #${data.placementId} introuvable.`,
    );
  }

  return dbOrTx
    .update(placementPlateau)
    .set({
      statut: "validé",
      ...(data.lieu !== undefined ? { lieu: data.lieu } : {}),
      ...(data.exposition !== undefined ? { exposition: data.exposition } : {}),
      ...(data.date !== undefined ? { date: data.date } : {}),
    })
    .where(eq(placementPlateau.id, data.placementId))
    .returning()
    .get();
}

// ============================================================================
// Agencement visuel (Plan 2D SVG)
// ============================================================================

export function mettreAJourAgencement(
  dbOrTx: DbOrTx,
  itemsInput: AgencementItemInput[],
): AgencementVisuelVue[] {
  const items = mettreAJourAgencementSchema.parse(itemsInput);

  return dbOrTx.transaction((tx) => {
    for (const item of items) {
      if (item.tourId != null) {
        const tRow = tx
          .select({ id: tour.id })
          .from(tour)
          .where(eq(tour.id, item.tourId))
          .get();
        if (!tRow) {
          throw new NotFoundError(`Tour #${item.tourId} introuvable.`);
        }
      }
      if (item.bacId != null) {
        const bRow = tx
          .select({ id: bac.id })
          .from(bac)
          .where(eq(bac.id, item.bacId))
          .get();
        if (!bRow) {
          throw new NotFoundError(`Bac #${item.bacId} introuvable.`);
        }
      }

      tx.insert(agencementVisuel)
        .values({
          typeElement: item.typeElement,
          codeElement: item.codeElement,
          tourId: item.tourId ?? null,
          bacId: item.bacId ?? null,
          x: item.x,
          y: item.y,
          largeur: item.largeur,
          hauteur: item.hauteur,
          orientation: item.orientation,
          label: item.label ?? null,
        })
        .onConflictDoUpdate({
          target: agencementVisuel.codeElement,
          set: {
            typeElement: item.typeElement,
            tourId: item.tourId ?? null,
            bacId: item.bacId ?? null,
            x: item.x,
            y: item.y,
            largeur: item.largeur,
            hauteur: item.hauteur,
            orientation: item.orientation,
            label: item.label ?? null,
          },
        })
        .run();
    }

    return listerAgencement(tx);
  });
}
