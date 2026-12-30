import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { createTestDb } from "@/db";
import {
  affectationOccupation,
  consommableSemis,
  culture,
  fournisseur,
  lotGraines,
  planOccupation,
  variete,
} from "@/db/schema";
import { obtenirLotGraines } from "@/modules/cultures-semences";
import {
  calculerStatutPlateau,
  creerBac,
  creerPlateau,
  creerTour,
  creerZoneBac,
  verifierCapaciteEmplacement,
} from "@/modules/emplacements";
import {
  changerEtatGroupe,
  changerEtatPlant,
  enregistrerAchatPlants,
  enregistrerArrachageGroupe,
  enregistrerArrachagePlant,
  enregistrerGerminationGroupe,
  enregistrerGerminationPlant,
  enregistrerRepiquage,
  enregistrerSemisDirect,
  enregistrerSemisPlateau,
  listerGroupes,
  listerPlants,
  obtenirGroupe,
  obtenirPlant,
  scinderPlant,
  selectionnerProductionGraines,
  suggererEmplacementRepiquage,
  verifierTransitionGroupe,
  verifierTransitionPlant,
} from "@/modules/plants";
import { listerJournal } from "@/modules/tracabilite";
import {
  CapacityError,
  InvalidTransitionError,
  ValidationError,
} from "@/shared/errors";

function creerContexteBase(db: ReturnType<typeof createTestDb>["db"]) {
  const cult = db
    .insert(culture)
    .values({ nom: "Tomate cerise", uniteRecolte: "g" })
    .returning()
    .get();

  const varTomate = db
    .insert(variete)
    .values({
      nom: "Sweet 100",
      cultureId: cult.id,
      eclairageGermination: false,
      temperatureGerminationMin: 20,
      dureeGerminationMin: 6,
      dureeGerminationMax: 10,
    })
    .returning()
    .get();

  const varLaitue = db
    .insert(variete)
    .values({
      nom: "Batavia",
      cultureId: cult.id,
      eclairageGermination: true,
      temperatureGerminationMin: 14,
      dureeGerminationMin: 5,
      dureeGerminationMax: 8,
    })
    .returning()
    .get();

  const fourn = db
    .insert(fournisseur)
    .values({ nom: "Ferme Sainte Marthe" })
    .returning()
    .get();

  const lotTomate = db
    .insert(lotGraines)
    .values({
      varieteId: varTomate.id,
      typeSemence: "fertile",
      origine: "achat",
      fournisseurId: fourn.id,
      dateAchat: "2026-02-01",
      quantiteInitiale: 100,
      unite: "graines",
    })
    .returning()
    .get();

  const lotLaitue = db
    .insert(lotGraines)
    .values({
      varieteId: varLaitue.id,
      typeSemence: "fertile",
      origine: "achat",
      fournisseurId: fourn.id,
      dateAchat: "2026-02-01",
      quantiteInitiale: 200,
      unite: "graines",
    })
    .returning()
    .get();

  db.insert(consommableSemis)
    .values({ type: "easyplug", stock: 50, seuilAlerte: 10 })
    .run();

  const { plateau, alveoles } = creerPlateau(db, { numero: "P1" });
  const { tour, godets, seau } = creerTour(db, { numero: "T1" });
  const bac = creerBac(db, { numero: "B1" });
  const zone = creerZoneBac(db, { bacId: bac.id, nom: "Zone Nord" });

  return {
    cult,
    varTomate,
    varLaitue,
    fourn,
    lotTomate,
    lotLaitue,
    plateau,
    alveoles,
    tour,
    godets,
    seau,
    bac,
    zone,
  };
}

