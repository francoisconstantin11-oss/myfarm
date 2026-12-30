import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestDb, type TestDbHandle } from "@/db";
import { culture, lotGraines, plant, variete } from "@/db/schema";
import {
  calculerSuggestionPlacementPlateau,
  deriverStatutPlateau,
  type SuggestionPlacementPlantInput,
} from "@/modules/emplacements/queries";
import {
  creerBac,
  creerPlateau,
  creerTour,
  creerZoneBac,
  verifierCapaciteEmplacement,
} from "@/modules/emplacements/service";
import { CapacityError, NotFoundError, ValidationError } from "@/shared/errors";

describe("Placement de plateau, statut dérivé & capacité d'emplacement", () => {
  describe("Statut dérivé du plateau (`deriverStatutPlateau`)", () => {
    it("retourne 'disponible' à 0 plant actif et 'occupé' dès 1 plant actif", () => {
      expect(deriverStatutPlateau(0)).toBe("disponible");
      expect(deriverStatutPlateau(1)).toBe("occupé");
      expect(deriverStatutPlateau(12)).toBe("occupé");
      expect(deriverStatutPlateau(24)).toBe("occupé");
    });
  });

  describe("Moteur de suggestion de placement (`calculerSuggestionPlacementPlateau`)", () => {
    it("propose 'noir' pour un plateau vide ou uniquement semé sans besoin d'éclairage", () => {
      const videEte = calculerSuggestionPlacementPlateau([], {
        dateReference: "2026-06-15",
      });
      expect(videEte).toMatchObject({
        lieu: "serre",
        exposition: "noir",
        nbPlantsActifs: 0,
        nbPlantsGermes: 0,
        eclairageRequis: false,
        temperatureMinMax: null,
        saisonFroide: false,
      });

      const semesNoir: SuggestionPlacementPlantInput[] = [
        {
          etat: "semé",
          eclairageGermination: false,
          temperatureGerminationMin: 15,
        },
        {
          etat: "semé",
          eclairageGermination: null,
          temperatureGerminationMin: 16,
        },
      ];
      const res = calculerSuggestionPlacementPlateau(semesNoir, {
        dateReference: "2026-05-10",
      });
      expect(res.exposition).toBe("noir");
      expect(res.lieu).toBe("serre");
      expect(res.nbPlantsActifs).toBe(2);
      expect(res.nbPlantsGermes).toBe(0);
      expect(res.temperatureMinMax).toBe(16);
    });

    it("propose 'lumière' dès qu'une variété semée demande de la lumière à la germination", () => {
      const semesMixtes: SuggestionPlacementPlantInput[] = [
        {
          etat: "semé",
          eclairageGermination: false,
          temperatureGerminationMin: 14,
        },
        {
          etat: "semé",
          eclairageGermination: true,
          temperatureGerminationMin: 15,
        },
      ];
      const res = calculerSuggestionPlacementPlateau(semesMixtes, {
        dateReference: "2026-05-10",
      });
      expect(res.exposition).toBe("lumière");
      expect(res.eclairageRequis).toBe(true);
      expect(res.lieu).toBe("serre");
    });

    it("bascule impérativement à 'lumière' dès qu'au moins un plant est germé", () => {
      const avecGerme: SuggestionPlacementPlantInput[] = [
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
      ];
      const res = calculerSuggestionPlacementPlateau(avecGerme, {
        dateReference: "2026-05-10",
      });
      expect(res.exposition).toBe("lumière");
      expect(res.nbPlantsGermes).toBe(1);
      expect(res.motif).toContain("germé");
    });

    it("ignore les plants à l'état 'arraché' dans le calcul d'exposition et de température", () => {
      const avecArrache: SuggestionPlacementPlantInput[] = [
        {
          etat: "arraché",
          eclairageGermination: true,
          temperatureGerminationMin: 26,
        },
        {
          etat: "semé",
          eclairageGermination: false,
          temperatureGerminationMin: 14,
        },
      ];
      const res = calculerSuggestionPlacementPlateau(avecArrache, {
        dateReference: "2026-06-01",
      });
      expect(res.nbPlantsActifs).toBe(1);
      expect(res.exposition).toBe("noir");
      expect(res.lieu).toBe("serre");
      expect(res.temperatureMinMax).toBe(14);
    });

    it("choisit 'maison' si température min > seuil (18 °C par défaut) ou si saison froide, sinon 'serre'", () => {
      // Température exactement au seuil (18 °C) en été → serre
      const auSeuil = calculerSuggestionPlacementPlateau(
        [
          {
            etat: "semé",
            eclairageGermination: false,
            temperatureGerminationMin: 18,
          },
        ],
        { dateReference: "2026-06-15" },
      );
      expect(auSeuil.lieu).toBe("serre");

      // Température > seuil (20 °C pour tomates/piments) même en été → maison
      const chaudEte = calculerSuggestionPlacementPlateau(
        [
          {
            etat: "semé",
            eclairageGermination: false,
            temperatureGerminationMin: 14,
          },
          {
            etat: "semé",
            eclairageGermination: false,
            temperatureGerminationMin: 22,
          },
        ],
        { dateReference: "2026-07-15" },
      );
      expect(chaudEte.lieu).toBe("maison");
      expect(chaudEte.temperatureMinMax).toBe(22);

      // Saison froide (novembre, décembre, janvier, février) → maison même à 12 °C
      for (const dateFroide of [
        "2026-11-05",
        "2026-12-20",
        "2026-01-15",
        "2026-02-25",
      ]) {
        const resFroid = calculerSuggestionPlacementPlateau(
          [
            {
              etat: "semé",
              eclairageGermination: false,
              temperatureGerminationMin: 12,
            },
          ],
          { dateReference: dateFroide },
        );
        expect(resFroid.saisonFroide, dateFroide).toBe(true);
        expect(resFroid.lieu, dateFroide).toBe("maison");
      }

      // Override explicite de saisonFroide et seuilTemperatureMaison
      const custom = calculerSuggestionPlacementPlateau(
        [
          {
            etat: "semé",
            eclairageGermination: false,
            temperatureGerminationMin: 20,
          },
        ],
        {
          dateReference: "2026-01-10",
          saisonFroide: false,
          seuilTemperatureMaison: 22,
        },
      );
      expect(custom.lieu).toBe("serre");
      expect(custom.saisonFroide).toBe(false);
    });
  });

  describe("Vérification de capacité (`verifierCapaciteEmplacement`)", () => {
    let handle: TestDbHandle;

    beforeEach(() => {
      handle = createTestDb();
    });

    afterEach(() => {
      handle.close();
    });

    function creerVarieteEtLot() {
      const c = handle.db
        .insert(culture)
        .values({ nom: "Basilic", uniteRecolte: "g" })
        .returning()
        .get();
      const v = handle.db
        .insert(variete)
        .values({ nom: "Grand Vert", cultureId: c.id })
        .returning()
        .get();
      const lot = handle.db
        .insert(lotGraines)
        .values({
          varieteId: v.id,
          typeSemence: "fertile",
          origine: "achat",
          quantiteInitiale: 100,
          unite: "graines",
        })
        .returning()
        .get();
      return { v, lot };
    }

    it("impose capacité = 1 sur godet (CapacityError si occupé ou quantiteAjout > 1) et ignore les plants arrachés", () => {
      const { godets } = creerTour(handle.db, { numero: "T1" });
      const godet1 = godets[0]!;
      const { v, lot } = creerVarieteEtLot();

      // Vide : quantiteAjout = 1 autorisé
      expect(verifierCapaciteEmplacement(handle.db, godet1.id, 1)).toMatchObject({
        capaciteMax: 1,
        nbPlantsActifs: 0,
        quantiteAjout: 1,
        disponible: true,
      });

      // Vide mais quantiteAjout = 2 → CapacityError
      expect(() => verifierCapaciteEmplacement(handle.db, godet1.id, 2)).toThrow(
        CapacityError,
      );

      // Ajout d'un plant arraché → toujours disponible
      handle.db
        .insert(plant)
        .values({
          varieteId: v.id,
          origine: "semis",
          lotGrainesId: lot.id,
          dateSemis: "2026-02-01",
          emplacementId: godet1.id,
          etat: "arraché",
          dateArrachage: "2026-03-01",
        })
        .run();

      expect(verifierCapaciteEmplacement(handle.db, godet1.id, 1).disponible).toBe(
        true,
      );

      // Ajout d'un plant actif → CapacityError
      handle.db
        .insert(plant)
        .values({
          varieteId: v.id,
          origine: "semis",
          lotGrainesId: lot.id,
          dateSemis: "2026-03-05",
          emplacementId: godet1.id,
          etat: "en croissance",
        })
        .run();

      expect(() => verifierCapaciteEmplacement(handle.db, godet1.id, 1)).toThrow(
        CapacityError,
      );
    });

    it("autorise une capacité illimitée sur seau et zone de bac même avec plusieurs plants actifs", () => {
      const { seau } = creerTour(handle.db, { numero: "T1" });
      const b1 = creerBac(handle.db, { numero: "B1" });
      const zone = creerZoneBac(handle.db, { bacId: b1.id, nom: "Zone Nord" });
      const { v, lot } = creerVarieteEtLot();

      for (let i = 0; i < 3; i++) {
        handle.db
          .insert(plant)
          .values({
            varieteId: v.id,
            origine: "semis",
            lotGrainesId: lot.id,
            dateSemis: "2026-04-01",
            emplacementId: seau.id,
            etat: "en croissance",
          })
          .run();
        handle.db
          .insert(plant)
          .values({
            varieteId: v.id,
            origine: "semis",
            lotGrainesId: lot.id,
            dateSemis: "2026-04-01",
            emplacementId: zone.id,
            etat: "récoltable",
          })
          .run();
      }

      expect(verifierCapaciteEmplacement(handle.db, seau.id, 5)).toMatchObject({
        capaciteMax: null,
        nbPlantsActifs: 3,
        quantiteAjout: 5,
        disponible: true,
      });

      expect(verifierCapaciteEmplacement(handle.db, zone.id, 10)).toMatchObject({
        capaciteMax: null,
        nbPlantsActifs: 3,
        quantiteAjout: 10,
        disponible: true,
      });
    });

    it("gère l'option strictAlveole (illimité par défaut, max = 1 si strictAlveole: true)", () => {
      const { alveoles } = creerPlateau(handle.db, { numero: "P1" });
      const alv1 = alveoles[0]!;
      const { v, lot } = creerVarieteEtLot();

      // Vide avec strictAlveole: true -> autorisé pour 1, refusé pour 2
      expect(
        verifierCapaciteEmplacement(handle.db, alv1.id, 1, {
          strictAlveole: true,
        }),
      ).toMatchObject({
        capaciteMax: 1,
        nbPlantsActifs: 0,
        disponible: true,
      });
      expect(() =>
        verifierCapaciteEmplacement(handle.db, alv1.id, 2, {
          strictAlveole: true,
        }),
      ).toThrow(CapacityError);

      // Occupée par 1 plant actif
      handle.db
        .insert(plant)
        .values({
          varieteId: v.id,
          origine: "semis",
          lotGrainesId: lot.id,
          dateSemis: "2026-04-01",
          emplacementId: alv1.id,
          etat: "semé",
        })
        .run();

      // Sans strictAlveole : illimité
      expect(verifierCapaciteEmplacement(handle.db, alv1.id, 2)).toMatchObject({
        capaciteMax: null,
        nbPlantsActifs: 1,
        disponible: true,
      });

      // Avec strictAlveole: true -> CapacityError
      expect(() =>
        verifierCapaciteEmplacement(handle.db, alv1.id, 1, {
          strictAlveole: true,
        }),
      ).toThrow(CapacityError);
    });

    it("rejette une quantité invalide (ValidationError) ou un emplacement inexistant (NotFoundError)", () => {
      const { godets } = creerTour(handle.db, { numero: "T1" });
      expect(() =>
        verifierCapaciteEmplacement(handle.db, godets[0]!.id, 0),
      ).toThrow(ValidationError);
      expect(() =>
        verifierCapaciteEmplacement(handle.db, godets[0]!.id, -2),
      ).toThrow(ValidationError);
      expect(() =>
        verifierCapaciteEmplacement(handle.db, godets[0]!.id, 1.5),
      ).toThrow(ValidationError);
      expect(() => verifierCapaciteEmplacement(handle.db, 999999, 1)).toThrow(
        NotFoundError,
      );
    });
  });
});
