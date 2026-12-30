import { describe, expect, it } from "vitest";
import { ZodError } from "zod";
import {
  creerAchatARealiserSchema,
  filtrerAchatsSchema,
} from "@/modules/achat/schemas";
import {
  creerAssociationSymbiotiqueSchema,
  creerEmplacementAdapteSchema,
  creerLotGrainesSchema,
  creerVarieteSchema,
  modifierConsommableSchema,
  modifierCultureSchema,
  modifierEmplacementAdapteSchema,
  modifierLotGrainesSchema,
  modifierVarieteSchema,
  remplacerEmplacementsAdaptesSchema,
} from "@/modules/cultures-semences/schemas";
import {
  creerEmplacementSchema,
  mettreAJourAgencementSchema,
  modifierZoneBacSchema,
  reordonnerZonesBacSchema,
} from "@/modules/emplacements/schemas";
import {
  ajusterAffectationsPlanSchema,
  creerPlanSemisSchema,
  filtresSuccessionsSchema,
  modifierInstructionsOccupationSchema,
  modifierPlanSemisSchema,
} from "@/modules/planification/schemas";
import {
  enregistrerSemisPlateauSchema,
  filtrerPlantsSchema,
  scinderPlantSchema,
} from "@/modules/plants/schemas";
import {
  enregistrerRecolteSchema,
  filtresGaspillagesSchema,
  filtresRecoltesSchema,
} from "@/modules/recoltes/schemas";
import {
  filtresMaintenanceSchema,
  filtresTachesSchema,
  modifierTacheSchema,
  planifierTacheSchema,
  upsertCibleEauSchema,
} from "@/modules/taches/schemas";
import {
  ajouterNoteLibreSchema,
  creerCampagneSchema,
  modifierCampagneSchema,
} from "@/modules/tracabilite/schemas";
import {
  AppError,
  CapacityError,
  ConflictError,
  InvalidTransitionError,
  NotFoundError,
  toHttpResponse,
  ValidationError,
} from "@/shared/errors";