describe("Domaine 3 — Plants (F-PL-01..10)", () => {
  describe("Machine à états (transitions.ts)", () => {
    it("autorise uniquement les transitions valides pour un Plant", () => {
      expect(() => verifierTransitionPlant("semé", "germé")).not.toThrow();
      expect(() => verifierTransitionPlant("semé", "arraché")).not.toThrow();
      expect(() =>
        verifierTransitionPlant("germé", "en croissance"),
      ).not.toThrow();
      expect(() =>
        verifierTransitionPlant("en croissance", "récoltable"),
      ).not.toThrow();
      expect(() =>
        verifierTransitionPlant("en croissance", "en production de graines"),
      ).not.toThrow();
      expect(() =>
        verifierTransitionPlant("récoltable", "en production de graines"),
      ).not.toThrow();
      expect(() =>
        verifierTransitionPlant("en production de graines", "arraché"),
      ).not.toThrow();

      // Transitions illégales
      expect(() => verifierTransitionPlant("semé", "récoltable")).toThrow(
        InvalidTransitionError,
      );
      expect(() => verifierTransitionPlant("semé", "en croissance")).toThrow(
        InvalidTransitionError,
      );
      expect(() => verifierTransitionPlant("germé", "récoltable")).toThrow(
        InvalidTransitionError,
      );
      expect(() => verifierTransitionPlant("récoltable", "semé")).toThrow(
        InvalidTransitionError,
      );
      expect(() => verifierTransitionPlant("arraché", "semé")).toThrow(
        InvalidTransitionError,
      );
      expect(() => verifierTransitionPlant("arraché", "arraché")).toThrow(
        InvalidTransitionError,
      );
    });

    it("autorise uniquement les transitions valides pour un Groupe de plants", () => {
      expect(() => verifierTransitionGroupe("semé", "germé")).not.toThrow();
      expect(() =>
        verifierTransitionGroupe("semé", "en croissance"),
      ).not.toThrow();
      expect(() =>
        verifierTransitionGroupe("germé", "en croissance"),
      ).not.toThrow();
      expect(() =>
        verifierTransitionGroupe("en croissance", "récoltable"),
      ).not.toThrow();
      expect(() =>
        verifierTransitionGroupe("récoltable", "arraché"),
      ).not.toThrow();

      // Pas de production de graines sur un groupe, pas de sortie d'arraché
      expect(() =>
        verifierTransitionGroupe("en croissance", "en production de graines"),
      ).toThrow(InvalidTransitionError);
      expect(() =>
        verifierTransitionGroupe("récoltable", "en production de graines"),
      ).toThrow(InvalidTransitionError);
      expect(() =>
        verifierTransitionGroupe("arraché", "en croissance"),
      ).toThrow(InvalidTransitionError);
    });
  });

  describe("F-PL-01 — Semis en plateau", () => {
    it("crée 1 plant par alvéole, décrémente easyplug, crée placement initial suggéré et journalise", () => {
      const { db, close } = createTestDb();
      try {
        const ctx = creerContexteBase(db);

        const res = enregistrerSemisPlateau(db, {
          varieteId: ctx.varTomate.id,
          lotGrainesId: ctx.lotTomate.id,
          alveoleIds: [ctx.alveoles[0]!.id, ctx.alveoles[1]!.id],
          nombreGrainesParPlug: 2,
          dateSemis: "2026-04-01",
        });

        expect(res.plants).toHaveLength(2);
        expect(res.plants[0]?.etat).toBe("semé");
        expect(res.plants[0]?.origine).toBe("semis");
        // durée max germination = 10j -> 2026-04-11
        expect(res.plants[0]?.dateCibleGermination).toBe("2026-04-11");

        // Décrémentation easyplug (50 - 2 = 48)
        expect(res.consommableEasyplug?.stock).toBe(48);

        // Placement plateau initial suggéré : tomate noir + maison (temp min 20 > 18)
        expect(res.placements).toHaveLength(1);
        expect(res.placements[0]).toMatchObject({
          plateauId: ctx.plateau.id,
          lieu: "maison",
          exposition: "noir",
          statut: "suggéré",
        });

        // Statut plateau dérivé = occupé
        expect(calculerStatutPlateau(db, ctx.plateau.id)).toBe("occupé");

        // Stock restant du lot = 100 - 4 = 96
        const lotStock = obtenirLotGraines(db, ctx.lotTomate.id);
        expect(lotStock.stockRestant).toBe(96);

        // Journalisation automatique
        const journal = listerJournal(db, { typeOperation: "semis" });
        expect(journal.total).toBe(1);
        expect(journal.items[0]?.id).toBe(res.journalEntry.id);

        // Refus si alvéole déjà occupée (strictAlveole: true)
        expect(() =>
          enregistrerSemisPlateau(db, {
            varieteId: ctx.varTomate.id,
            lotGrainesId: ctx.lotTomate.id,
            alveoleIds: [ctx.alveoles[0]!.id],
            nombreGrainesParPlug: 1,
            dateSemis: "2026-04-02",
          }),
        ).toThrow(CapacityError);

        // Refus si emplacement n'est pas une alvéole
        expect(() =>
          enregistrerSemisPlateau(db, {
            varieteId: ctx.varTomate.id,
            lotGrainesId: ctx.lotTomate.id,
            alveoleIds: [ctx.godets[0]!.id],
            nombreGrainesParPlug: 1,
          }),
        ).toThrow(ValidationError);

        // Placement validé directement si demandé
        const resValide = enregistrerSemisPlateau(db, {
          varieteId: ctx.varLaitue.id,
          lotGrainesId: ctx.lotLaitue.id,
          alveoleIds: [ctx.alveoles[2]!.id],
          nombreGrainesParPlug: 1,
          dateSemis: "2026-04-02",
          placementValide: true,
        });
        expect(resValide.placements[0]?.statut).toBe("validé");
      } finally {
        close();
      }
    });
  });

  describe("F-PL-02 & F-PL-03 — Semis direct & Germination", () => {
    it("crée un groupe en zone de bac ou seau, puis passe semé → germé → en croissance immédiatement", () => {
      const { db, close } = createTestDb();
      try {
        const ctx = creerContexteBase(db);

        // Refus sur godet
        expect(() =>
          enregistrerSemisDirect(db, {
            varieteId: ctx.varLaitue.id,
            lotGrainesId: ctx.lotLaitue.id,
            emplacementId: ctx.godets[0]!.id,
            nombreGraines: 30,
          }),
        ).toThrow(ValidationError);

        const semis = enregistrerSemisDirect(db, {
          varieteId: ctx.varLaitue.id,
          lotGrainesId: ctx.lotLaitue.id,
          emplacementId: ctx.zone.id,
          nombreGraines: 30,
          dateSemis: "2026-04-01",
        });

        expect(semis.groupe.etat).toBe("semé");

        const germ = enregistrerGerminationGroupe(db, semis.groupe.id, {
          date: "2026-04-07",
        });
        expect(germ.groupe.etat).toBe("en croissance");
        expect(germ.historiqueEntries.map((h) => h.etat)).toEqual([
          "germé",
          "en croissance",
        ]);

        const detail = obtenirGroupe(db, semis.groupe.id);
        expect(detail.historique.map((h) => h.etat)).toEqual([
          "semé",
          "germé",
          "en croissance",
        ]);

        // Journal contient semis + germination
        expect(listerJournal(db, { typeOperation: "semis" }).total).toBe(1);
        expect(listerJournal(db, { typeOperation: "germination" }).total).toBe(
          1,
        );
      } finally {
        close();
      }
    });

    it("fait germer un plant en plateau et suggère le passage du plateau à la lumière", () => {
      const { db, close } = createTestDb();
      try {
        const ctx = creerContexteBase(db);

        const semis = enregistrerSemisPlateau(db, {
          varieteId: ctx.varTomate.id,
          lotGrainesId: ctx.lotTomate.id,
          alveoleIds: [ctx.alveoles[0]!.id],
          nombreGrainesParPlug: 2,
          dateSemis: "2026-04-01",
        });
        expect(semis.placements[0]?.exposition).toBe("noir");

        const germ = enregistrerGerminationPlant(db, semis.plants[0]!.id, {
          date: "2026-04-08",
        });
        expect(germ.plant.etat).toBe("germé");
        expect(germ.suggestionPlacement?.exposition).toBe("lumière");
        expect(germ.placementCree).toMatchObject({
          plateauId: ctx.plateau.id,
          exposition: "lumière",
          statut: "suggéré",
        });

        // Seconde germination sur plant déjà germé -> erreur transition
        expect(() =>
          enregistrerGerminationPlant(db, semis.plants[0]!.id, {
            date: "2026-04-09",
          }),
        ).toThrow(InvalidTransitionError);
      } finally {
        close();
      }
    });
  });

  describe("F-PL-04 — Scission en germination multiple", () => {
    it("scinde un plant en N nouveaux plants dans des alvéoles libres, sans double compter les graines", () => {
      const { db, close } = createTestDb();
      try {
        const ctx = creerContexteBase(db);

        const semis = enregistrerSemisPlateau(db, {
          varieteId: ctx.varTomate.id,
          lotGrainesId: ctx.lotTomate.id,
          alveoleIds: [ctx.alveoles[0]!.id],
          nombreGrainesParPlug: 3,
          dateSemis: "2026-04-01",
        });
        const plantSource = semis.plants[0]!;
        enregistrerGerminationPlant(db, plantSource.id, { date: "2026-04-08" });

        // Stock easyplug = 50 - 1 = 49 ; stock lot = 100 - 3 = 97
        const scission = scinderPlant(db, plantSource.id, {
          alveoleDestinationIds: [ctx.alveoles[1]!.id, ctx.alveoles[2]!.id],
          date: "2026-04-09",
        });

        expect(scission.plantsCrees).toHaveLength(2);
        expect(scission.consommableEasyplug?.stock).toBe(47);

        for (const pCree of scission.plantsCrees) {
          expect(pCree.varieteId).toBe(ctx.varTomate.id);
          expect(pCree.lotGrainesId).toBe(ctx.lotTomate.id);
          expect(pCree.etat).toBe("germé");
          expect(pCree.dateSemis).toBe("2026-04-01");
          const detail = obtenirPlant(db, pCree.id);
          expect(detail.historique.map((h) => h.etat)).toEqual([
            "semé",
            "germé",
          ]);
        }

        // Le stock restant du lot n'a PAS été décompté deux fois (toujours 97)
        const lotStock = obtenirLotGraines(db, ctx.lotTomate.id);
        expect(lotStock.stockRestant).toBe(97);
        // 3 plants germés sur 3 graines semées -> taux = 100 %
        expect(lotStock.tauxGermination).toBe(100);

        // Refus de scinder vers une alvéole occupée
        expect(() =>
          scinderPlant(db, plantSource.id, {
            alveoleDestinationIds: [ctx.alveoles[1]!.id],
            date: "2026-04-09",
          }),
        ).toThrow(CapacityError);
      } finally {
        close();
      }
    });
  });

  describe("F-PL-05 — Repiquage, capacité godet=1, libération auto plateau & suggestion plan", () => {
    it("repique avec création de mouvement, applique godet=1 et libère le plateau quand la dernière alvéole est vidée", () => {
      const { db, close } = createTestDb();
      try {
        const ctx = creerContexteBase(db);

        const semis = enregistrerSemisPlateau(db, {
          varieteId: ctx.varTomate.id,
          lotGrainesId: ctx.lotTomate.id,
          alveoleIds: [ctx.alveoles[0]!.id, ctx.alveoles[1]!.id],
          nombreGrainesParPlug: 1,
          dateSemis: "2026-04-01",
        });

        const [p1, p2] = semis.plants;

        // Impossible de repiquer un plant encore "semé"
        expect(() =>
          enregistrerRepiquage(db, p1!.id, {
            emplacementDestinationId: ctx.godets[0]!.id,
            date: "2026-04-15",
          }),
        ).toThrow(InvalidTransitionError);

        enregistrerGerminationPlant(db, p1!.id, { date: "2026-04-08" });
        enregistrerGerminationPlant(db, p2!.id, { date: "2026-04-08" });

        // Repiquage p1 -> godet 1 : plateau encore occupé par p2
        const rep1 = enregistrerRepiquage(db, p1!.id, {
          emplacementDestinationId: ctx.godets[0]!.id,
          date: "2026-04-20",
        });
        expect(rep1.plant.etat).toBe("en croissance");
        expect(rep1.plant.emplacementId).toBe(ctx.godets[0]!.id);
        expect(rep1.mouvement).toMatchObject({
          plantId: p1!.id,
          emplacementOrigineId: ctx.alveoles[0]!.id,
          emplacementDestinationId: ctx.godets[0]!.id,
        });
        expect(rep1.statutPlateauOrigine).toBe("occupé");
        expect(rep1.plateauLibere).toBe(false);

        // Capacité godet = 1 : repiquer p2 dans le même godet 1 lève CapacityError
        expect(() =>
          enregistrerRepiquage(db, p2!.id, {
            emplacementDestinationId: ctx.godets[0]!.id,
            date: "2026-04-20",
          }),
        ).toThrow(CapacityError);

        // Repiquage p2 -> seau : plateau P1 devient automatiquement disponible !
        const rep2 = enregistrerRepiquage(db, p2!.id, {
          emplacementDestinationId: ctx.seau.id,
          date: "2026-04-21",
        });
        expect(rep2.statutPlateauOrigine).toBe("disponible");
        expect(rep2.plateauLibere).toBe(true);
        expect(calculerStatutPlateau(db, ctx.plateau.id)).toBe("disponible");

        // Vérification journal
        expect(listerJournal(db, { typeOperation: "repiquage" }).total).toBe(2);
      } finally {
        close();
      }
    });

    it("suggère les emplacements de repiquage issus du dernier plan validé en vérifiant la disponibilité réelle", () => {
      const { db, close } = createTestDb();
      try {
        const ctx = creerContexteBase(db);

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
          .values([
            {
              planOccupationId: plan.id,
              varieteId: ctx.varLaitue.id,
              emplacementId: ctx.godets[0]!.id,
              dateDebut: "2026-04-01",
              dateFin: "2026-06-30",
              justification: "Priorité godet 1",
            },
            {
              planOccupationId: plan.id,
              varieteId: ctx.varLaitue.id,
              emplacementId: ctx.godets[1]!.id,
              dateDebut: "2026-04-01",
              dateFin: "2026-06-30",
              justification: "Godet 2",
            },
          ])
          .run();

        // Avant occupation, godet 1 est recommandé
        const sugg1 = suggererEmplacementRepiquage(db, ctx.varLaitue.id, {
          dateReference: "2026-04-15",
        });
        expect(sugg1.emplacementRecommande?.emplacement.id).toBe(
          ctx.godets[0]!.id,
        );

        // On occupe godet 1 via achat de plant
        enregistrerAchatPlants(db, {
          varieteId: ctx.varLaitue.id,
          fournisseurId: ctx.fourn.id,
          dateAchat: "2026-04-10",
          emplacementIds: [ctx.godets[0]!.id],
        });

        // Désormais godet 1 est indisponible -> godet 2 recommandé
        const sugg2 = suggererEmplacementRepiquage(db, ctx.varLaitue.id, {
          dateReference: "2026-04-15",
        });
        expect(sugg2.suggestions[0]?.disponible).toBe(false);
        expect(sugg2.suggestions[1]?.disponible).toBe(true);
        expect(sugg2.emplacementRecommande?.emplacement.id).toBe(
          ctx.godets[1]!.id,
        );
      } finally {
        close();
      }
    });
  });

  describe("F-PL-06, F-PL-07, F-PL-08, F-PL-09, F-PL-10 — Cycle complet, achat plants, production de graines, arrachage et consultation", () => {
    it("crée des plants achetés directement en croissance, applique godet=1, passe récoltable, prolonge occupation en production de graines et arrache", () => {
      const { db, close } = createTestDb();
      try {
        const ctx = creerContexteBase(db);

        // Doublon sur un même godet lors d'un achat -> CapacityError + rollback
        expect(() =>
          enregistrerAchatPlants(db, {
            varieteId: ctx.varTomate.id,
            fournisseurId: ctx.fourn.id,
            dateAchat: "2026-04-10",
            emplacementIds: [ctx.godets[0]!.id, ctx.godets[0]!.id],
          }),
        ).toThrow(CapacityError);
        expect(listerPlants(db)).toHaveLength(0);

        // Achat valide : 1 en godet 1, 2 dans le même seau (capacité illimitée)
        const achat = enregistrerAchatPlants(db, {
          varieteId: ctx.varTomate.id,
          fournisseurId: ctx.fourn.id,
          referenceFournisseur: "REF-TOM-26",
          dateAchat: "2026-04-10",
          emplacementIds: [ctx.godets[0]!.id, ctx.seau.id, ctx.seau.id],
        });

        expect(achat.plants).toHaveLength(3);
        expect(achat.plants.every((p) => p.etat === "en croissance")).toBe(
          true,
        );
        expect(achat.plants.every((p) => p.origine === "achat")).toBe(true);

        const plantGodet = achat.plants[0]!;

        // F-PL-06 : passage manuel en récoltable
        const ch = changerEtatPlant(db, plantGodet.id, {
          nouvelEtat: "récoltable",
          date: "2026-05-15",
        });
        expect(ch.plant.etat).toBe("récoltable");

        // Préparer un plan validé avec affectation sur ce godet pour tester prolongation F-PL-07
        const plan = db
          .insert(planOccupation)
          .values({
            dateCreation: "2026-03-01",
            statutValidation: "validé",
            dateValidation: "2026-03-02",
          })
          .returning()
          .get();

        const aff = db
          .insert(affectationOccupation)
          .values({
            planOccupationId: plan.id,
            varieteId: ctx.varTomate.id,
            emplacementId: ctx.godets[0]!.id,
            dateDebut: "2026-04-01",
            dateFin: "2026-07-01",
          })
          .returning()
          .get();

        // F-PL-07 : sélection production de graines + prolongation
        const prod = selectionnerProductionGraines(db, plantGodet.id, {
          date: "2026-06-20",
          nouvelleDateFin: "2026-09-15",
        });
        expect(prod.plant.productionGraines).toBe(true);
        expect(prod.plant.etat).toBe("en production de graines");
        expect(prod.affectationProlongee?.id).toBe(aff.id);
        expect(prod.affectationProlongee?.dateFin).toBe("2026-09-15");

        // F-PL-08 : arrachage libère le godet 1
        const arr = enregistrerArrachagePlant(db, plantGodet.id, {
          date: "2026-09-15",
          motif: "Fin de saison",
        });
        expect(arr.plant.etat).toBe("arraché");
        expect(arr.plant.dateArrachage).toBe("2026-09-15");
        expect(
          verifierCapaciteEmplacement(db, ctx.godets[0]!.id, 1).disponible,
        ).toBe(true);

        // Double arrachage refusé
        expect(() =>
          enregistrerArrachagePlant(db, plantGodet.id, { date: "2026-09-16" }),
        ).toThrow(InvalidTransitionError);

        // F-PL-10 : consultation enrichie & filtres
        const detail = obtenirPlant(db, plantGodet.id);
        expect(detail.varieteNom).toBe("Sweet 100");
        expect(detail.cultureNom).toBe("Tomate cerise");
        expect(detail.fournisseurNom).toBe("Ferme Sainte Marthe");
        expect(detail.emplacement.libelle).toBe("T1 · G1");
        expect(detail.historique.map((h) => h.etat)).toEqual([
          "en croissance",
          "récoltable",
          "en production de graines",
          "arraché",
        ]);
        expect(detail.transitionsAutorisees).toEqual([]);

        const actifs = listerPlants(db, { actifsUniquement: true });
        expect(actifs).toHaveLength(2);

        const prodGraines = listerPlants(db, { productionGraines: true });
        expect(prodGraines).toHaveLength(1);
        expect(prodGraines[0]?.id).toBe(plantGodet.id);

        // Semis direct + F-PL-06/08 groupe + F-PL-10 listerGroupes
        const semisDir = enregistrerSemisDirect(db, {
          varieteId: ctx.varLaitue.id,
          lotGrainesId: ctx.lotLaitue.id,
          emplacementId: ctx.zone.id,
          nombreGraines: 25,
          dateSemis: "2026-04-05",
        });
        enregistrerGerminationGroupe(db, semisDir.groupe.id, {
          date: "2026-04-12",
        });
        changerEtatGroupe(db, semisDir.groupe.id, {
          nouvelEtat: "récoltable",
          date: "2026-05-10",
        });
        enregistrerArrachageGroupe(db, semisDir.groupe.id, {
          date: "2026-06-01",
        });

        expect(listerGroupes(db, { actifsUniquement: true })).toHaveLength(0);
        expect(listerGroupes(db, { bacId: ctx.bac.id })).toHaveLength(1);

        // Vérifier le journal global (achat, changement état, prod graines, arrachage, etc.)
        const journalProd = listerJournal(db, {
          typeOperation: "production de graines",
        });
        expect(journalProd.total).toBe(1);
        const journalArr = listerJournal(db, { typeOperation: "arrachage" });
        expect(journalArr.total).toBe(2);
      } finally {
        close();
      }
    });
  });
});
