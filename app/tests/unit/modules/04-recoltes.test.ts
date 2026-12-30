import { describe, expect, it } from "vitest";
import { ZodError } from "zod";
import { createTestDb } from "@/db";
import { culture, fournisseur, lotGraines, variete } from "@/db/schema";
import {
  creerBac,
  creerTour,
  creerZoneBac,
  verifierCapaciteEmplacement,
} from "@/modules/emplacements";
import {
  changerEtatGroupe,
  changerEtatPlant,
  enregistrerAchatPlants,
  enregistrerGerminationGroupe,
  enregistrerSemisDirect,
  obtenirGroupe,
  obtenirPlant,
} from "@/modules/plants";
import {
  creerMotifGaspillage,
  enregistrerGaspillage,
  enregistrerRecolte,
  listerGaspillages,
  listerMotifsGaspillage,
  listerRecoltes,
  modifierMotifGaspillage,
  obtenirMotifGaspillage,
  supprimerMotifGaspillage,
} from "@/modules/recoltes";
import { creerCampagne, listerJournal } from "@/modules/tracabilite";
import {
  ConflictError,
  InvalidTransitionError,
  NotFoundError,
  ValidationError,
} from "@/shared/errors";

function creerContexteRecoltes(db: ReturnType<typeof createTestDb>["db"]) {
  const cultTomate = db
    .insert(culture)
    .values({ nom: "Tomate", uniteRecolte: "g" })
    .returning()
    .get();
  const cultLaitue = db
    .insert(culture)
    .values({ nom: "Laitue", uniteRecolte: "pièce" })
    .returning()
    .get();

  const varTomate = db
    .insert(variete)
    .values({ nom: "Cerise Sweet 100", cultureId: cultTomate.id })
    .returning()
    .get();
  const varLaitue = db
    .insert(variete)
    .values({ nom: "Batavia Blonde", cultureId: cultLaitue.id })
    .returning()
    .get();

  const fourn = db
    .insert(fournisseur)
    .values({ nom: "Pépinière Locale" })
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
      quantiteInitiale: 150,
      unite: "graines",
    })
    .returning()
    .get();

  const { godets, seau } = creerTour(db, { numero: "T1" });
  const bac = creerBac(db, { numero: "B1" });
  const zone = creerZoneBac(db, { bacId: bac.id, nom: "Zone Ouest" });

  // Plant récoltable en godet 1 (Laitue) et en seau (Tomate)
  const achatLaitue = enregistrerAchatPlants(db, {
    varieteId: varLaitue.id,
    fournisseurId: fourn.id,
    dateAchat: "2026-04-01",
    emplacementIds: [godets[0]!.id],
  });
  const plantLaitue = achatLaitue.plants[0]!;
  changerEtatPlant(db, plantLaitue.id, {
    nouvelEtat: "récoltable",
    date: "2026-05-01",
  });

  const achatTomate = enregistrerAchatPlants(db, {
    varieteId: varTomate.id,
    fournisseurId: fourn.id,
    dateAchat: "2026-04-01",
    emplacementIds: [seau.id],
  });
  const plantTomate = achatTomate.plants[0]!;
  changerEtatPlant(db, plantTomate.id, {
    nouvelEtat: "récoltable",
    date: "2026-06-01",
  });

  // Groupe de plants récoltable en zone de bac
  const semisGroupe = enregistrerSemisDirect(db, {
    varieteId: varLaitue.id,
    lotGrainesId: lotLaitue.id,
    emplacementId: zone.id,
    nombreGraines: 40,
    dateSemis: "2026-04-05",
  });
  enregistrerGerminationGroupe(db, semisGroupe.groupe.id, {
    date: "2026-04-12",
  });
  changerEtatGroupe(db, semisGroupe.groupe.id, {
    nouvelEtat: "récoltable",
    date: "2026-05-10",
  });

  return {
    cultTomate,
    cultLaitue,
    varTomate,
    varLaitue,
    plantLaitue,
    plantTomate,
    groupeLaitue: semisGroupe.groupe,
    godet1: godets[0]!,
    seau,
    zone,
  };
}