describe("Schémas Zod — Obligations conditionnelles des 8 domaines & gestion d'erreurs", () => {
  describe("Domaine 1 — Cultures & Semences", () => {
    it("interdit 'alvéole' sur Emplacement adapté et rejette doublons de type ou de préférence", () => {
      expect(
        creerEmplacementAdapteSchema.safeParse({
          cultureId: 1,
          typeEmplacement: "alvéole",
          preference: 1,
        }).success,
      ).toBe(false);

      expect(
        modifierEmplacementAdapteSchema.safeParse({
          typeEmplacement: "alvéole",
        }).success,
      ).toBe(false);

      expect(modifierEmplacementAdapteSchema.safeParse({}).success).toBe(false);

      expect(
        creerEmplacementAdapteSchema.safeParse({
          cultureId: 1,
          typeEmplacement: "godet",
          preference: 1,
        }).success,
      ).toBe(true);

      // Doublon typeEmplacement
      expect(
        remplacerEmplacementsAdaptesSchema.safeParse({
          emplacements: [
            { typeEmplacement: "godet", preference: 1 },
            { typeEmplacement: "godet", preference: 2 },
          ],
        }).success,
      ).toBe(false);

      // Doublon preference
      expect(
        remplacerEmplacementsAdaptesSchema.safeParse({
          emplacements: [
            { typeEmplacement: "godet", preference: 1 },
            { typeEmplacement: "seau", preference: 1 },
          ],
        }).success,
      ).toBe(false);

      // Alvéole dans remplacement en bloc
      expect(
        remplacerEmplacementsAdaptesSchema.safeParse({
          emplacements: [{ typeEmplacement: "alvéole", preference: 1 }],
        }).success,
      ).toBe(false);
    });

    it("valide Lot de graines : contraintes conditionnelles achat vs production interne", () => {
      // Achat valide
      expect(
        creerLotGrainesSchema.safeParse({
          varieteId: 1,
          typeSemence: "fertile",
          origine: "achat",
          fournisseurId: 2,
          dateAchat: "2026-02-15",
          quantiteInitiale: 100,
          unite: "graines",
        }).success,
      ).toBe(true);

      // Achat sans fournisseurId ou sans dateAchat → rejeté
      expect(
        creerLotGrainesSchema.safeParse({
          varieteId: 1,
          typeSemence: "fertile",
          origine: "achat",
          dateAchat: "2026-02-15",
          quantiteInitiale: 100,
          unite: "graines",
        }).success,
      ).toBe(false);
      expect(
        creerLotGrainesSchema.safeParse({
          varieteId: 1,
          typeSemence: "fertile",
          origine: "achat",
          fournisseurId: 2,
          quantiteInitiale: 100,
          unite: "graines",
        }).success,
      ).toBe(false);

      // Achat avec plantProductionId ou dateRecolteGraines → rejeté
      expect(
        creerLotGrainesSchema.safeParse({
          varieteId: 1,
          typeSemence: "fertile",
          origine: "achat",
          fournisseurId: 2,
          dateAchat: "2026-02-15",
          plantProductionId: 9,
          dateRecolteGraines: "2026-09-01",
          quantiteInitiale: 100,
          unite: "graines",
        }).success,
      ).toBe(false);

      // Production interne valide
      expect(
        creerLotGrainesSchema.safeParse({
          varieteId: 1,
          typeSemence: "fertile",
          origine: "production interne",
          plantProductionId: 9,
          dateRecolteGraines: "2026-09-01",
          quantiteInitiale: 50,
          unite: "graines",
        }).success,
      ).toBe(true);

      // Production interne sans plantProductionId ou sans dateRecolteGraines → rejeté
      expect(
        creerLotGrainesSchema.safeParse({
          varieteId: 1,
          typeSemence: "fertile",
          origine: "production interne",
          dateRecolteGraines: "2026-09-01",
          quantiteInitiale: 50,
          unite: "graines",
        }).success,
      ).toBe(false);
      expect(
        creerLotGrainesSchema.safeParse({
          varieteId: 1,
          typeSemence: "fertile",
          origine: "production interne",
          plantProductionId: 9,
          quantiteInitiale: 50,
          unite: "graines",
        }).success,
      ).toBe(false);

      // Production interne avec fournisseurId ou dateAchat → rejeté
      expect(
        creerLotGrainesSchema.safeParse({
          varieteId: 1,
          typeSemence: "fertile",
          origine: "production interne",
          plantProductionId: 9,
          dateRecolteGraines: "2026-09-01",
          fournisseurId: 2,
          dateAchat: "2026-02-15",
          quantiteInitiale: 50,
          unite: "graines",
        }).success,
      ).toBe(false);
    });

    it("valide Variété (bornes min<=max), Association symbiotique (A!==B) et patchs non vides", () => {
      expect(
        creerVarieteSchema.safeParse({
          nom: "Incohérente",
          cultureId: 1,
          temperatureGerminationMin: 25,
          temperatureGerminationMax: 18,
        }).success,
      ).toBe(false);
      expect(
        creerVarieteSchema.safeParse({
          nom: "Durée inversée",
          cultureId: 1,
          dureeGerminationMin: 12,
          dureeGerminationMax: 5,
        }).success,
      ).toBe(false);
      expect(
        creerAssociationSymbiotiqueSchema.safeParse({
          cultureAId: 3,
          cultureBId: 3,
        }).success,
      ).toBe(false);

      expect(modifierCultureSchema.safeParse({}).success).toBe(false);
      expect(modifierVarieteSchema.safeParse({}).success).toBe(false);
      expect(modifierLotGrainesSchema.safeParse({}).success).toBe(false);
      expect(modifierConsommableSchema.safeParse({}).success).toBe(false);
    });
  });

  describe("Domaine 2 — Emplacements", () => {
    it("valide les contraintes de rattachement et de position par type d'emplacement", () => {
      // Godet : tourId + position 1..9, pas de bac/plateau
      expect(
        creerEmplacementSchema.safeParse({
          type: "godet",
          tourId: 1,
          position: 5,
        }).success,
      ).toBe(true);
      expect(
        creerEmplacementSchema.safeParse({
          type: "godet",
          position: 10,
          bacId: 1,
        }).success,
      ).toBe(false);

      // Seau : tourId requis, pas de bac/plateau
      expect(
        creerEmplacementSchema.safeParse({
          type: "seau",
          tourId: 1,
          nom: "S1",
        }).success,
      ).toBe(true);
      expect(
        creerEmplacementSchema.safeParse({
          type: "seau",
          plateauId: 1,
        }).success,
      ).toBe(false);

      // Alvéole : plateauId + position 1..24, pas de tour/bac
      expect(
        creerEmplacementSchema.safeParse({
          type: "alvéole",
          plateauId: 1,
          position: 24,
        }).success,
      ).toBe(true);
      expect(
        creerEmplacementSchema.safeParse({
          type: "alvéole",
          position: 25,
          tourId: 1,
        }).success,
      ).toBe(false);

      // Zone de bac : bacId + nom requis, pas de tour/plateau
      expect(
        creerEmplacementSchema.safeParse({
          type: "zone de bac",
          bacId: 1,
          nom: "Zone Sud",
        }).success,
      ).toBe(true);
      expect(
        creerEmplacementSchema.safeParse({
          type: "zone de bac",
          tourId: 1,
        }).success,
      ).toBe(false);

      // Doublons réordonnancement / agencement / patch vide
      expect(
        reordonnerZonesBacSchema.safeParse({ bacId: 1, zoneIds: [1, 1] })
          .success,
      ).toBe(false);
      expect(modifierZoneBacSchema.safeParse({ zoneId: 1 }).success).toBe(false);
      expect(
        mettreAJourAgencementSchema.safeParse([
          {
            typeElement: "tour",
            codeElement: "T1",
            x: 0,
            y: 0,
            largeur: 10,
            hauteur: 10,
          },
          {
            typeElement: "tour",
            codeElement: "T1",
            x: 20,
            y: 0,
            largeur: 10,
            hauteur: 10,
          },
        ]).success,
      ).toBe(false);
    });
  });

  describe("Domaine 3 — Plants", () => {
    it("rejette les doublons d'alvéoles et normalise les filtres booléens query string", () => {
      expect(
        enregistrerSemisPlateauSchema.safeParse({
          varieteId: 1,
          lotGrainesId: 1,
          alveoleIds: [10, 10],
        }).success,
      ).toBe(false);

      expect(
        scinderPlantSchema.safeParse({ alveoleDestinationIds: [2, 2] }).success,
      ).toBe(false);

      expect(
        filtrerPlantsSchema.parse({
          actifsUniquement: "true",
          productionGraines: "0",
        }),
      ).toEqual({
        actifsUniquement: true,
        productionGraines: false,
      });

      expect(
        filtrerPlantsSchema.parse({
          actifsUniquement: "1",
          productionGraines: "false",
        }),
      ).toEqual({
        actifsUniquement: true,
        productionGraines: false,
      });

      expect(
        filtrerPlantsSchema.parse({
          actifsUniquement: "",
        }),
      ).toEqual({
        actifsUniquement: undefined,
      });

      expect(
        filtrerPlantsSchema.safeParse({
          actifsUniquement: "oui",
        }).success,
      ).toBe(false);
    });
  });

  describe("Domaine 4 — Récoltes", () => {
    it("impose un XOR strict entre plantId et groupeId sur Récolte", () => {
      // Valide : uniquement plantId
      expect(
        enregistrerRecolteSchema.safeParse({
          plantId: 1,
          quantite: 250,
          type: "successive",
        }).success,
      ).toBe(true);

      // Valide : uniquement groupeId
      expect(
        enregistrerRecolteSchema.safeParse({
          groupeId: 4,
          quantite: 120,
          type: "unique",
        }).success,
      ).toBe(true);

      // Invalide : les deux renseignés
      expect(
        enregistrerRecolteSchema.safeParse({
          plantId: 1,
          groupeId: 4,
          quantite: 250,
          type: "successive",
        }).success,
      ).toBe(false);

      // Invalide : aucun renseigné
      expect(
        enregistrerRecolteSchema.safeParse({
          quantite: 250,
          type: "unique",
        }).success,
      ).toBe(false);

      // Invalide : quantité <= 0 et dates inversées sur filtres
      expect(
        enregistrerRecolteSchema.safeParse({
          plantId: 1,
          quantite: 0,
          type: "unique",
        }).success,
      ).toBe(false);
      expect(
        filtresRecoltesSchema.safeParse({
          dateDebut: "2026-08-01",
          dateFin: "2026-07-01",
        }).success,
      ).toBe(false);
      expect(
        filtresGaspillagesSchema.safeParse({
          dateDebut: "2026-08-01",
          dateFin: "2026-07-01",
        }).success,
      ).toBe(false);
    });
  });

  describe("Domaine 5 — Tâches & Maintenance", () => {
    it("valide les contraintes cible/identifiant et récurrence/fréquence sur Tâche", () => {
      // cible = 'plant' : ciblePlantId obligatoire, cibleGroupeId interdit
      expect(
        planifierTacheSchema.safeParse({
          typeId: 1,
          cible: "plant",
          ciblePlantId: 5,
          datePrevue: "2026-05-01",
        }).success,
      ).toBe(true);
      expect(
        planifierTacheSchema.safeParse({
          typeId: 1,
          cible: "plant",
          datePrevue: "2026-05-01",
        }).success,
      ).toBe(false);
      expect(
        planifierTacheSchema.safeParse({
          typeId: 1,
          cible: "plant",
          ciblePlantId: 5,
          cibleGroupeId: 2,
          datePrevue: "2026-05-01",
        }).success,
      ).toBe(false);

      // cible = 'groupe' : cibleGroupeId obligatoire, ciblePlantId interdit
      expect(
        planifierTacheSchema.safeParse({
          typeId: 1,
          cible: "groupe",
          cibleGroupeId: 3,
          datePrevue: "2026-05-01",
        }).success,
      ).toBe(true);
      expect(
        planifierTacheSchema.safeParse({
          typeId: 1,
          cible: "groupe",
          datePrevue: "2026-05-01",
        }).success,
      ).toBe(false);
      expect(
        planifierTacheSchema.safeParse({
          typeId: 1,
          cible: "groupe",
          cibleGroupeId: 3,
          ciblePlantId: 1,
          datePrevue: "2026-05-01",
        }).success,
      ).toBe(false);

      // cible = 'système' : aucun ID plant/groupe autorisé
      expect(
        planifierTacheSchema.safeParse({
          typeId: 1,
          cible: "système",
          datePrevue: "2026-05-01",
        }).success,
      ).toBe(true);
      expect(
        planifierTacheSchema.safeParse({
          typeId: 1,
          cible: "système",
          ciblePlantId: 1,
          datePrevue: "2026-05-01",
        }).success,
      ).toBe(false);
      expect(
        planifierTacheSchema.safeParse({
          typeId: 1,
          cible: "système",
          cibleGroupeId: 1,
          datePrevue: "2026-05-01",
        }).success,
      ).toBe(false);

      // Récurrence : fréquence obligatoire si recurrente = true
      expect(
        planifierTacheSchema.safeParse({
          typeId: 1,
          cible: "système",
          datePrevue: "2026-05-01",
          recurrente: true,
        }).success,
      ).toBe(false);
      expect(
        planifierTacheSchema.safeParse({
          typeId: 1,
          cible: "système",
          datePrevue: "2026-05-01",
          recurrente: true,
          frequence: "hebdomadaire",
        }).success,
      ).toBe(true);

      // Patch vide et bornes cibles eau invalides
      expect(modifierTacheSchema.safeParse({}).success).toBe(false);
      expect(
        upsertCibleEauSchema.safeParse({
          parametre: "NO3",
          valeurMin: null,
          valeurMax: null,
        }).success,
      ).toBe(false);
      expect(
        upsertCibleEauSchema.safeParse({
          parametre: "pH",
          valeurMin: 7.5,
          valeurMax: 6.5,
        }).success,
      ).toBe(false);
      expect(
        filtresTachesSchema.safeParse({
          dateDebut: "2026-05-10",
          dateFin: "2026-05-01",
        }).success,
      ).toBe(false);
      expect(
        filtresMaintenanceSchema.safeParse({
          dateDebut: "2026-05-10",
          dateFin: "2026-05-01",
        }).success,
      ).toBe(false);
    });
  });

  describe("Domaine 6 — Planification", () => {
    it("valide Plan de semis : mode plateau vs mode direct et cohérence chronologique", () => {
      // Mode plateau valide
      expect(
        creerPlanSemisSchema.safeParse({
          varieteId: 1,
          datePrevue: "2026-03-10",
          mode: "plateau",
          plateauCibleId: 2,
          quantite: 6,
          dateCibleGermination: "2026-03-18",
          dateCibleRecolte: "2026-06-01",
        }).success,
      ).toBe(true);

      // Mode plateau sans plateauCibleId ou avec emplacementCibleId → rejeté
      expect(
        creerPlanSemisSchema.safeParse({
          varieteId: 1,
          datePrevue: "2026-03-10",
          mode: "plateau",
          quantite: 6,
        }).success,
      ).toBe(false);
      expect(
        creerPlanSemisSchema.safeParse({
          varieteId: 1,
          datePrevue: "2026-03-10",
          mode: "plateau",
          plateauCibleId: 2,
          emplacementCibleId: 10,
          quantite: 6,
        }).success,
      ).toBe(false);

      // Mode direct valide
      expect(
        creerPlanSemisSchema.safeParse({
          varieteId: 1,
          datePrevue: "2026-04-01",
          mode: "direct",
          emplacementCibleId: 12,
          quantite: 30,
        }).success,
      ).toBe(true);

      // Mode direct sans emplacementCibleId ou avec plateauCibleId → rejeté
      expect(
        creerPlanSemisSchema.safeParse({
          varieteId: 1,
          datePrevue: "2026-04-01",
          mode: "direct",
          quantite: 30,
        }).success,
      ).toBe(false);
      expect(
        creerPlanSemisSchema.safeParse({
          varieteId: 1,
          datePrevue: "2026-04-01",
          mode: "direct",
          emplacementCibleId: 12,
          plateauCibleId: 1,
          quantite: 30,
        }).success,
      ).toBe(false);

      // Dates cibles incohérentes
      expect(
        creerPlanSemisSchema.safeParse({
          varieteId: 1,
          datePrevue: "2026-04-10",
          mode: "plateau",
          plateauCibleId: 1,
          quantite: 4,
          dateCibleGermination: "2026-04-05",
        }).success,
      ).toBe(false);
      expect(
        creerPlanSemisSchema.safeParse({
          varieteId: 1,
          datePrevue: "2026-04-10",
          mode: "plateau",
          plateauCibleId: 1,
          quantite: 4,
          dateCibleGermination: "2026-04-20",
          dateCibleRecolte: "2026-04-15",
        }).success,
      ).toBe(false);

      // Ajustements & patchs vides
      expect(modifierPlanSemisSchema.safeParse({}).success).toBe(false);
      expect(modifierInstructionsOccupationSchema.safeParse({}).success).toBe(
        false,
      );
      expect(
        ajusterAffectationsPlanSchema.safeParse({
          action: "creer",
          varieteId: 1,
          emplacementId: 1,
          dateDebut: "2026-09-01",
          dateFin: "2026-05-01",
        }).success,
      ).toBe(false);
      expect(
        ajusterAffectationsPlanSchema.safeParse({
          action: "modifier",
          affectationId: 1,
        }).success,
      ).toBe(false);
      expect(
        filtresSuccessionsSchema.parse({ inclureVides: "false" }).inclureVides,
      ).toBe(false);
      expect(
        filtresSuccessionsSchema.parse({ inclureVides: "1" }).inclureVides,
      ).toBe(true);
    });
  });

  describe("Domaine 7 — Traçabilité", () => {
    it("dérive les dates par défaut d'une campagne et rejette les notes vides ou patchs vides", () => {
      const campParDefaut = creerCampagneSchema.parse({ nom: "Saison 2026" });
      expect(campParDefaut.dateDebut).toMatch(/^\d{4}-01-01$/);
      expect(campParDefaut.dateFin).toMatch(/^\d{4}-12-31$/);

      const campAvecFin = creerCampagneSchema.parse({
        nom: "Fin 2025",
        dateFin: "2025-10-31",
      });
      expect(campAvecFin.dateDebut).toBe("2025-01-01");
      expect(campAvecFin.dateFin).toBe("2025-10-31");

      expect(modifierCampagneSchema.safeParse({}).success).toBe(false);
      expect(
        ajouterNoteLibreSchema.safeParse({ date: "2026-05-01", details: "   " })
          .success,
      ).toBe(false);
    });
  });

  describe("Domaine 8 — Achat", () => {
    it("valide l'unité selon type (graine vs plant) et planSemisId selon origine (planification vs manuel)", () => {
      // Graine : 'graines' ou 'grammes' autorisés, 'plants' interdit
      expect(
        creerAchatARealiserSchema.safeParse({
          type: "graine",
          varieteId: 1,
          quantite: 50,
          unite: "graines",
          dateCible: "2026-03-01",
          origine: "manuel",
        }).success,
      ).toBe(true);
      expect(
        creerAchatARealiserSchema.safeParse({
          type: "graine",
          varieteId: 1,
          quantite: 5,
          unite: "grammes",
          dateCible: "2026-03-01",
          origine: "manuel",
        }).success,
      ).toBe(true);
      expect(
        creerAchatARealiserSchema.safeParse({
          type: "graine",
          varieteId: 1,
          quantite: 10,
          unite: "plants",
          dateCible: "2026-03-01",
          origine: "manuel",
        }).success,
      ).toBe(false);

      // Plant : 'plants' uniquement
      expect(
        creerAchatARealiserSchema.safeParse({
          type: "plant",
          varieteId: 1,
          quantite: 4,
          unite: "plants",
          dateCible: "2026-04-15",
          origine: "manuel",
        }).success,
      ).toBe(true);
      expect(
        creerAchatARealiserSchema.safeParse({
          type: "plant",
          varieteId: 1,
          quantite: 4,
          unite: "graines",
          dateCible: "2026-04-15",
          origine: "manuel",
        }).success,
      ).toBe(false);
      expect(
        creerAchatARealiserSchema.safeParse({
          type: "plant",
          varieteId: 1,
          quantite: 4,
          unite: "grammes",
          dateCible: "2026-04-15",
          origine: "manuel",
        }).success,
      ).toBe(false);

      // Origine 'planification' → planSemisId obligatoire ; 'manuel' → planSemisId interdit
      expect(
        creerAchatARealiserSchema.safeParse({
          type: "graine",
          varieteId: 1,
          quantite: 50,
          unite: "graines",
          dateCible: "2026-03-01",
          origine: "planification",
        }).success,
      ).toBe(false);
      expect(
        creerAchatARealiserSchema.safeParse({
          type: "graine",
          varieteId: 1,
          quantite: 50,
          unite: "graines",
          dateCible: "2026-03-01",
          origine: "planification",
          planSemisId: 7,
        }).success,
      ).toBe(true);
      expect(
        creerAchatARealiserSchema.safeParse({
          type: "graine",
          varieteId: 1,
          quantite: 50,
          unite: "graines",
          dateCible: "2026-03-01",
          origine: "manuel",
          planSemisId: 7,
        }).success,
      ).toBe(false);

      expect(
        filtrerAchatsSchema.safeParse({
          dateDebut: "2026-05-01",
          dateFin: "2026-04-01",
        }).success,
      ).toBe(false);
    });
  });

  describe("Mapping HTTP des erreurs métier (`shared/errors.ts`)", () => {
    it("convertit AppError, ZodError, Error générique et valeurs inconnues en NextResponse structurée", async () => {
      const casApp: Array<[AppError, number, string]> = [
        [new ValidationError("Champ invalide", { champ: "nom" }), 400, "VALIDATION_INVALIDE"],
        [new NotFoundError("Introuvable"), 404, "RESSOURCE_INTROUVABLE"],
        [new CapacityError("Godet plein", { max: 1 }), 409, "CAPACITE_DEPASSEE"],
        [new ConflictError("Doublon"), 409, "CONFLIT_METIER"],
        [new InvalidTransitionError("Interdit"), 422, "TRANSITION_INTERDITE"],
        [new AppError("Erreur générique"), 500, "ERREUR_INTERNE"],
      ];

      for (const [err, statusAttendu, codeAttendu] of casApp) {
        const res = toHttpResponse(err);
        expect(res.status).toBe(statusAttendu);
        const body = await res.json();
        expect(body.erreur.code).toBe(codeAttendu);
        expect(body.erreur.message).toBe(err.message);
      }

      // ZodError -> 400
      const zodRes = creerAchatARealiserSchema.safeParse({});
      expect(zodRes.success).toBe(false);
      if (!zodRes.success) {
        expect(zodRes.error).toBeInstanceOf(ZodError);
        const httpRes = toHttpResponse(zodRes.error);
        expect(httpRes.status).toBe(400);
        const body = await httpRes.json();
        expect(body.erreur.code).toBe("VALIDATION_INVALIDE");
        expect(body.erreur.details).toBeDefined();
      }

      // Generic Error -> 500
      const genericRes = toHttpResponse(new Error("Crash interne"));
      expect(genericRes.status).toBe(500);
      expect((await genericRes.json()).erreur).toEqual({
        code: "ERREUR_INTERNE",
        message: "Crash interne",
      });

      // Unknown non-Error -> 500
      const unknownRes = toHttpResponse("erreur-string");
      expect(unknownRes.status).toBe(500);
      expect((await unknownRes.json()).erreur.code).toBe("ERREUR_INTERNE");
    });
  });
});
