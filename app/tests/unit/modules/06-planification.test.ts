import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestDb, type TestDbHandle } from "@/db";
import {
  consommableSemis,
  culture,
  fournisseur,
  lotGraines,
  variete,
} from "@/db/schema";
import {
  creerBac,
  creerPlateau,
  creerTour,
  creerZoneBac,
} from "@/modules/emplacements";
import {
  ajusterAffectationsPlan,
  changerStatutPlanSemis,
  consulterCalendrierSemis,
  consulterSuccessionCultures,
  creerPlanOccupation,
  creerPlanSemis,
  listerPlansOccupation,
  modifierInstructionsOccupation,
  modifierPlanSemis,
  obtenirPlanOccupation,
  obtenirPlanSemis,
  prolongerOccupationProductionGraines,
  suivreEcartsPlanifieReel,
  supprimerPlanSemis,
  validerOuRejeterPlanOccupation,
} from "@/modules/planification";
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
} from "@/modules/plants";
import { enregistrerRecolte } from "@/modules/recoltes";
import {
  CapacityError,
  ConflictError,
  InvalidTransitionError,
  NotFoundError,
  ValidationError,
} from "@/shared/errors";

function creerContexteTest(db: ReturnType<typeof createTestDb>["db"]) {
  const cultLaitue = db
    .insert(culture)
    .values({ nom: "Laitue", uniteRecolte: "pièce" })
    .returning()
    .get();
  const cultTomate = db
    .insert(culture)
    .values({ nom: "Tomate", uniteRecolte: "g" })
    .returning()
    .get();
  const cultRadis = db
    .insert(culture)
    .values({ nom: "Radis", uniteRecolte: "g" })
    .returning()
    .get();

  const varBatavia = db
    .insert(variete)
    .values({ nom: "Batavia", cultureId: cultLaitue.id })
    .returning()
    .get();
  const varCoeurBoeuf = db
    .insert(variete)
    .values({ nom: "Cœur de Bœuf", cultureId: cultTomate.id })
    .returning()
    .get();
  const varRadis18j = db
    .insert(variete)
    .values({ nom: "18 jours", cultureId: cultRadis.id })
    .returning()
    .get();

  const fourn = db
    .insert(fournisseur)
    .values({ nom: "Kokopelli" })
    .returning()
    .get();

  const lotBatavia = db
    .insert(lotGraines)
    .values({
      varieteId: varBatavia.id,
      typeSemence: "fertile",
      origine: "achat",
      fournisseurId: fourn.id,
      dateAchat: "2026-01-10",
      quantiteInitiale: 200,
      unite: "graines",
    })
    .returning()
    .get();

  const lotTomate = db
    .insert(lotGraines)
    .values({
      varieteId: varCoeurBoeuf.id,
      typeSemence: "fertile",
      origine: "achat",
      fournisseurId: fourn.id,
      dateAchat: "2026-01-10",
      quantiteInitiale: 50,
      unite: "graines",
    })
    .returning()
    .get();

  const lotRadis = db
    .insert(lotGraines)
    .values({
      varieteId: varRadis18j.id,
      typeSemence: "fertile",
      origine: "achat",
      fournisseurId: fourn.id,
      dateAchat: "2026-01-10",
      quantiteInitiale: 300,
      unite: "graines",
    })
    .returning()
    .get();

  db.insert(consommableSemis)
    .values({ type: "easyplug", stock: 200, seuilAlerte: 50 })
    .run();

  const tour1 = creerTour(db, { numero: "T1" });
  const bac1 = creerBac(db, { numero: "B1" });
  const zoneB1 = creerZoneBac(db, { bacId: bac1.id, nom: "Zone Nord" });
  const plateau1 = creerPlateau(db, { numero: "P1" });
  const plateau2 = creerPlateau(db, { numero: "P2" });

  return {
    cultLaitue,
    cultTomate,
    cultRadis,
    varBatavia,
    varCoeurBoeuf,
    varRadis18j,
    fourn,
    lotBatavia,
    lotTomate,
    lotRadis,
    tour1: tour1.tour,
    godetsT1: tour1.godets,
    seauT1: tour1.seau,
    bac1,
    zoneB1,
    plateau1: plateau1.plateau,
    alveolesP1: plateau1.alveoles,
    plateau2: plateau2.plateau,
    alveolesP2: plateau2.alveoles,
  };
}

