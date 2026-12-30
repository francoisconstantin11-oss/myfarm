import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { createTestDb } from "@/db";
import {
  affectationOccupation,
  apportSelsMineraux,
  culture,
  distributionAlimentation,
  emplacement,
  groupePlants,
  lotGraines,
  planOccupation,
  plant,
  reglageDistributeur,
  variete,
} from "@/db/schema";
import { seedDatabase } from "@/db/seed";
import {
  calculerStatutPlateau,
  calculerSuggestionPlacementPlateau,
  consulterOccupationSerre,
  creerBac,
  creerPlateau,
  creerTour,
  creerZoneBac,
  enregistrerPlacementPlateau,
  listerAgencement,
  listerEmplacements,
  listerStructure,
  mettreAJourAgencement,
  modifierBac,
  modifierTour,
  modifierZoneBac,
  obtenirPlacementPlateau,
  remplacerPlateau,
  reordonnerZonesBac,
  suggererPlacementPlateau,
  supprimerBac,
  supprimerZoneBac,
  validerPlacementPlateau,
  verifierCapaciteEmplacement,
} from "@/modules/emplacements";
import { CapacityError, ConflictError, ValidationError } from "@/shared/errors";

function creerVarieteEtLot(
  db: ReturnType<typeof createTestDb>["db"],
  opts: {
    nomVariete: string;
    eclairageGermination: boolean | null;
    temperatureGerminationMin: number | null;
  },
) {
  let cult = db
    .select()
    .from(culture)
    .where(eq(culture.nom, "TestCulture"))
    .get();
  if (!cult) {
    cult = db
      .insert(culture)
      .values({ nom: "TestCulture", uniteRecolte: "pièce" })
      .returning()
      .get();
  }

  const varRow = db
    .insert(variete)
    .values({
      nom: opts.nomVariete,
      cultureId: cult.id,
      eclairageGermination: opts.eclairageGermination,
      temperatureGerminationMin: opts.temperatureGerminationMin,
    })
    .returning()
    .get();

  const lotRow = db
    .insert(lotGraines)
    .values({
      varieteId: varRow.id,
      typeSemence: "fertile",
      origine: "achat",
      quantiteInitiale: 100,
      unite: "graines",
    })
    .returning()
    .get();

  return { culture: cult, variete: varRow, lot: lotRow };
}

