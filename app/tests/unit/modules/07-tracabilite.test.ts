import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestDb, type TestDbHandle } from "@/db";
import {
  ajouterNoteLibre,
  creerCampagne,
  enregistrerOperation,
  listerCampagnes,
  listerJournal,
  modifierCampagne,
  obtenirCampagne,
  supprimerCampagne,
} from "@/modules/tracabilite";
import { ConflictError, NotFoundError, ValidationError } from "@/shared/errors";

describe("Domaine 7 — Traçabilité & Campagnes (F-TR-01, F-TR-02, F-TR-03)", () => {
  let handle: TestDbHandle;

  beforeEach(() => {
    handle = createTestDb();
  });

  afterEach(() => {
    handle.close();
  });

  describe("enregistrerOperation — helper transactionnel transversal", () => {
    it("enregistre une opération dans une transaction SQLite et annule tout en cas d'échec", () => {
      const op = handle.db.transaction((tx) =>
        enregistrerOperation(tx, {
          date: "2026-03-12",
          typeOperation: "semis",
          details: "Semis de 12 alvéoles de Batavia sur P1",
          resultat: "12 plugs semés",
          operationSource: "semis:P1:2026-03-12",
        }),
      );

      expect(op.id).toBeGreaterThan(0);
      expect(op.typeOperation).toBe("semis");
      expect(op.operationSource).toBe("semis:P1:2026-03-12");
      expect(op.createdAt).toBeTruthy();

      expect(() =>
        handle.db.transaction((tx) => {
          enregistrerOperation(tx, {
            date: "2026-03-13",
            typeOperation: "repiquage",
            details: "Opération qui doit être annulée",
          });
          throw new Error("Rollback volontaire");
        }),
      ).toThrow("Rollback volontaire");

      const journal = listerJournal(handle.db);
      expect(journal.total).toBe(1);
      expect(journal.items[0]?.id).toBe(op.id);
    });
  });

  describe("F-TR-02 — Ajouter une note libre datée", () => {
    it("crée une entrée de type 'note libre' avec operationSource = null", () => {
      const note = ajouterNoteLibre(handle.db, {
        date: "2026-04-02",
        details: "Plants jaunissants dans la tour T3",
        resultat: "Vérification Fe programmée",
      });

      expect(note.typeOperation).toBe("note libre");
      expect(note.operationSource).toBeNull();
      expect(note.date).toBe("2026-04-02");
      expect(note.details).toBe("Plants jaunissants dans la tour T3");
      expect(note.resultat).toBe("Vérification Fe programmée");
    });

    it("rejette une note vide ou une date calendaire invalide", () => {
      expect(() =>
        ajouterNoteLibre(handle.db, {
          date: "2026-04-02",
          details: "   ",
        }),
      ).toThrow();

      expect(() =>
        ajouterNoteLibre(handle.db, {
          date: "2026-02-30",
          details: "Date impossible",
        }),
      ).toThrow();
    });
  });

  describe("F-TR-01 — Consulter le journal des opérations", () => {
    it("filtre par type, plage de dates, recherche texte et pagine les résultats", () => {
      enregistrerOperation(handle.db, {
        date: "2026-01-15",
        typeOperation: "mesure d'eau",
        details: "Mesure pH bassin 800 L",
        resultat: "6.8 (conforme)",
      });
      enregistrerOperation(handle.db, {
        date: "2026-03-10",
        typeOperation: "semis",
        details: "Semis Basilic Grand Vert sur P2",
        resultat: "8 alvéoles",
      });
      ajouterNoteLibre(handle.db, {
        date: "2026-03-20",
        details: "Présence de pucerons sur Basilic T4",
      });
      enregistrerOperation(handle.db, {
        date: "2026-05-01",
        typeOperation: "récolte",
        details: "Récolte Laitue Batavia",
        resultat: "450 g",
      });

      // Tri chronologique décroissant par défaut
      const tous = listerJournal(handle.db);
      expect(tous.total).toBe(4);
      expect(tous.items.map((i) => i.date)).toEqual([
        "2026-05-01",
        "2026-03-20",
        "2026-03-10",
        "2026-01-15",
      ]);

      // Filtre typeOperation
      const notes = listerJournal(handle.db, { typeOperation: "note libre" });
      expect(notes.total).toBe(1);
      expect(notes.items[0]?.details).toContain("pucerons");

      // Filtre plage de dates
      const mars = listerJournal(handle.db, {
        dateDebut: "2026-03-01",
        dateFin: "2026-03-31",
      });
      expect(mars.total).toBe(2);

      // Recherche texte insensible à la casse
      const basilic = listerJournal(handle.db, { recherche: "BASILIC" });
      expect(basilic.total).toBe(2);

      // Pagination limit / offset
      const page2 = listerJournal(handle.db, { limit: 2, offset: 2 });
      expect(page2.total).toBe(4);
      expect(page2.items).toHaveLength(2);
      expect(page2.items.map((i) => i.date)).toEqual([
        "2026-03-10",
        "2026-01-15",
      ]);
    });

    it("lève NotFoundError si campagneId n'existe pas", () => {
      expect(() =>
        listerJournal(handle.db, { campagneId: 9999 }),
      ).toThrow(NotFoundError);
    });
  });

  describe("F-TR-03 — CRUD Campagne et rattachement dynamique multi-campagnes", () => {
    it("valide dateDebut <= dateFin, unicité du nom, modification et suppression sans perte du journal", () => {
      const c2026 = creerCampagne(handle.db, {
        nom: "Campagne 2026",
        dateDebut: "2026-01-01",
        dateFin: "2026-12-31",
      });
      expect(c2026.nom).toBe("Campagne 2026");

      // Nom dupliqué -> ConflictError
      expect(() =>
        creerCampagne(handle.db, {
          nom: "Campagne 2026",
          dateDebut: "2026-01-01",
          dateFin: "2026-12-31",
        }),
      ).toThrow(ConflictError);

      // dateDebut > dateFin -> erreur de validation
      expect(() =>
        creerCampagne(handle.db, {
          nom: "Invalide",
          dateDebut: "2026-08-01",
          dateFin: "2026-03-01",
        }),
      ).toThrow();

      // Modification partielle rendant dateDebut > dateFin -> ValidationError
      expect(() =>
        modifierCampagne(handle.db, c2026.id, { dateDebut: "2027-01-01" }),
      ).toThrow(ValidationError);

      // Modification valide
      const modifiee = modifierCampagne(handle.db, c2026.id, {
        nom: "Saison 2026",
        dateFin: "2026-11-30",
      });
      expect(modifiee.nom).toBe("Saison 2026");
      expect(modifiee.dateFin).toBe("2026-11-30");

      ajouterNoteLibre(handle.db, {
        date: "2026-06-15",
        details: "Observation été",
      });

      // Suppression de la campagne ne supprime pas le journal
      supprimerCampagne(handle.db, c2026.id);
      expect(listerCampagnes(handle.db)).toHaveLength(0);
      expect(listerJournal(handle.db).total).toBe(1);
    });

    it("rattache dynamiquement une opération à cheval sur deux campagnes chevauchantes", () => {
      const hiver = creerCampagne(handle.db, {
        nom: "Hiver 2025-2026",
        dateDebut: "2025-10-01",
        dateFin: "2026-04-30",
      });
      const civile2026 = creerCampagne(handle.db, {
        nom: "Année 2026",
        dateDebut: "2026-01-01",
        dateFin: "2026-12-31",
      });

      // Opération uniquement dans Hiver 2025-2026
      enregistrerOperation(handle.db, {
        date: "2025-11-10",
        typeOperation: "semis",
        details: "Semis mâche",
      });
      // Opération à cheval sur les deux campagnes (dans l'intersection)
      const opCheval = enregistrerOperation(handle.db, {
        date: "2026-02-20",
        typeOperation: "récolte",
        details: "Récolte hivernale à cheval sur deux campagnes",
      });
      // Opération uniquement dans Année 2026
      enregistrerOperation(handle.db, {
        date: "2026-07-14",
        typeOperation: "récolte",
        details: "Récolte tomates d'été",
      });

      const journalHiver = listerJournal(handle.db, { campagneId: hiver.id });
      const journal2026 = listerJournal(handle.db, {
        campagneId: civile2026.id,
      });

      expect(journalHiver.total).toBe(2);
      expect(journalHiver.items.some((i) => i.id === opCheval.id)).toBe(true);

      expect(journal2026.total).toBe(2);
      expect(journal2026.items.some((i) => i.id === opCheval.id)).toBe(true);

      const detailHiver = obtenirCampagne(handle.db, hiver.id);
      const detail2026 = obtenirCampagne(handle.db, civile2026.id);
      expect(detailHiver.nombreOperations).toBe(2);
      expect(detail2026.nombreOperations).toBe(2);

      // Si on rétrécit les bornes de Hiver 2025-2026, le rattachement se met à jour dynamiquement
      modifierCampagne(handle.db, hiver.id, { dateFin: "2026-01-31" });
      expect(
        listerJournal(handle.db, { campagneId: hiver.id }).total,
      ).toBe(1);
    });
  });
});