describe("Domaine 6 — Planification hors IA (F-PA-01, F-PA-02, F-PA-04..11)", () => {
  let handle: TestDbHandle;

  beforeEach(() => {
    handle = createTestDb();
  });

  afterEach(() => {
    handle.close();
  });

  describe("F-PA-01, F-PA-05, F-PA-07 — Plan de semis & calendrier", () => {
    it("valide strictement les obligations conditionnelles mode plateau vs direct et crée/modifie/supprime", () => {
      const ctx = creerContexteTest(handle.db);

      // Mode plateau sans plateauCibleId -> refusé
      expect(() =>
        creerPlanSemis(handle.db, {
          varieteId: ctx.varBatavia.id,
          datePrevue: "2026-03-10",
          mode: "plateau",
          quantite: 12,
        }),
      ).toThrow();

      // Mode plateau avec emplacementCibleId renseigné -> refusé
      expect(() =>
        creerPlanSemis(handle.db, {
          varieteId: ctx.varBatavia.id,
          datePrevue: "2026-03-10",
          mode: "plateau",
          plateauCibleId: ctx.plateau1.id,
          emplacementCibleId: ctx.zoneB1.id,
          quantite: 12,
        }),
      ).toThrow();

      // Mode direct sans emplacementCibleId -> refusé
      expect(() =>
        creerPlanSemis(handle.db, {
          varieteId: ctx.varRadis18j.id,
          datePrevue: "2026-03-15",
          mode: "direct",
          quantite: 40,
        }),
      ).toThrow();

      // Mode direct avec plateauCibleId -> refusé
      expect(() =>
        creerPlanSemis(handle.db, {
          varieteId: ctx.varRadis18j.id,
          datePrevue: "2026-03-15",
          mode: "direct",
          plateauCibleId: ctx.plateau1.id,
          emplacementCibleId: ctx.zoneB1.id,
          quantite: 40,
        }),
      ).toThrow();

      // Mode direct ciblant un godet ou une alvéole -> ValidationError
      expect(() =>
        creerPlanSemis(handle.db, {
          varieteId: ctx.varRadis18j.id,
          datePrevue: "2026-03-15",
          mode: "direct",
          emplacementCibleId: ctx.godetsT1[0]!.id,
          quantite: 40,
        }),
      ).toThrow(ValidationError);

      expect(() =>
        creerPlanSemis(handle.db, {
          varieteId: ctx.varRadis18j.id,
          datePrevue: "2026-03-15",
          mode: "direct",
          emplacementCibleId: ctx.alveolesP1[0]!.id,
          quantite: 40,
        }),
      ).toThrow(ValidationError);

      // Dates cibles incohérentes -> refusé
      expect(() =>
        creerPlanSemis(handle.db, {
          varieteId: ctx.varBatavia.id,
          datePrevue: "2026-03-10",
          mode: "plateau",
          plateauCibleId: ctx.plateau1.id,
          quantite: 8,
          dateCibleGermination: "2026-03-05",
        }),
      ).toThrow();

      // Créations valides : plateau, direct zone de bac, direct seau
      const planPlateau = creerPlanSemis(handle.db, {
        varieteId: ctx.varBatavia.id,
        datePrevue: "2026-03-10",
        mode: "plateau",
        plateauCibleId: ctx.plateau1.id,
        quantite: 12,
        dateCibleGermination: "2026-03-16",
        dateCibleRecolte: "2026-05-01",
      });
      expect(planPlateau.statut).toBe("planifié");
      expect(planPlateau.plateauCibleId).toBe(ctx.plateau1.id);
      expect(planPlateau.plateauCibleNumero).toBe("P1");
      expect(planPlateau.emplacementCibleId).toBeNull();
      expect(planPlateau.varieteNom).toBe("Batavia");
      expect(planPlateau.cultureNom).toBe("Laitue");

      const planDirectZone = creerPlanSemis(handle.db, {
        varieteId: ctx.varRadis18j.id,
        datePrevue: "2026-03-05",
        mode: "direct",
        emplacementCibleId: ctx.zoneB1.id,
        quantite: 50,
        dateCibleGermination: "2026-03-10",
        dateCibleRecolte: "2026-03-28",
      });
      expect(planDirectZone.plateauCibleId).toBeNull();
      expect(planDirectZone.emplacementCibleId).toBe(ctx.zoneB1.id);
      expect(planDirectZone.emplacementCible?.libelle).toContain("B1");

      const planDirectSeau = creerPlanSemis(handle.db, {
        varieteId: ctx.varRadis18j.id,
        datePrevue: "2026-04-01",
        mode: "direct",
        emplacementCibleId: ctx.seauT1.id,
        quantite: 20,
      });
      expect(planDirectSeau.emplacementCible?.type).toBe("seau");

      // Modification : bascule plateau -> direct (efface plateauCibleId)
      const modifie = modifierPlanSemis(handle.db, planPlateau.id, {
        mode: "direct",
        emplacementCibleId: ctx.zoneB1.id,
        quantite: 18,
      });
      expect(modifie.mode).toBe("direct");
      expect(modifie.plateauCibleId).toBeNull();
      expect(modifie.emplacementCibleId).toBe(ctx.zoneB1.id);
      expect(modifie.quantite).toBe(18);

      // Re-bascule direct -> plateau
      const restaure = modifierPlanSemis(handle.db, planPlateau.id, {
        mode: "plateau",
        plateauCibleId: ctx.plateau2.id,
      });
      expect(restaure.mode).toBe("plateau");
      expect(restaure.plateauCibleId).toBe(ctx.plateau2.id);
      expect(restaure.emplacementCibleId).toBeNull();

      // F-PA-05 : Consultation triée par datePrevue et filtrable
      const tous = consulterCalendrierSemis(handle.db);
      expect(tous.map((p) => p.datePrevue)).toEqual([
        "2026-03-05",
        "2026-03-10",
        "2026-04-01",
      ]);

      const marsSeulement = consulterCalendrierSemis(handle.db, {
        dateDebut: "2026-03-01",
        dateFin: "2026-03-31",
      });
      expect(marsSeulement).toHaveLength(2);

      const modeDirect = consulterCalendrierSemis(handle.db, {
        mode: "direct",
        varieteId: ctx.varRadis18j.id,
      });
      expect(modeDirect).toHaveLength(2);

      // F-PA-07 : Transitions de statut planifié -> réalisé | annulé
      const realise = changerStatutPlanSemis(handle.db, planDirectZone.id, {
        statut: "réalisé",
      });
      expect(realise.statut).toBe("réalisé");

      const annule = changerStatutPlanSemis(handle.db, planDirectSeau.id, {
        statut: "annulé",
      });
      expect(annule.statut).toBe("annulé");

      // Transitions interdites
      expect(() =>
        changerStatutPlanSemis(handle.db, planDirectZone.id, {
          statut: "annulé",
        }),
      ).toThrow(InvalidTransitionError);
      expect(() =>
        changerStatutPlanSemis(handle.db, planDirectSeau.id, {
          statut: "réalisé",
        }),
      ).toThrow(InvalidTransitionError);
      expect(() =>
        changerStatutPlanSemis(handle.db, planPlateau.id, {
          statut: "planifié",
        }),
      ).toThrow(InvalidTransitionError);

      // Filtre statut
      const filtresRealises = consulterCalendrierSemis(handle.db, {
        statut: "réalisé",
      });
      expect(filtresRealises.map((p) => p.id)).toEqual([planDirectZone.id]);

      // Suppression
      supprimerPlanSemis(handle.db, planDirectSeau.id);
      expect(() => obtenirPlanSemis(handle.db, planDirectSeau.id)).toThrow(
        NotFoundError,
      );
    });
  });

  describe("F-PA-02, F-PA-04, F-PA-08, F-PA-09, F-PA-10 — Plan d'occupation", () => {
    it("gère le cycle complet : instructions, ajustements avant validation, blocage après validation, rejet et prolongation", () => {
      const ctx = creerContexteTest(handle.db);

      // F-PA-02 : dateDebut > dateFin refusé
      expect(() =>
        creerPlanOccupation(handle.db, {
          dateCreation: "2026-02-01",
          instructions: [
            {
              varieteId: ctx.varBatavia.id,
              quantiteCible: 4,
              dateDebut: "2026-06-01",
              dateFin: "2026-05-01",
            },
          ],
        }),
      ).toThrow();

      // F-PA-02 : emplacementImposeId de type alvéole refusé
      expect(() =>
        creerPlanOccupation(handle.db, {
          dateCreation: "2026-02-01",
          instructions: [
            {
              varieteId: ctx.varBatavia.id,
              emplacementImposeId: ctx.alveolesP1[0]!.id,
              quantiteCible: 1,
              dateDebut: "2026-03-01",
              dateFin: "2026-06-01",
            },
          ],
        }),
      ).toThrow(ValidationError);

      // F-PA-02 : création valide
      const plan = creerPlanOccupation(handle.db, {
        dateCreation: "2026-02-01",
        instructionsTexte: "Privilégier les laitues au printemps dans T1",
        instructions: [
          {
            varieteId: ctx.varBatavia.id,
            emplacementImposeId: ctx.godetsT1[0]!.id,
            quantiteCible: 3,
            dateDebut: "2026-03-01",
            dateFin: "2026-06-15",
          },
          {
            varieteId: ctx.varCoeurBoeuf.id,
            emplacementImposeId: ctx.seauT1.id,
            quantiteCible: 1,
            dateDebut: "2026-05-01",
            dateFin: "2026-10-15",
          },
        ],
      });

      expect(plan.statutValidation).toBe("en attente");
      expect(plan.dateValidation).toBeNull();
      expect(plan.instructions).toHaveLength(2);
      expect(plan.instructions[0]?.emplacementImpose?.libelle).toBe("T1 · G1");
      expect(plan.affectations).toHaveLength(0);

      // Modification des instructions tant que en attente
      const planMajInstr = modifierInstructionsOccupation(handle.db, plan.id, {
        instructionsTexte: "Laitues T1 + Tomates dans le seau S1",
      });
      expect(planMajInstr.instructionsTexte).toBe(
        "Laitues T1 + Tomates dans le seau S1",
      );

      // F-PA-08 : création d'affectations tant que en attente
      const resAff1 = ajusterAffectationsPlan(handle.db, plan.id, {
        action: "creer",
        varieteId: ctx.varBatavia.id,
        emplacementId: ctx.godetsT1[0]!.id,
        dateDebut: "2026-03-01",
        dateFin: "2026-06-15",
        justification: "Contrainte imposée par l'utilisateur",
      });
      expect(resAff1.affectation.varieteNom).toBe("Batavia");
      expect(resAff1.affectation.cultureNom).toBe("Laitue");
      expect(resAff1.affectation.emplacementLibelle).toBe("T1 · G1");

      // Chevauchement sur le même godet -> CapacityError
      expect(() =>
        ajusterAffectationsPlan(handle.db, plan.id, {
          action: "creer",
          varieteId: ctx.varCoeurBoeuf.id,
          emplacementId: ctx.godetsT1[0]!.id,
          dateDebut: "2026-06-01",
          dateFin: "2026-09-30",
        }),
      ).toThrow(CapacityError);

      // Succession non chevauchante sur le même godet -> autorisée
      const resAffSucc = ajusterAffectationsPlan(handle.db, plan.id, {
        action: "creer",
        varieteId: ctx.varCoeurBoeuf.id,
        emplacementId: ctx.godetsT1[0]!.id,
        dateDebut: "2026-07-01",
        dateFin: "2026-10-01",
      });

      const resAffTemp = ajusterAffectationsPlan(handle.db, plan.id, {
        action: "creer",
        varieteId: ctx.varRadis18j.id,
        emplacementId: ctx.zoneB1.id,
        dateDebut: "2026-03-10",
        dateFin: "2026-04-20",
      });

      // Modification manuelle d'une affectation tant que en attente
      const resAffModif = ajusterAffectationsPlan(handle.db, plan.id, {
        action: "modifier",
        affectationId: resAffTemp.affectation.id,
        dateFin: "2026-04-30",
        justification: "Ajustement manuel de 10 jours",
      });
      expect(resAffModif.affectation.dateFin).toBe("2026-04-30");

      // Suppression d'une affectation tant que en attente
      const resAffSuppr = ajusterAffectationsPlan(handle.db, plan.id, {
        action: "supprimer",
        affectationId: resAffTemp.affectation.id,
      });
      expect(resAffSuppr.plan.affectations).toHaveLength(2);

      // F-PA-04 : validation sans dateValidation -> rejeté
      expect(() =>
        validerOuRejeterPlanOccupation(handle.db, plan.id, {
          statutValidation: "validé",
          dateValidation: "",
        }),
      ).toThrow();

      // F-PA-04 : validation valide
      const planValide = validerOuRejeterPlanOccupation(handle.db, plan.id, {
        statutValidation: "validé",
        dateValidation: "2026-02-10",
      });
      expect(planValide.statutValidation).toBe("validé");
      expect(planValide.dateValidation).toBe("2026-02-10");

      // Re-validation ou rejet après validation -> InvalidTransitionError
      expect(() =>
        validerOuRejeterPlanOccupation(handle.db, plan.id, {
          statutValidation: "rejeté",
          dateValidation: "2026-02-12",
        }),
      ).toThrow(InvalidTransitionError);

      // F-PA-08 : blocage STRICT création / modification / suppression après validation
      expect(() =>
        ajusterAffectationsPlan(handle.db, plan.id, {
          action: "creer",
          varieteId: ctx.varRadis18j.id,
          emplacementId: ctx.zoneB1.id,
          dateDebut: "2026-04-01",
          dateFin: "2026-05-01",
        }),
      ).toThrow(ConflictError);

      expect(() =>
        ajusterAffectationsPlan(handle.db, plan.id, {
          action: "modifier",
          affectationId: resAff1.affectation.id,
          dateFin: "2026-06-20",
        }),
      ).toThrow(ConflictError);

      expect(() =>
        ajusterAffectationsPlan(handle.db, plan.id, {
          action: "supprimer",
          affectationId: resAff1.affectation.id,
        }),
      ).toThrow(ConflictError);

      // Modification des instructions également bloquée après validation
      expect(() =>
        modifierInstructionsOccupation(handle.db, plan.id, {
          instructionsTexte: "Tentative après validation",
        }),
      ).toThrow(ConflictError);

      // F-PA-10 : prolongation refusée si nouvelleDateFin <= dateFin actuelle
      expect(() =>
        prolongerOccupationProductionGraines(handle.db, {
          emplacementId: ctx.godetsT1[0]!.id,
          affectationId: resAff1.affectation.id,
          nouvelleDateFin: "2026-06-15",
        }),
      ).toThrow(ValidationError);

      expect(() =>
        prolongerOccupationProductionGraines(handle.db, {
          emplacementId: ctx.godetsT1[0]!.id,
          affectationId: resAff1.affectation.id,
          nouvelleDateFin: "2026-06-01",
        }),
      ).toThrow(ValidationError);

      // F-PA-10 : prolongation valide sur plan validé + détection du conflit successeur
      const prolongee = prolongerOccupationProductionGraines(handle.db, {
        emplacementId: ctx.godetsT1[0]!.id,
        affectationId: resAff1.affectation.id,
        nouvelleDateFin: "2026-07-20",
      });
      expect(prolongee.ancienneDateFin).toBe("2026-06-15");
      expect(prolongee.nouvelleDateFin).toBe("2026-07-20");
      expect(prolongee.affectation.dateFin).toBe("2026-07-20");
      expect(prolongee.conflitsSuccesseurs.map((c) => c.id)).toEqual([
        resAffSucc.affectation.id,
      ]);

      // F-PA-10 : prolongation via résolution automatique du dernier plan validé (sans planOccupationId ni affectationId)
      const prolongeeAuto = prolongerOccupationProductionGraines(handle.db, {
        emplacementId: ctx.godetsT1[0]!.id,
        varieteId: ctx.varCoeurBoeuf.id,
        nouvelleDateFin: "2026-10-31",
      });
      expect(prolongeeAuto.planOccupationId).toBe(plan.id);
      expect(prolongeeAuto.affectation.id).toBe(resAffSucc.affectation.id);
      expect(prolongeeAuto.affectation.dateFin).toBe("2026-10-31");

      // Plan rejeté : F-PA-08 également bloqué et F-PA-09 filtre par statutValidation
      const planRejete = creerPlanOccupation(handle.db, {
        dateCreation: "2026-02-15",
        instructionsTexte: "Plan alternatif",
      });
      validerOuRejeterPlanOccupation(handle.db, planRejete.id, {
        statutValidation: "rejeté",
        dateValidation: "2026-02-16",
      });

      expect(() =>
        ajusterAffectationsPlan(handle.db, planRejete.id, {
          action: "creer",
          varieteId: ctx.varBatavia.id,
          emplacementId: ctx.godetsT1[1]!.id,
          dateDebut: "2026-03-01",
          dateFin: "2026-05-01",
        }),
      ).toThrow(ConflictError);

      expect(() =>
        prolongerOccupationProductionGraines(handle.db, {
          emplacementId: ctx.godetsT1[0]!.id,
          planOccupationId: planRejete.id,
          nouvelleDateFin: "2026-11-30",
        }),
      ).toThrow(ConflictError);

      // F-PA-09 : lister & obtenir
      const plansValides = listerPlansOccupation(handle.db, {
        statutValidation: "validé",
      });
      expect(plansValides).toHaveLength(1);
      expect(plansValides[0]?.id).toBe(plan.id);

      const detail = obtenirPlanOccupation(handle.db, plan.id);
      expect(detail.affectations).toHaveLength(2);
      expect(detail.affectations[0]?.emplacement.tourNumero).toBe("T1");
    });
  });

  describe("F-PA-06 — Succession de cultures (vue dérivée)", () => {
    it("reconstruit l'enchaînement chronologique par emplacement depuis plant, mouvement et groupe_plants", () => {
      const ctx = creerContexteTest(handle.db);
      const g1 = ctx.godetsT1[0]!;
      const g2 = ctx.godetsT1[1]!;

      // 1) Laitue semée sur P1 -> germée -> repiquée dans T1·G1 le 2026-03-15 -> arrachée le 2026-06-10
      const semisLaitue = enregistrerSemisPlateau(handle.db, {
        varieteId: ctx.varBatavia.id,
        lotGrainesId: ctx.lotBatavia.id,
        dateSemis: "2026-03-01",
        alveoleIds: [ctx.alveolesP1[0]!.id],
        nombreGrainesParPlug: 2,
      });
      const pLaitue = semisLaitue.plants[0]!;
      enregistrerGerminationPlant(handle.db, pLaitue.id, {
        date: "2026-03-06",
      });
      enregistrerRepiquage(handle.db, pLaitue.id, {
        emplacementDestinationId: g1.id,
        date: "2026-03-15",
      });
      enregistrerArrachagePlant(handle.db, pLaitue.id, {
        date: "2026-06-10",
      });

      // 2) Tomate achetée le 2026-06-20 placée dans T1·G1 (en cours)
      enregistrerAchatPlants(handle.db, {
        varieteId: ctx.varCoeurBoeuf.id,
        fournisseurId: ctx.fourn.id,
        dateAchat: "2026-06-20",
        emplacementIds: [g1.id],
      });

      // 3) Plant déplacé de T1·G2 vers seau T1 (vérifie l'historique via mouvement entre 2 emplacements cultivables)
      const achatMove = enregistrerAchatPlants(handle.db, {
        varieteId: ctx.varBatavia.id,
        fournisseurId: ctx.fourn.id,
        dateAchat: "2026-04-01",
        emplacementIds: [g2.id],
      });
      enregistrerRepiquage(handle.db, achatMove.plants[0]!.id, {
        emplacementDestinationId: ctx.seauT1.id,
        date: "2026-05-01",
      });

      // 4) Semis direct dans B1 · Zone Nord : Radis mars-avril (arraché) puis Batavia mai (en cours)
      const gRadis = enregistrerSemisDirect(handle.db, {
        varieteId: ctx.varRadis18j.id,
        lotGrainesId: ctx.lotRadis.id,
        emplacementId: ctx.zoneB1.id,
        nombreGraines: 30,
        dateSemis: "2026-03-05",
      });
      enregistrerArrachageGroupe(handle.db, gRadis.groupe.id, {
        date: "2026-04-15",
      });
      enregistrerSemisDirect(handle.db, {
        varieteId: ctx.varBatavia.id,
        lotGrainesId: ctx.lotBatavia.id,
        emplacementId: ctx.zoneB1.id,
        nombreGraines: 20,
        dateSemis: "2026-05-10",
      });

      const successionsNonVides = consulterSuccessionCultures(handle.db, {
        inclureVides: false,
      });

      // Vérifie qu'aucune alvéole n'apparaît
      expect(
        successionsNonVides.every((s) => s.emplacement.type !== "alvéole"),
      ).toBe(true);

      const succG1 = successionsNonVides.find(
        (s) => s.emplacement.id === g1.id,
      );
      expect(succG1).toBeDefined();
      expect(succG1!.nombreCultures).toBe(2);
      expect(succG1!.etapes.map((e) => e.varieteNom)).toEqual([
        "Batavia",
        "Cœur de Bœuf",
      ]);
      expect(succG1!.etapes[0]?.dateDebut).toBe("2026-03-15");
      expect(succG1!.etapes[0]?.dateFin).toBe("2026-06-10");
      expect(succG1!.etapes[0]?.enCours).toBe(false);
      expect(succG1!.etapes[1]?.dateDebut).toBe("2026-06-20");
      expect(succG1!.etapes[1]?.dateFin).toBeNull();
      expect(succG1!.etapes[1]?.enCours).toBe(true);
      expect(succG1!.enchainement).toContain("Laitue — Batavia");
      expect(succG1!.enchainement).toContain("→");
      expect(succG1!.enchainement).toContain("Tomate — Cœur de Bœuf");

      // G2 doit contenir le segment avant déplacement (2026-04-01 -> 2026-05-01)
      const succG2 = successionsNonVides.find(
        (s) => s.emplacement.id === g2.id,
      );
      expect(succG2?.etapes).toHaveLength(1);
      expect(succG2?.etapes[0]?.dateDebut).toBe("2026-04-01");
      expect(succG2?.etapes[0]?.dateFin).toBe("2026-05-01");
      expect(succG2?.etapes[0]?.enCours).toBe(false);

      // Seau T1 doit contenir le segment après déplacement (2026-05-01 -> en cours)
      const succSeau = successionsNonVides.find(
        (s) => s.emplacement.id === ctx.seauT1.id,
      );
      expect(succSeau?.etapes).toHaveLength(1);
      expect(succSeau?.etapes[0]?.dateDebut).toBe("2026-05-01");
      expect(succSeau?.etapes[0]?.enCours).toBe(true);

      // Zone B1 doit contenir les 2 groupes de semis direct dans l'ordre chronologique
      const succB1 = consulterSuccessionCultures(handle.db, {
        bacId: ctx.bac1.id,
      });
      expect(succB1).toHaveLength(1);
      expect(succB1[0]!.etapes.map((e) => e.source)).toEqual([
        "groupe",
        "groupe",
      ]);
      expect(succB1[0]!.etapes.map((e) => e.varieteNom)).toEqual([
        "18 jours",
        "Batavia",
      ]);
    });
  });

  describe("F-PA-11 — Suivi des écarts planifié / réel", () => {
    it("compare les plans de semis et les affectations du dernier plan validé aux plants, groupes et récoltes réels", () => {
      const ctx = creerContexteTest(handle.db);
      const g1 = ctx.godetsT1[0]!;
      const g2 = ctx.godetsT1[1]!;
      const g3 = ctx.godetsT1[2]!;

      // --- Partie 1 : Plans de semis ---
      const psPlateau = creerPlanSemis(handle.db, {
        varieteId: ctx.varBatavia.id,
        datePrevue: "2026-03-10",
        mode: "plateau",
        plateauCibleId: ctx.plateau1.id,
        quantite: 4,
        dateCibleGermination: "2026-03-16",
        dateCibleRecolte: "2026-05-01",
      });
      changerStatutPlanSemis(handle.db, psPlateau.id, { statut: "réalisé" });

      const psDirect = creerPlanSemis(handle.db, {
        varieteId: ctx.varRadis18j.id,
        datePrevue: "2026-03-20",
        mode: "direct",
        emplacementCibleId: ctx.zoneB1.id,
        quantite: 50,
        dateCibleGermination: "2026-03-25",
        dateCibleRecolte: "2026-04-12",
      });
      changerStatutPlanSemis(handle.db, psDirect.id, { statut: "réalisé" });

      // Semis réel plateau : 3 jours de retard (2026-03-13), 3 plants au lieu de 4, sur P1
      const semisReelPlateau = enregistrerSemisPlateau(handle.db, {
        varieteId: ctx.varBatavia.id,
        lotGrainesId: ctx.lotBatavia.id,
        dateSemis: "2026-03-13",
        alveoleIds: [
          ctx.alveolesP1[0]!.id,
          ctx.alveolesP1[1]!.id,
          ctx.alveolesP1[2]!.id,
        ],
        nombreGrainesParPlug: 2,
      });
      const p0 = semisReelPlateau.plants[0]!;
      enregistrerGerminationPlant(handle.db, p0.id, { date: "2026-03-18" }); // +2j
      enregistrerRepiquage(handle.db, p0.id, {
        emplacementDestinationId: g1.id,
        date: "2026-04-02",
      });
      changerEtatPlant(handle.db, p0.id, {
        nouvelEtat: "récoltable",
        date: "2026-04-28",
      });
      enregistrerRecolte(handle.db, {
        plantId: p0.id,
        date: "2026-05-05", // +4j vs cible 2026-05-01
        quantite: 2,
        type: "successive",
      });

      // Semis réel direct : 2 jours d'avance (2026-03-18), 60 graines au lieu de 50
      const semisReelDirect = enregistrerSemisDirect(handle.db, {
        varieteId: ctx.varRadis18j.id,
        lotGrainesId: ctx.lotRadis.id,
        emplacementId: ctx.zoneB1.id,
        nombreGraines: 60,
        dateSemis: "2026-03-18",
      });
      enregistrerGerminationGroupe(handle.db, semisReelDirect.groupe.id, {
        date: "2026-03-23",
      }); // -2j
      changerEtatGroupe(handle.db, semisReelDirect.groupe.id, {
        nouvelEtat: "récoltable",
        date: "2026-04-08",
      });
      enregistrerRecolte(handle.db, {
        groupeId: semisReelDirect.groupe.id,
        date: "2026-04-10",
        quantite: 350,
        type: "unique",
      });

      // --- Partie 2 : Plan d'occupation validé vs réel ---
      const planOcc = creerPlanOccupation(handle.db, {
        dateCreation: "2026-02-20",
      });
      // G1 : prévu Batavia du 2026-04-01 au 2026-06-30 -> CONFORME (p0 repiqué le 2026-04-02 + récolté 2 pièces)
      ajusterAffectationsPlan(handle.db, planOcc.id, {
        action: "creer",
        varieteId: ctx.varBatavia.id,
        emplacementId: g1.id,
        dateDebut: "2026-04-01",
        dateFin: "2026-06-30",
      });
      // G2 : prévu Batavia du 2026-04-01 au 2026-06-30 -> VARIÉTÉ DIFFÉRENTE (Tomate plantée dans G2)
      ajusterAffectationsPlan(handle.db, planOcc.id, {
        action: "creer",
        varieteId: ctx.varBatavia.id,
        emplacementId: g2.id,
        dateDebut: "2026-04-01",
        dateFin: "2026-06-30",
      });
      // G3 : prévu Cœur de Bœuf du 2026-04-01 au 2026-06-30 -> NON OCCUPÉ
      ajusterAffectationsPlan(handle.db, planOcc.id, {
        action: "creer",
        varieteId: ctx.varCoeurBoeuf.id,
        emplacementId: g3.id,
        dateDebut: "2026-04-01",
        dateFin: "2026-06-30",
      });

      validerOuRejeterPlanOccupation(handle.db, planOcc.id, {
        statutValidation: "validé",
        dateValidation: "2026-02-25",
      });

      // Occuper G2 avec Cœur de Bœuf (variété différente de Batavia prévue)
      enregistrerAchatPlants(handle.db, {
        varieteId: ctx.varCoeurBoeuf.id,
        fournisseurId: ctx.fourn.id,
        dateAchat: "2026-04-05",
        emplacementIds: [g2.id],
      });

      const rapport = suivreEcartsPlanifieReel(handle.db);

      // Vérifications Partie 1 (Plans de semis)
      expect(rapport.ecartsSemis).toHaveLength(2);
      const ecPlateau = rapport.ecartsSemis.find(
        (e) => e.planSemisId === psPlateau.id,
      )!;
      expect(ecPlateau.dateReelle).toBe("2026-03-13");
      expect(ecPlateau.ecartJoursSemis).toBe(3);
      expect(ecPlateau.quantitePrevue).toBe(4);
      expect(ecPlateau.quantiteReelle).toBe(3);
      expect(ecPlateau.ecartQuantite).toBe(-1);
      expect(ecPlateau.cibleConforme).toBe(true);
      expect(ecPlateau.dateReelleGermination).toBe("2026-03-18");
      expect(ecPlateau.ecartJoursGermination).toBe(2);
      expect(ecPlateau.dateReelleRecolte).toBe("2026-05-05");
      expect(ecPlateau.ecartJoursRecolte).toBe(4);

      const ecDirect = rapport.ecartsSemis.find(
        (e) => e.planSemisId === psDirect.id,
      )!;
      expect(ecDirect.dateReelle).toBe("2026-03-18");
      expect(ecDirect.ecartJoursSemis).toBe(-2);
      expect(ecDirect.quantiteReelle).toBe(60);
      expect(ecDirect.ecartQuantite).toBe(10);
      expect(ecDirect.cibleConforme).toBe(true);
      expect(ecDirect.ecartJoursGermination).toBe(-2);
      expect(ecDirect.ecartJoursRecolte).toBe(-2);

      // Vérifications Partie 2 (Plan d'occupation validé vs réel + récoltes)
      expect(rapport.planOccupationReference?.id).toBe(planOcc.id);
      expect(rapport.ecartsOccupation).toHaveLength(3);

      const ecG1 = rapport.ecartsOccupation.find(
        (e) => e.emplacement.id === g1.id,
      )!;
      expect(ecG1.statutConformite).toBe("conforme");
      expect(ecG1.varieteConforme).toBe(true);
      expect(ecG1.dateDebutReelle).toBe("2026-04-02");
      expect(ecG1.ecartJoursDebut).toBe(1);
      expect(ecG1.recoltes.nombreRecoltes).toBe(1);
      expect(ecG1.recoltes.quantiteTotale).toBe(2);
      expect(ecG1.recoltes.uniteRecolte).toBe("pièce");
      expect(ecG1.recoltes.premiereDate).toBe("2026-05-05");

      const ecG2 = rapport.ecartsOccupation.find(
        (e) => e.emplacement.id === g2.id,
      )!;
      expect(ecG2.statutConformite).toBe("variete_differente");
      expect(ecG2.occupe).toBe(true);
      expect(ecG2.varieteConforme).toBe(false);

      const ecG3 = rapport.ecartsOccupation.find(
        (e) => e.emplacement.id === g3.id,
      )!;
      expect(ecG3.statutConformite).toBe("non_occupe");
      expect(ecG3.occupe).toBe(false);
      expect(ecG3.recoltes.nombreRecoltes).toBe(0);

      // Synthèse globale
      expect(rapport.synthese.totalPlansSemis).toBe(2);
      expect(rapport.synthese.plansSemisRealises).toBe(2);
      expect(rapport.synthese.plansSemisAvecReel).toBe(2);
      expect(rapport.synthese.ecartMoyenJoursSemis).toBe(0.5);
      expect(rapport.synthese.totalAffectations).toBe(3);
      expect(rapport.synthese.affectationsConformes).toBe(1);
      expect(rapport.synthese.affectationsVarieteDifferente).toBe(1);
      expect(rapport.synthese.affectationsNonOccupees).toBe(1);
      expect(rapport.synthese.totalRecoltesEnregistrees).toBe(1);
    });
  });
});