describe("Domaine 2 — Emplacements & Agencement (F-EM-01..04)", () => {
  describe("F-EM-01 — Structure physique (Bacs, Tours, Plateaux)", () => {
    it("crée une tour avec ses 9 godets (positions 1..9) et 1 seau dans la même transaction", () => {
      const { db, close } = createTestDb();
      try {
        const res = creerTour(db, { numero: "T13" });

        expect(res.tour.numero).toBe("T13");
        expect(res.godets).toHaveLength(9);
        expect(res.godets.map((g) => g.position)).toEqual([
          1, 2, 3, 4, 5, 6, 7, 8, 9,
        ]);
        expect(res.godets.every((g) => g.type === "godet")).toBe(true);
        expect(res.seau.type).toBe("seau");
        expect(res.seau.nom).toBe("S13");
        expect(res.seau.tourId).toBe(res.tour.id);

        // Doublon refusé
        expect(() => creerTour(db, { numero: "T13" })).toThrow(ConflictError);

        // Modification du numéro
        const updated = modifierTour(db, res.tour.id, { numero: "T14" });
        expect(updated.numero).toBe("T14");
      } finally {
        close();
      }
    });

    it("crée un plateau de semis avec ses 24 alvéoles (1..24) et calcule son statut dérivé", () => {
      const { db, close } = createTestDb();
      try {
        const res = creerPlateau(db, { numero: "P9" });
        expect(res.plateau.numero).toBe("P9");
        expect(res.statut).toBe("disponible");
        expect(res.alveoles).toHaveLength(24);
        expect(res.alveoles[0]?.position).toBe(1);
        expect(res.alveoles[23]?.position).toBe(24);

        expect(calculerStatutPlateau(db, res.plateau.id)).toBe("disponible");

        // Ajout d'un plant actif sur l'alvéole 1 -> plateau occupé
        const { variete: v, lot } = creerVarieteEtLot(db, {
          nomVariete: "Basilic Test",
          eclairageGermination: true,
          temperatureGerminationMin: 18,
        });
        const p = db
          .insert(plant)
          .values({
            varieteId: v.id,
            origine: "semis",
            lotGrainesId: lot.id,
            dateSemis: "2026-04-10",
            nombreGraines: 2,
            emplacementId: res.alveoles[0]!.id,
            etat: "semé",
            productionGraines: false,
          })
          .returning()
          .get();

        expect(calculerStatutPlateau(db, res.plateau.id)).toBe("occupé");

        // Remplacement refusé tant que le plateau est occupé
        expect(() => remplacerPlateau(db, res.plateau.id)).toThrow(
          ConflictError,
        );

        // Passage du plant à arraché -> plateau redevient disponible
        db.update(plant)
          .set({ etat: "arraché", dateArrachage: "2026-04-20" })
          .where(eq(plant.id, p.id))
          .run();

        expect(calculerStatutPlateau(db, res.plateau.id)).toBe("disponible");

        // Remplacement sur plateau avec historique : conserve le numéro persistant et les 24 alvéoles
        const rempHist = remplacerPlateau(db, res.plateau.id);
        expect(rempHist.plateau.numero).toBe("P9");
        expect(rempHist.numeroConserve).toBe(true);
        expect(rempHist.alveoles).toHaveLength(24);

        // Remplacement sur plateau neuf sans historique : recrée un nouveau plateau en gardant le même numéro
        const p10 = creerPlateau(db, { numero: "P10" });
        const rempNeuf = remplacerPlateau(db, p10.plateau.id);
        expect(rempNeuf.plateau.numero).toBe("P10");
        expect(rempNeuf.plateau.id).not.toBe(p10.plateau.id);
        expect(rempNeuf.ancienPlateauId).toBe(p10.plateau.id);
        expect(rempNeuf.alveoles).toHaveLength(24);
      } finally {
        close();
      }
    });

    it("gère le CRUD Bac et listerStructure", () => {
      const { db, close } = createTestDb();
      try {
        const b1 = creerBac(db, { numero: "B1" });
        const b2 = creerBac(db, { numero: "B2" });
        expect(modifierBac(db, b2.id, { numero: "B2-bis" }).numero).toBe(
          "B2-bis",
        );

        creerTour(db, { numero: "T1" });
        creerPlateau(db, { numero: "P1" });

        const struct = listerStructure(db);
        expect(struct.bacs).toHaveLength(2);
        expect(struct.tours[0]).toMatchObject({
          numero: "T1",
          nbGodets: 9,
          hasSeau: true,
        });
        expect(struct.plateaux[0]).toMatchObject({
          numero: "P1",
          statut: "disponible",
          nbAlveoles: 24,
        });

        supprimerBac(db, b1.id);
        expect(listerStructure(db).bacs).toHaveLength(1);
      } finally {
        close();
      }
    });
  });

  describe("F-EM-02 — Zones dynamiques de bac & Capacité d'emplacement", () => {
    it("crée, modifie, réordonne et supprime des zones de bac en refusant la suppression si occupée", () => {
      const { db, close } = createTestDb();
      try {
        const b1 = creerBac(db, { numero: "B1" });
        const z1 = creerZoneBac(db, { bacId: b1.id, nom: "Zone Nord" });
        const z2 = creerZoneBac(db, { bacId: b1.id, nom: "Zone Centre" });
        const z3 = creerZoneBac(db, { bacId: b1.id, nom: "Zone Sud" });

        expect(z1.ordre).toBe(1);
        expect(z2.ordre).toBe(2);
        expect(z3.ordre).toBe(3);

        // Renommage
        const z2Mod = modifierZoneBac(db, z2.id, { nom: "Zone Milieu" });
        expect(z2Mod.nom).toBe("Zone Milieu");

        // Réordonnancement : z3 -> 1, z1 -> 2, z2 -> 3
        const reordered = reordonnerZonesBac(db, {
          bacId: b1.id,
          zoneIds: [z3.id, z1.id, z2.id],
        });
        expect(reordered.map((z) => ({ id: z.id, ordre: z.ordre }))).toEqual([
          { id: z3.id, ordre: 1 },
          { id: z1.id, ordre: 2 },
          { id: z2.id, ordre: 3 },
        ]);

        // Réordonnancement partiel refusé
        expect(() =>
          reordonnerZonesBac(db, { bacId: b1.id, zoneIds: [z3.id, z1.id] }),
        ).toThrow(ValidationError);

        // Placement d'un groupe actif dans z1 -> suppression refusée
        const { variete: v, lot } = creerVarieteEtLot(db, {
          nomVariete: "Radis 18j",
          eclairageGermination: false,
          temperatureGerminationMin: 10,
        });
        db.insert(groupePlants)
          .values({
            varieteId: v.id,
            emplacementId: z1.id,
            lotGrainesId: lot.id,
            nombreGraines: 30,
            dateSemis: "2026-04-05",
            etat: "en croissance",
          })
          .run();

        expect(() => supprimerZoneBac(db, z1.id)).toThrow(ConflictError);

        // Zone vide supprimable
        const deleted = supprimerZoneBac(db, z3.id);
        expect(deleted.id).toBe(z3.id);

        const remaining = listerEmplacements(db, {
          type: "zone de bac",
          bacId: b1.id,
        });
        expect(remaining).toHaveLength(2);
      } finally {
        close();
      }
    });

    it("applique strictement verifierCapaciteEmplacement (godet = 1, autres illimités)", () => {
      const { db, close } = createTestDb();
      try {
        const { godets, seau } = creerTour(db, { numero: "T1" });
        const b1 = creerBac(db, { numero: "B1" });
        const zone = creerZoneBac(db, { bacId: b1.id, nom: "Zone A" });
        const { alveoles } = creerPlateau(db, { numero: "P1" });

        const godet1 = godets[0]!;
        const alveole1 = alveoles[0]!;

        // Godet vide : ok pour 1, refusé pour 2
        const checkVide = verifierCapaciteEmplacement(db, godet1.id, 1);
        expect(checkVide.capaciteMax).toBe(1);
        expect(checkVide.nbPlantsActifs).toBe(0);
        expect(() => verifierCapaciteEmplacement(db, godet1.id, 2)).toThrow(
          CapacityError,
        );

        // Ajout d'un plant actif dans godet1 -> capacité pleine
        const { variete: v, lot } = creerVarieteEtLot(db, {
          nomVariete: "Laitue Batavia",
          eclairageGermination: true,
          temperatureGerminationMin: 12,
        });
        const pGodet = db
          .insert(plant)
          .values({
            varieteId: v.id,
            origine: "achat",
            dateAchat: "2026-04-01",
            emplacementId: godet1.id,
            etat: "en croissance",
            productionGraines: false,
          })
          .returning()
          .get();

        expect(() => verifierCapaciteEmplacement(db, godet1.id, 1)).toThrow(
          CapacityError,
        );

        // Une fois le plant arraché, le godet redevient disponible
        db.update(plant)
          .set({ etat: "arraché", dateArrachage: "2026-05-01" })
          .where(eq(plant.id, pGodet.id))
          .run();
        expect(verifierCapaciteEmplacement(db, godet1.id, 1).disponible).toBe(
          true,
        );

        // Seau et zone de bac : capacité illimitée même déjà occupés
        db.insert(plant)
          .values([
            {
              varieteId: v.id,
              origine: "achat",
              emplacementId: seau.id,
              etat: "en croissance",
              productionGraines: false,
            },
            {
              varieteId: v.id,
              origine: "achat",
              emplacementId: zone.id,
              etat: "en croissance",
              productionGraines: false,
            },
            {
              varieteId: v.id,
              origine: "semis",
              lotGrainesId: lot.id,
              emplacementId: alveole1.id,
              etat: "semé",
              productionGraines: false,
            },
          ])
          .run();

        expect(verifierCapaciteEmplacement(db, seau.id, 5).capaciteMax).toBeNull();
        expect(verifierCapaciteEmplacement(db, zone.id, 10).capaciteMax).toBeNull();
        expect(
          verifierCapaciteEmplacement(db, alveole1.id, 2).capaciteMax,
        ).toBeNull();

        // Mode strictAlveole utilisé par semis/scission
        expect(() =>
          verifierCapaciteEmplacement(db, alveole1.id, 1, {
            strictAlveole: true,
          }),
        ).toThrow(CapacityError);
      } finally {
        close();
      }
    });
  });

  describe("F-EM-03 — Suggestion, enregistrement et validation du placement de plateau", () => {
    it("calcule correctement les suggestions pures (semé noir vs lumière, germé -> lumière, température & saison)", () => {
      // Semé sans éclairage, temp <= 18, printemps -> noir + serre
      const s1 = calculerSuggestionPlacementPlateau(
        [
          {
            etat: "semé",
            eclairageGermination: false,
            temperatureGerminationMin: 15,
          },
        ],
        { dateReference: "2026-04-15" },
      );
      expect(s1.exposition).toBe("noir");
      expect(s1.lieu).toBe("serre");

      // Semé avec éclairage requis -> lumière + serre
      const s2 = calculerSuggestionPlacementPlateau(
        [
          {
            etat: "semé",
            eclairageGermination: true,
            temperatureGerminationMin: 14,
          },
        ],
        { dateReference: "2026-05-01" },
      );
      expect(s2.exposition).toBe("lumière");
      expect(s2.lieu).toBe("serre");

      // Semé temp min > 18 °C (tomate 20 °C) sans éclairage -> noir + maison
      const s3 = calculerSuggestionPlacementPlateau(
        [
          {
            etat: "semé",
            eclairageGermination: false,
            temperatureGerminationMin: 20,
          },
        ],
        { dateReference: "2026-05-01" },
      );
      expect(s3.exposition).toBe("noir");
      expect(s3.lieu).toBe("maison");

      // Saison froide (janvier) même à temp min 12 °C -> maison
      const s4 = calculerSuggestionPlacementPlateau(
        [
          {
            etat: "semé",
            eclairageGermination: false,
            temperatureGerminationMin: 12,
          },
        ],
        { dateReference: "2026-01-20" },
      );
      expect(s4.lieu).toBe("maison");
      expect(s4.saisonFroide).toBe(true);

      // Au moins un plant germé (même variété noir) -> lumière
      const s5 = calculerSuggestionPlacementPlateau(
        [
          {
            etat: "semé",
            eclairageGermination: false,
            temperatureGerminationMin: 15,
          },
          {
            etat: "germé",
            eclairageGermination: false,
            temperatureGerminationMin: 15,
          },
        ],
        { dateReference: "2026-04-15" },
      );
      expect(s5.exposition).toBe("lumière");
      expect(s5.nbPlantsGermes).toBe(1);
    });

    it("suggère depuis la base, enregistre un historique et valide le placement courant", () => {
      const { db, close } = createTestDb();
      try {
        const { plateau, alveoles } = creerPlateau(db, { numero: "P1" });
        const { variete: varNoir, lot } = creerVarieteEtLot(db, {
          nomVariete: "Tomate Noir",
          eclairageGermination: false,
          temperatureGerminationMin: 20,
        });

        const p1 = db
          .insert(plant)
          .values({
            varieteId: varNoir.id,
            origine: "semis",
            lotGrainesId: lot.id,
            dateSemis: "2026-04-01",
            nombreGraines: 2,
            emplacementId: alveoles[0]!.id,
            etat: "semé",
            productionGraines: false,
          })
          .returning()
          .get();

        // Suggestion initiale : noir + maison (20 > 18)
        const sugg1 = suggererPlacementPlateau(db, plateau.id, {
          dateReference: "2026-04-01",
        });
        expect(sugg1).toMatchObject({ lieu: "maison", exposition: "noir" });

        const pl1 = enregistrerPlacementPlateau(db, {
          plateauId: plateau.id,
          date: "2026-04-01",
          lieu: sugg1.lieu,
          exposition: sugg1.exposition,
          statut: "suggéré",
        });
        expect(pl1.statut).toBe("suggéré");

        // Validation par l'utilisateur
        const pl1Valide = validerPlacementPlateau(db, pl1.id);
        expect(pl1Valide.statut).toBe("validé");

        // Germination du plant -> la suggestion bascule sur "lumière"
        db.update(plant)
          .set({ etat: "germé" })
          .where(eq(plant.id, p1.id))
          .run();

        const sugg2 = suggererPlacementPlateau(db, plateau.id, {
          dateReference: "2026-04-08",
        });
        expect(sugg2).toMatchObject({ lieu: "maison", exposition: "lumière" });

        const pl2 = enregistrerPlacementPlateau(db, {
          plateauId: plateau.id,
          date: "2026-04-08",
          lieu: sugg2.lieu,
          exposition: sugg2.exposition,
          statut: "suggéré",
        });

        const vue = obtenirPlacementPlateau(db, plateau.id, {
          dateReference: "2026-04-08",
        });
        expect(vue.placementCourant?.id).toBe(pl2.id);
        expect(vue.placementCourant?.exposition).toBe("lumière");
        expect(vue.historique).toHaveLength(2);
      } finally {
        close();
      }
    });
  });

  describe("F-EM-04 — Consultation occupation consolidée & Agencement visuel", () => {
    it("retourne l'occupation complète de la serre seedée (tours 9->1, bacs, plateaux, bassin, plan validé, stats)", () => {
      const { db, close } = createTestDb();
      try {
        seedDatabase(db, { demo: true, anneeCampagne: 2026 });

        // Ajouter un plan d'occupation validé sur T1 godet 3
        const t1Godet3 = db
          .select()
          .from(emplacement)
          .where(eq(emplacement.type, "godet"))
          .all()
          .find((e) => e.position === 3)!;
        const varBasilic = db
          .select()
          .from(variete)
          .where(eq(variete.nom, "Basilic Grand Vert"))
          .get()!;

        const plan = db
          .insert(planOccupation)
          .values({
            dateCreation: "2026-03-01",
            statutValidation: "validé",
            dateValidation: "2026-03-02",
          })
          .returning()
          .get();

        db.insert(affectationOccupation)
          .values({
            planOccupationId: plan.id,
            varieteId: varBasilic.id,
            emplacementId: t1Godet3.id,
            dateDebut: "2026-04-01",
            dateFin: "2026-07-01",
            justification: "Symbiose avec tomate en seau",
          })
          .run();

        // Ajouter données bassin (sels, réglage, distribution)
        db.insert(apportSelsMineraux)
          .values({
            date: "2026-04-09",
            quantiteK: 50,
            quantiteMg: 50,
            quantiteFe: 2,
          })
          .run();
        const reglage = db
          .insert(reglageDistributeur)
          .values({ date: "2026-04-01", valeur: 2.5 })
          .returning()
          .get();
        db.insert(distributionAlimentation)
          .values({
            date: "2026-04-10",
            quantiteChargee: 500,
            quantiteDistribuee: 45,
            reglageId: reglage.id,
          })
          .run();

        const occ = consulterOccupationSerre(db, {
          dateReference: "2026-04-10",
        });

        // 12 tours ordonnées T1..T12 avec godets 9..1 + seau
        expect(occ.tours).toHaveLength(12);
        expect(occ.tours.map((t) => t.numero)).toEqual([
          "T1",
          "T2",
          "T3",
          "T4",
          "T5",
          "T6",
          "T7",
          "T8",
          "T9",
          "T10",
          "T11",
          "T12",
        ]);
        const t1 = occ.tours[0]!;
        expect(t1.godets.map((g) => g.position)).toEqual([
          9, 8, 7, 6, 5, 4, 3, 2, 1,
        ]);
        expect(t1.nbGodetsOccupes).toBe(2);
        expect(t1.godets[8]?.plantActif?.varieteNom).toBe("Laitue Batavia");
        expect(t1.godets[8]?.plantActif?.etat).toBe("récoltable");
        expect(t1.godets[6]?.affectationPlanValide?.varieteNom).toBe(
          "Basilic Grand Vert",
        );
        expect(t1.seau?.plantsActifs[0]?.varieteNom).toBe(
          "Tomate Cerise Sweet 100",
        );

        // 3 bacs ordonnés B1..B3 et zones de B1 ordonnées par ordre
        expect(occ.bacs.map((b) => b.numero)).toEqual(["B1", "B2", "B3"]);
        expect(occ.bacs[0]?.zones.map((z) => z.nom)).toEqual([
          "Zone Ouest",
          "Zone Est",
        ]);

        // 8 plateaux : P1 occupé avec placement courant, P2..P8 disponibles
        expect(occ.plateaux).toHaveLength(8);
        expect(occ.plateaux[0]?.numero).toBe("P1");
        expect(occ.plateaux[0]?.statut).toBe("occupé");
        expect(occ.plateaux[0]?.alveoles).toHaveLength(24);
        expect(occ.plateaux[0]?.placementCourant).toMatchObject({
          lieu: "maison",
          exposition: "lumière",
          statut: "suggéré",
        });

        // Bassin : 5 paramètres conformes + sels + distributeur
        expect(occ.bassin.mesures).toHaveLength(5);
        expect(occ.bassin.conformeGlobal).toBe(true);
        expect(occ.bassin.dernierApportSels?.quantiteK).toBe(50);
        expect(occ.bassin.dernierReglageDistributeur?.valeur).toBe(2.5);
        expect(occ.bassin.derniereDistribution?.quantiteChargee).toBe(500);

        // Agencement visuel : 16 éléments
        expect(occ.agencement).toHaveLength(16);

        // Stats
        expect(occ.stats).toMatchObject({
          totalGodets: 108,
          godetsOccupes: 2,
          plantsRecoltables: 1,
          plateauxDisponibles: 7,
          totalPlateaux: 8,
        });
      } finally {
        close();
      }
    });

    it("met à jour agencement_visuel en transaction et persiste les nouvelles coordonnées", () => {
      const { db, close } = createTestDb();
      try {
        seedDatabase(db, { anneeCampagne: 2026 });
        const initial = listerAgencement(db);
        const t1Item = initial.find((i) => i.codeElement === "T1")!;

        const updated = mettreAJourAgencement(db, [
          {
            typeElement: "tour",
            codeElement: "T1",
            tourId: t1Item.tourId,
            bacId: null,
            x: 222,
            y: 333,
            largeur: t1Item.largeur,
            hauteur: t1Item.hauteur,
            orientation: 90,
            label: "Tour 1 Déplacée",
          },
        ]);

        const t1After = updated.find((i) => i.codeElement === "T1")!;
        expect(t1After).toMatchObject({
          x: 222,
          y: 333,
          orientation: 90,
          label: "Tour 1 Déplacée",
        });
        expect(listerAgencement(db)).toHaveLength(16);
      } finally {
        close();
      }
    });
  });
});
