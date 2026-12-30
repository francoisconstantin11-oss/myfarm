import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { ZodError } from "zod";
import { createTestDb } from "@/db";
import {
  culture,
  fournisseur,
  historiqueEtatPlant,
  lotGraines,
  planSemis,
  plant,
  variete,
} from "@/db/schema";
import {
  creerAchatARealiser,
  enregistrerAchatRealise,
  listerAchats,
  obtenirAchat,
  supprimerAchat,
} from "@/modules/achat";
import {
  creerBac,
  creerPlateau,
  creerTour,
  creerZoneBac,
} from "@/modules/emplacements";
import { enregistrerAchatPlants } from "@/modules/plants";
import { listerJournal } from "@/modules/tracabilite";
import {
  CapacityError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from "@/shared/errors";

function creerContexteBase(db: ReturnType<typeof createTestDb>["db"]) {
  const cultTomate = db
    .insert(culture)
    .values({ nom: "Tomate", uniteRecolte: "g" })
    .returning()
    .get();

  const cultBasilic = db
    .insert(culture)
    .values({ nom: "Basilic", uniteRecolte: "g" })
    .returning()
    .get();

  const varTomate = db
    .insert(variete)
    .values({ nom: "Coeur de Boeuf", cultureId: cultTomate.id })
    .returning()
    .get();

  const varBasilic = db
    .insert(variete)
    .values({ nom: "Grand Vert", cultureId: cultBasilic.id })
    .returning()
    .get();

  const fourn = db
    .insert(fournisseur)
    .values({ nom: "Kokopelli" })
    .returning()
    .get();

  const tour1 = creerTour(db, { numero: "T1" });
  const bac1 = creerBac(db, { numero: "B1" });
  const zone1 = creerZoneBac(db, { bacId: bac1.id, nom: "Zone Nord", ordre: 1 });
  const plateau1 = creerPlateau(db, { numero: "P1" });

  const plan = db
    .insert(planSemis)
    .values({
      varieteId: varTomate.id,
      datePrevue: "2026-03-15",
      mode: "plateau",
      plateauCibleId: plateau1.plateau.id,
      emplacementCibleId: null,
      quantite: 6,
      statut: "planifié",
    })
    .returning()
    .get();

  return {
    cultTomate,
    cultBasilic,
    varTomate,
    varBasilic,
    fourn,
    tour1,
    bac1,
    zone1,
    plateau1,
    plan,
  };
}

describe("Domaine 8 — Achat (F-AC-01..03)", () => {
  describe("F-AC-01 — creerAchatARealiser", () => {
    it("crée un achat manuel de graines (graines et grammes) à statut 'à acheter' et journalise", () => {
      const { db, close } = createTestDb();
      try {
        const ctx = creerContexteBase(db);

        const achatGraines = creerAchatARealiser(db, {
          type: "graine",
          varieteId: ctx.varTomate.id,
          quantite: 50,
          unite: "graines",
          dateCible: "2026-03-01",
          origine: "manuel",
        });

        expect(achatGraines.statut).toBe("à acheter");
        expect(achatGraines.type).toBe("graine");
        expect(achatGraines.unite).toBe("graines");
        expect(achatGraines.origine).toBe("manuel");
        expect(achatGraines.planSemisId).toBeNull();
        expect(achatGraines.fournisseurId).toBeNull();
        expect(achatGraines.lotCreeId).toBeNull();
        expect(achatGraines.varieteNom).toBe("Coeur de Boeuf");
        expect(achatGraines.cultureNom).toBe("Tomate");

        const achatGrammes = creerAchatARealiser(db, {
          type: "graine",
          varieteId: ctx.varBasilic.id,
          quantite: 2.5,
          unite: "grammes",
          dateCible: "2026-03-05",
          origine: "manuel",
        });

        expect(achatGrammes.unite).toBe("grammes");
        expect(achatGrammes.quantite).toBe(2.5);

        const journal = listerJournal(db, { typeOperation: "achat" });
        expect(journal.total).toBe(2);
        expect(journal.items[0]!.operationSource).toBe(
          `achat_a_realiser:${achatGrammes.id}`,
        );
      } finally {
        close();
      }
    });

    it("crée un achat issu de la planification rattaché à un plan de semis existant", () => {
      const { db, close } = createTestDb();
      try {
        const ctx = creerContexteBase(db);

        const achat = creerAchatARealiser(db, {
          type: "plant",
          varieteId: ctx.varTomate.id,
          quantite: 3,
          unite: "plants",
          dateCible: "2026-03-10",
          origine: "planification",
          planSemisId: ctx.plan.id,
        });

        expect(achat.origine).toBe("planification");
        expect(achat.planSemisId).toBe(ctx.plan.id);
        expect(achat.planSemis).toEqual({
          id: ctx.plan.id,
          datePrevue: "2026-03-15",
          mode: "plateau",
          quantite: 6,
          statut: "planifié",
        });
      } finally {
        close();
      }
    });

    it("valide strictement l'unité selon le type (graine vs plant) et l'origine (planification vs manuel)", () => {
      const { db, close } = createTestDb();
      try {
        const ctx = creerContexteBase(db);

        // graine avec unité "plants" interdit
        expect(() =>
          creerAchatARealiser(db, {
            type: "graine",
            varieteId: ctx.varTomate.id,
            quantite: 10,
            unite: "plants",
            dateCible: "2026-03-01",
            origine: "manuel",
          }),
        ).toThrow(ZodError);

        // plant avec unité "graines" interdit
        expect(() =>
          creerAchatARealiser(db, {
            type: "plant",
            varieteId: ctx.varTomate.id,
            quantite: 3,
            unite: "graines",
            dateCible: "2026-03-01",
            origine: "manuel",
          }),
        ).toThrow(ZodError);

        // plant avec unité "grammes" interdit
        expect(() =>
          creerAchatARealiser(db, {
            type: "plant",
            varieteId: ctx.varTomate.id,
            quantite: 3,
            unite: "grammes",
            dateCible: "2026-03-01",
            origine: "manuel",
          }),
        ).toThrow(ZodError);

        // origine "planification" sans planSemisId interdit
        expect(() =>
          creerAchatARealiser(db, {
            type: "graine",
            varieteId: ctx.varTomate.id,
            quantite: 20,
            unite: "graines",
            dateCible: "2026-03-01",
            origine: "planification",
          }),
        ).toThrow(ZodError);

        // origine "manuel" avec planSemisId interdit
        expect(() =>
          creerAchatARealiser(db, {
            type: "graine",
            varieteId: ctx.varTomate.id,
            quantite: 20,
            unite: "graines",
            dateCible: "2026-03-01",
            origine: "manuel",
            planSemisId: ctx.plan.id,
          }),
        ).toThrow(ZodError);

        // planSemisId inexistant → NotFoundError
        expect(() =>
          creerAchatARealiser(db, {
            type: "graine",
            varieteId: ctx.varTomate.id,
            quantite: 20,
            unite: "graines",
            dateCible: "2026-03-01",
            origine: "planification",
            planSemisId: 9999,
          }),
        ).toThrow(NotFoundError);

        // varieteId inexistant → NotFoundError
        expect(() =>
          creerAchatARealiser(db, {
            type: "graine",
            varieteId: 9999,
            quantite: 20,
            unite: "graines",
            dateCible: "2026-03-01",
            origine: "manuel",
          }),
        ).toThrow(NotFoundError);
      } finally {
        close();
      }
    });
  });

  describe("F-AC-02 — enregistrerAchatRealise (type graine)", () => {
    it("crée un nouveau Lot de graines, met à jour l'achat avec lotCreeId et journalise", () => {
      const { db, close } = createTestDb();
      try {
        const ctx = creerContexteBase(db);

        const achat1 = creerAchatARealiser(db, {
          type: "graine",
          varieteId: ctx.varTomate.id,
          quantite: 100,
          unite: "graines",
          dateCible: "2026-03-01",
          origine: "manuel",
        });

        const res1 = enregistrerAchatRealise(db, achat1.id, {
          fournisseurId: ctx.fourn.id,
          dateAchat: "2026-02-28",
          referenceFournisseur: "KOK-TOM-01",
          typeSemence: "hybride F1",
        });

        expect(res1.lotCree).toBeDefined();
        expect(res1.plantsCrees).toBeUndefined();
        expect(res1.lotCree!.varieteId).toBe(ctx.varTomate.id);
        expect(res1.lotCree!.origine).toBe("achat");
        expect(res1.lotCree!.typeSemence).toBe("hybride F1");
        expect(res1.lotCree!.quantiteInitiale).toBe(100);
        expect(res1.lotCree!.unite).toBe("graines");
        expect(res1.lotCree!.fournisseurId).toBe(ctx.fourn.id);
        expect(res1.lotCree!.dateAchat).toBe("2026-02-28");
        expect(res1.lotCree!.referenceFournisseur).toBe("KOK-TOM-01");

        expect(res1.achat.statut).toBe("acheté");
        expect(res1.achat.fournisseurId).toBe(ctx.fourn.id);
        expect(res1.achat.fournisseurNom).toBe("Kokopelli");
        expect(res1.achat.dateAchat).toBe("2026-02-28");
        expect(res1.achat.referenceFournisseur).toBe("KOK-TOM-01");
        expect(res1.achat.lotCreeId).toBe(res1.lotCree!.id);
        expect(res1.achat.lotCree).toEqual({
          id: res1.lotCree!.id,
          typeSemence: "hybride F1",
          quantiteInitiale: 100,
          unite: "graines",
          dateAchat: "2026-02-28",
          referenceFournisseur: "KOK-TOM-01",
        });

        // Un deuxième achat de la même variété crée un 2e lot distinct (défaut typeSemence = "fertile")
        const achat2 = creerAchatARealiser(db, {
          type: "graine",
          varieteId: ctx.varTomate.id,
          quantite: 50,
          unite: "graines",
          dateCible: "2026-03-10",
          origine: "manuel",
        });

        const res2 = enregistrerAchatRealise(db, achat2.id, {
          fournisseurId: ctx.fourn.id,
          dateAchat: "2026-03-09",
        });

        expect(res2.lotCree!.typeSemence).toBe("fertile");
        expect(res2.lotCree!.id).not.toBe(res1.lotCree!.id);

        const tousLots = db.select().from(lotGraines).all();
        expect(tousLots).toHaveLength(2);

        const journal = listerJournal(db, { typeOperation: "achat" });
        // 2 créations + 2 réalisations = 4 entrées
        expect(journal.total).toBe(4);
        expect(res1.journalEntry.typeOperation).toBe("achat");
        expect(res1.journalEntry.operationSource).toBe(
          `achat_a_realiser:${achat1.id}`,
        );
      } finally {
        close();
      }
    });
  });

  describe("F-AC-02 — enregistrerAchatRealise (type plant + F-PL-09)", () => {
    it("déclenche F-PL-09 dans la même transaction, crée les plants 'en croissance' dans N godets et évite le double log", () => {
      const { db, close } = createTestDb();
      try {
        const ctx = creerContexteBase(db);
        const [godet1, godet2] = ctx.tour1.godets;

        const achat = creerAchatARealiser(db, {
          type: "plant",
          varieteId: ctx.varTomate.id,
          quantite: 2,
          unite: "plants",
          dateCible: "2026-04-01",
          origine: "manuel",
        });

        const journalAvant = listerJournal(db, { typeOperation: "achat" }).total;

        const res = enregistrerAchatRealise(db, achat.id, {
          fournisseurId: ctx.fourn.id,
          dateAchat: "2026-04-01",
          referenceFournisseur: "PL-2026",
          emplacementIds: [godet1!.id, godet2!.id],
          dateCibleRecolte: "2026-07-01",
        });

        expect(res.lotCree).toBeUndefined();
        expect(res.plantsCrees).toHaveLength(2);
        expect(res.achat.statut).toBe("acheté");
        expect(res.achat.lotCreeId).toBeNull();
        expect(res.achat.fournisseurId).toBe(ctx.fourn.id);
        expect(res.achat.dateAchat).toBe("2026-04-01");

        for (const [idx, p] of res.plantsCrees!.entries()) {
          expect(p.etat).toBe("en croissance");
          expect(p.origine).toBe("achat");
          expect(p.varieteId).toBe(ctx.varTomate.id);
          expect(p.fournisseurId).toBe(ctx.fourn.id);
          expect(p.referenceFournisseur).toBe("PL-2026");
          expect(p.dateAchat).toBe("2026-04-01");
          expect(p.dateCibleRecolte).toBe("2026-07-01");
          expect(p.emplacementId).toBe(idx === 0 ? godet1!.id : godet2!.id);

          const hist = db
            .select()
            .from(historiqueEtatPlant)
            .where(eq(historiqueEtatPlant.plantId, p.id))
            .all();
          expect(hist).toHaveLength(1);
          expect(hist[0]!.etat).toBe("en croissance");
        }

        // Exactement 1 seule entrée de journal ajoutée pour la réalisation (pas de double log redondant)
        const journalApres = listerJournal(db, { typeOperation: "achat" });
        expect(journalApres.total).toBe(journalAvant + 1);
        expect(res.journalEntry.operationSource).toBe(
          `achat_a_realiser:${achat.id}`,
        );
      } finally {
        close();
      }
    });

    it("accepte un unique emplacement de capacité illimitée (zone de bac / seau) pour plusieurs plants", () => {
      const { db, close } = createTestDb();
      try {
        const ctx = creerContexteBase(db);

        const achat = creerAchatARealiser(db, {
          type: "plant",
          varieteId: ctx.varBasilic.id,
          quantite: 3,
          unite: "plants",
          dateCible: "2026-04-10",
          origine: "manuel",
        });

        const res = enregistrerAchatRealise(db, achat.id, {
          fournisseurId: ctx.fourn.id,
          dateAchat: "2026-04-10",
          emplacementIds: [ctx.zone1.id],
        });

        expect(res.plantsCrees).toHaveLength(3);
        expect(
          res.plantsCrees!.every(
            (p) => p.emplacementId === ctx.zone1.id && p.etat === "en croissance",
          ),
        ).toBe(true);
      } finally {
        close();
      }
    });

    it("contrôle capacité godet = 1 et effectue un rollback atomique complet en cas d'erreur", () => {
      const { db, close } = createTestDb();
      try {
        const ctx = creerContexteBase(db);
        const [godet1, godet2] = ctx.tour1.godets;

        // Occuper godet2 avec un plant existant
        enregistrerAchatPlants(db, {
          varieteId: ctx.varBasilic.id,
          fournisseurId: ctx.fourn.id,
          dateAchat: "2026-03-20",
          emplacementIds: [godet2!.id],
        });

        const achat = creerAchatARealiser(db, {
          type: "plant",
          varieteId: ctx.varTomate.id,
          quantite: 2,
          unite: "plants",
          dateCible: "2026-04-05",
          origine: "manuel",
        });

        const nbPlantsAvant = db.select().from(plant).all().length;
        const nbJournalAvant = listerJournal(db).total;

        // godet1 est libre mais godet2 est déjà occupé → doit échouer ET rollback le plant de godet1 + l'achat
        expect(() =>
          enregistrerAchatRealise(db, achat.id, {
            fournisseurId: ctx.fourn.id,
            dateAchat: "2026-04-05",
            emplacementIds: [godet1!.id, godet2!.id],
          }),
        ).toThrow(CapacityError);

        // Vérifier le rollback complet
        expect(db.select().from(plant).all()).toHaveLength(nbPlantsAvant);
        expect(listerJournal(db).total).toBe(nbJournalAvant);
        expect(obtenirAchat(db, achat.id).statut).toBe("à acheter");

        // 1 seul godet fourni pour 2 plants → CapacityError
        expect(() =>
          enregistrerAchatRealise(db, achat.id, {
            fournisseurId: ctx.fourn.id,
            dateAchat: "2026-04-05",
            emplacementIds: [godet1!.id],
          }),
        ).toThrow(CapacityError);

        // Emplacement de type alvéole interdit pour plant acheté → ValidationError
        expect(() =>
          enregistrerAchatRealise(db, achat.id, {
            fournisseurId: ctx.fourn.id,
            dateAchat: "2026-04-05",
            emplacementIds: [ctx.plateau1.alveoles[0]!.id],
          }),
        ).toThrow(ValidationError);

        // Sans emplacementIds → ValidationError
        expect(() =>
          enregistrerAchatRealise(db, achat.id, {
            fournisseurId: ctx.fourn.id,
            dateAchat: "2026-04-05",
          }),
        ).toThrow(ValidationError);

        expect(obtenirAchat(db, achat.id).statut).toBe("à acheter");
      } finally {
        close();
      }
    });

    it("rejette la double clôture d'un achat déjà acheté avec ConflictError", () => {
      const { db, close } = createTestDb();
      try {
        const ctx = creerContexteBase(db);

        const achat = creerAchatARealiser(db, {
          type: "graine",
          varieteId: ctx.varTomate.id,
          quantite: 30,
          unite: "graines",
          dateCible: "2026-03-01",
          origine: "manuel",
        });

        enregistrerAchatRealise(db, achat.id, {
          fournisseurId: ctx.fourn.id,
          dateAchat: "2026-03-01",
        });

        expect(() =>
          enregistrerAchatRealise(db, achat.id, {
            fournisseurId: ctx.fourn.id,
            dateAchat: "2026-03-02",
          }),
        ).toThrow(ConflictError);

        // Aucun lot supplémentaire créé
        expect(db.select().from(lotGraines).all()).toHaveLength(1);
      } finally {
        close();
      }
    });
  });

  describe("F-AC-03 — listerAchats, obtenirAchat, supprimerAchat", () => {
    it("filtre par statut, type, origine, varieteId et plage de dates, et enrichit les résultats", () => {
      const { db, close } = createTestDb();
      try {
        const ctx = creerContexteBase(db);

        const a1 = creerAchatARealiser(db, {
          type: "graine",
          varieteId: ctx.varTomate.id,
          quantite: 40,
          unite: "graines",
          dateCible: "2026-02-15",
          origine: "planification",
          planSemisId: ctx.plan.id,
        });

        const a2 = creerAchatARealiser(db, {
          type: "plant",
          varieteId: ctx.varBasilic.id,
          quantite: 2,
          unite: "plants",
          dateCible: "2026-04-20",
          origine: "manuel",
        });

        enregistrerAchatRealise(db, a1.id, {
          fournisseurId: ctx.fourn.id,
          dateAchat: "2026-02-14",
        });

        expect(listerAchats(db)).toHaveLength(2);
        expect(listerAchats(db, { statut: "acheté" })).toHaveLength(1);
        expect(listerAchats(db, { statut: "à acheter" })).toHaveLength(1);
        expect(listerAchats(db, { type: "plant" })[0]!.id).toBe(a2.id);
        expect(listerAchats(db, { origine: "planification" })[0]!.id).toBe(
          a1.id,
        );
        expect(listerAchats(db, { varieteId: ctx.varBasilic.id })).toHaveLength(
          1,
        );
        expect(
          listerAchats(db, { dateDebut: "2026-03-01", dateFin: "2026-05-01" }),
        ).toHaveLength(1);

        const detail = obtenirAchat(db, a1.id);
        expect(detail.varieteNom).toBe("Coeur de Boeuf");
        expect(detail.cultureNom).toBe("Tomate");
        expect(detail.fournisseurNom).toBe("Kokopelli");
        expect(detail.planSemis?.id).toBe(ctx.plan.id);
        expect(detail.lotCree?.quantiteInitiale).toBe(40);

        expect(() => obtenirAchat(db, 9999)).toThrow(NotFoundError);

        // Suppression autorisée sur un achat "à acheter", refusée sur un achat "acheté"
        expect(() => supprimerAchat(db, a1.id)).toThrow(ConflictError);

        const supprime = supprimerAchat(db, a2.id);
        expect(supprime.id).toBe(a2.id);
        expect(listerAchats(db)).toHaveLength(1);
      } finally {
        close();
      }
    });
  });
});