describe("Domaine 4 — Récoltes & Post-récolte (F-RE-01..04)", () => {
  describe("F-RE-01 — Enregistrer une récolte", () => {
    it("impose le XOR strict entre plantId et groupeId", () => {
      const { db, close } = createTestDb();
      try {
        const ctx = creerContexteRecoltes(db);

        // Ni plantId ni groupeId -> ZodError
        expect(() =>
          enregistrerRecolte(db, {
            date: "2026-06-15",
            quantite: 150,
            type: "successive",
          }),
        ).toThrow(ZodError);

        // Les deux fournis -> ZodError
        expect(() =>
          enregistrerRecolte(db, {
            plantId: ctx.plantTomate.id,
            groupeId: ctx.groupeLaitue.id,
            date: "2026-06-15",
            quantite: 150,
            type: "successive",
          }),
        ).toThrow(ZodError);
      } finally {
        close();
      }
    });

    it("enregistre plusieurs récoltes successives en laissant le plant récoltable et retourne l'unité de la culture", () => {
      const { db, close } = createTestDb();
      try {
        const ctx = creerContexteRecoltes(db);

        const r1 = enregistrerRecolte(db, {
          plantId: ctx.plantTomate.id,
          date: "2026-06-15",
          quantite: 250,
          type: "successive",
        });

        expect(r1.uniteRecolte).toBe("g");
        expect(r1.cibleEtatApres).toBe("récoltable");
        expect(r1.arrachage).toBeNull();
        expect(obtenirPlant(db, ctx.plantTomate.id).etat).toBe("récoltable");

        const r2 = enregistrerRecolte(db, {
          plantId: ctx.plantTomate.id,
          date: "2026-06-22",
          quantite: 320,
          type: "successive",
        });
        expect(r2.recolte.quantite).toBe(320);
        expect(obtenirPlant(db, ctx.plantTomate.id).etat).toBe("récoltable");

        expect(listerJournal(db, { typeOperation: "récolte" }).total).toBe(2);
      } finally {
        close();
      }
    });

    it("enregistre une récolte finale avec arracherApres=true dans la même transaction (plant et groupe) et interdit toute récolte ultérieure", () => {
      const { db, close } = createTestDb();
      try {
        const ctx = creerContexteRecoltes(db);

        // Récolte finale sur plant en godet 1
        const rPlant = enregistrerRecolte(db, {
          plantId: ctx.plantLaitue.id,
          date: "2026-05-20",
          quantite: 1,
          type: "unique",
          arracherApres: true,
        });

        expect(rPlant.uniteRecolte).toBe("pièce");
        expect(rPlant.cibleEtatApres).toBe("arraché");
        expect(rPlant.arrachage).not.toBeNull();

        const plantApres = obtenirPlant(db, ctx.plantLaitue.id);
        expect(plantApres.etat).toBe("arraché");
        expect(plantApres.dateArrachage).toBe("2026-05-20");

        // Godet 1 libéré automatiquement
        expect(verifierCapaciteEmplacement(db, ctx.godet1.id, 1).disponible).toBe(
          true,
        );

        // Récolte sur plant déjà arraché -> InvalidTransitionError
        expect(() =>
          enregistrerRecolte(db, {
            plantId: ctx.plantLaitue.id,
            date: "2026-05-21",
            quantite: 1,
            type: "unique",
          }),
        ).toThrow(InvalidTransitionError);

        // Récolte finale sur groupe de plants
        const rGroupe = enregistrerRecolte(db, {
          groupeId: ctx.groupeLaitue.id,
          date: "2026-05-25",
          quantite: 6,
          type: "unique",
          arracherApres: true,
        });

        expect(rGroupe.uniteRecolte).toBe("pièce");
        expect(rGroupe.cibleEtatApres).toBe("arraché");
        expect(obtenirGroupe(db, ctx.groupeLaitue.id).etat).toBe("arraché");

        expect(() =>
          enregistrerRecolte(db, {
            groupeId: ctx.groupeLaitue.id,
            date: "2026-05-26",
            quantite: 2,
            type: "unique",
          }),
        ).toThrow(InvalidTransitionError);

        // Journal : 2 récoltes + 2 arrachages
        expect(listerJournal(db, { typeOperation: "récolte" }).total).toBe(2);
        expect(listerJournal(db, { typeOperation: "arrachage" }).total).toBe(2);
      } finally {
        close();
      }
    });
  });

  describe("F-RE-02, F-RE-03 & F-RE-04 — Motifs de gaspillage, Gaspillages & Consultations filtrables", () => {
    it("gère le CRUD Motif de gaspillage (unicité et protection FK)", () => {
      const { db, close } = createTestDb();
      try {
        const ctx = creerContexteRecoltes(db);

        const m1 = creerMotifGaspillage(db, { nom: "Pourriture" });
        const m2 = creerMotifGaspillage(db, { nom: "Montée en graines" });

        expect(() => creerMotifGaspillage(db, { nom: "Pourriture" })).toThrow(
          ConflictError,
        );

        const m2Mod = modifierMotifGaspillage(db, m2.id, {
          nom: "Montaison précoce",
        });
        expect(m2Mod.nom).toBe("Montaison précoce");
        expect(obtenirMotifGaspillage(db, m2.id).nom).toBe("Montaison précoce");
        expect(listerMotifsGaspillage(db)).toHaveLength(2);

        // Utilisation de m1 dans un gaspillage -> suppression refusée (ConflictError)
        enregistrerGaspillage(db, {
          date: "2026-06-18",
          varieteId: ctx.varTomate.id,
          quantite: 80,
          motifId: m1.id,
          plantId: ctx.plantTomate.id,
        });

        expect(() => supprimerMotifGaspillage(db, m1.id)).toThrow(
          ConflictError,
        );

        // m2 non utilisé -> supprimable
        supprimerMotifGaspillage(db, m2.id);
        expect(listerMotifsGaspillage(db)).toHaveLength(1);
        expect(() => obtenirMotifGaspillage(db, m2.id)).toThrow(NotFoundError);
      } finally {
        close();
      }
    });

    it("enregistre un gaspillage avec vérification de cohérence variété/plant et filtre récoltes & gaspillages par campagne, variété, motif et période", () => {
      const { db, close } = createTestDb();
      try {
        const ctx = creerContexteRecoltes(db);

        const mSurplus = creerMotifGaspillage(db, { nom: "Surplus non consommé" });
        const mMaladie = creerMotifGaspillage(db, { nom: "Mildiou" });

        // Plant d'une autre variété -> ValidationError
        expect(() =>
          enregistrerGaspillage(db, {
            date: "2026-06-10",
            varieteId: ctx.varLaitue.id,
            quantite: 1,
            motifId: mMaladie.id,
            plantId: ctx.plantTomate.id,
          }),
        ).toThrow(ValidationError);

        // Enregistrement de récoltes et gaspillages sur 2 périodes / campagnes
        const campPrintemps = creerCampagne(db, {
          nom: "Printemps 2026",
          dateDebut: "2026-03-01",
          dateFin: "2026-05-31",
        });
        const campEte = creerCampagne(db, {
          nom: "Été 2026",
          dateDebut: "2026-06-01",
          dateFin: "2026-08-31",
        });

        enregistrerRecolte(db, {
          plantId: ctx.plantLaitue.id,
          date: "2026-05-15",
          quantite: 1,
          type: "unique",
        });
        enregistrerRecolte(db, {
          plantId: ctx.plantTomate.id,
          date: "2026-06-20",
          quantite: 400,
          type: "successive",
        });
        enregistrerRecolte(db, {
          groupeId: ctx.groupeLaitue.id,
          date: "2026-05-18",
          quantite: 4,
          type: "successive",
        });

        const g1 = enregistrerGaspillage(db, {
          date: "2026-05-19",
          varieteId: ctx.varLaitue.id,
          quantite: 2,
          motifId: mSurplus.id,
        });
        expect(g1.uniteRecolte).toBe("pièce");
        expect(g1.motifNom).toBe("Surplus non consommé");

        enregistrerGaspillage(db, {
          date: "2026-06-25",
          varieteId: ctx.varTomate.id,
          quantite: 120,
          motifId: mMaladie.id,
          plantId: ctx.plantTomate.id,
        });

        // Filtres récoltes
        expect(listerRecoltes(db)).toHaveLength(3);
        expect(listerRecoltes(db, { varieteId: ctx.varLaitue.id })).toHaveLength(
          2,
        );
        expect(
          listerRecoltes(db, { campagneId: campPrintemps.id }),
        ).toHaveLength(2);
        expect(listerRecoltes(db, { campagneId: campEte.id })).toHaveLength(1);
        expect(
          listerRecoltes(db, {
            dateDebut: "2026-05-16",
            dateFin: "2026-05-31",
          }),
        ).toHaveLength(1);

        // Filtres gaspillages
        expect(listerGaspillages(db)).toHaveLength(2);
        expect(listerGaspillages(db, { motifId: mMaladie.id })).toHaveLength(1);
        expect(
          listerGaspillages(db, { campagneId: campPrintemps.id }),
        ).toHaveLength(1);
        expect(
          listerGaspillages(db, { varieteId: ctx.varTomate.id }),
        ).toHaveLength(1);
      } finally {
        close();
      }
    });
  });
});
