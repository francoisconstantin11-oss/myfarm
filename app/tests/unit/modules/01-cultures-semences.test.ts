import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestDb, type TestDbHandle } from "@/db";
import {
  bac,
  emplacement,
  groupePlants,
  historiqueEtatPlant,
  plant,
  plateauSemis,
} from "@/db/schema";
import {
  consulterStocks,
  creerAssociationSymbiotique,
  creerConsommable,
  creerCulture,
  creerEmplacementAdapte,
  creerFournisseur,
  creerLotGraines,
  creerLotProductionInterne,
  creerVariete,
  listerAssociationsSymbiotiques,
  listerConsommables,
  listerCultures,
  listerEmplacementsAdaptes,
  listerFournisseurs,
  listerLotsGraines,
  listerVarietes,
  modifierAssociationSymbiotique,
  modifierConsommable,
  modifierCulture,
  modifierEmplacementAdapte,
  modifierFournisseur,
  modifierLotGraines,
  modifierVariete,
  obtenirCulture,
  obtenirLotGraines,
  remplacerEmplacementsAdaptes,
  supprimerAssociationSymbiotique,
  supprimerConsommable,
  supprimerCulture,
  supprimerEmplacementAdapte,
  supprimerFournisseur,
  supprimerLotGraines,
  supprimerVariete,
} from "@/modules/cultures-semences";
import { listerJournal } from "@/modules/tracabilite";
import { ConflictError, NotFoundError, ValidationError } from "@/shared/errors";
import { eq } from "drizzle-orm";

describe("Domaine 1 — Cultures & Semences (F-CS-01..05, F-CS-07..10)", () => {
  let handle: TestDbHandle;

  beforeEach(() => {
    handle = createTestDb();
  });

  afterEach(() => {
    handle.close();
  });

  function creerSupportDeTest() {
    const p1 = handle.db
      .insert(plateauSemis)
      .values({ numero: "P1" })
      .returning()
      .get();
    const p2 = handle.db
      .insert(plateauSemis)
      .values({ numero: "P2" })
      .returning()
      .get();
    const p3 = handle.db
      .insert(plateauSemis)
      .values({ numero: "P3" })
      .returning()
      .get();

    const alv1 = handle.db
      .insert(emplacement)
      .values({ type: "alvéole", plateauId: p1.id, position: 1 })
      .returning()
      .get();
    const alv2 = handle.db
      .insert(emplacement)
      .values({ type: "alvéole", plateauId: p1.id, position: 2 })
      .returning()
      .get();
    const alv3 = handle.db
      .insert(emplacement)
      .values({ type: "alvéole", plateauId: p2.id, position: 1 })
      .returning()
      .get();

    const bac1 = handle.db
      .insert(bac)
      .values({ numero: "B1" })
      .returning()
      .get();
    const zone1 = handle.db
      .insert(emplacement)
      .values({ type: "zone de bac", bacId: bac1.id, nom: "Zone Nord", ordre: 1 })
      .returning()
      .get();

    return { p1, p2, p3, alv1, alv2, alv3, bac1, zone1 };
  }

  describe("F-CS-01 & F-CS-02 — Culture & Emplacement adapté", () => {
    it("gère le CRUD Culture et les emplacements adaptés en interdisant alvéole", () => {
      const laitue = creerCulture(handle.db, {
        nom: "Laitue",
        uniteRecolte: "pièce",
      });
      expect(laitue.nom).toBe("Laitue");
      expect(laitue.uniteRecolte).toBe("pièce");

      // Doublon -> ConflictError
      expect(() =>
        creerCulture(handle.db, { nom: "Laitue", uniteRecolte: "g" }),
      ).toThrow(ConflictError);

      // Modification
      const mod = modifierCulture(handle.db, laitue.id, { uniteRecolte: "g" });
      expect(mod.uniteRecolte).toBe("g");

      // Emplacements adaptés valides
      const e1 = creerEmplacementAdapte(handle.db, {
        cultureId: laitue.id,
        typeEmplacement: "godet",
        preference: 1,
      });
      const e2 = creerEmplacementAdapte(handle.db, {
        cultureId: laitue.id,
        typeEmplacement: "zone de bac",
        preference: 2,
      });

      expect(listerEmplacementsAdaptes(handle.db, laitue.id)).toHaveLength(2);

      // Interdiction stricte d'alvéole et preference < 1
      expect(() =>
        creerEmplacementAdapte(handle.db, {
          cultureId: laitue.id,
          typeEmplacement: "alvéole" as never,
          preference: 3,
        }),
      ).toThrow();

      expect(() =>
        creerEmplacementAdapte(handle.db, {
          cultureId: laitue.id,
          typeEmplacement: "seau",
          preference: 0,
        }),
      ).toThrow();

      // Doublon de préférence -> ConflictError
      expect(() =>
        creerEmplacementAdapte(handle.db, {
          cultureId: laitue.id,
          typeEmplacement: "seau",
          preference: 1,
        }),
      ).toThrow(ConflictError);

      // Modification + remplacement atomique + suppression
      const e2Mod = modifierEmplacementAdapte(handle.db, e2.id, {
        preference: 3,
      });
      expect(e2Mod.preference).toBe(3);

      const remplaces = remplacerEmplacementsAdaptes(handle.db, laitue.id, {
        emplacements: [
          { typeEmplacement: "zone de bac", preference: 1 },
          { typeEmplacement: "godet", preference: 2 },
        ],
      });
      expect(remplaces.map((r) => r.typeEmplacement)).toEqual([
        "zone de bac",
        "godet",
      ]);

      supprimerEmplacementAdapte(handle.db, remplaces[0]!.id);
      expect(listerEmplacementsAdaptes(handle.db, laitue.id)).toHaveLength(1);
      expect(obtenirCulture(handle.db, laitue.id).emplacementsAdaptes).toHaveLength(1);
      expect(listerCultures(handle.db)).toHaveLength(1);

      // Suppression culture (cascade sur emplacement_adapte)
      supprimerCulture(handle.db, laitue.id);
      expect(listerCultures(handle.db)).toHaveLength(0);
      expect(e1.id).toBeGreaterThan(0);
    });
  });

  describe("F-CS-03 — Variété avec plages de mois retour-année et bornes min <= max", () => {
    it("accepte le retour sur l'année et rejette min > max à la création et à la modification", () => {
      const mache = creerCulture(handle.db, {
        nom: "Mâche",
        uniteRecolte: "g",
      });

      const v = creerVariete(handle.db, {
        nom: "Coquille de Louviers",
        cultureId: mache.id,
        periodeSemis: [
          { debut_mois: 8, fin_mois: 10 },
          { debut_mois: 10, fin_mois: 3 }, // retour sur l'année autorisé
        ],
        periodeRecolte: [{ debut_mois: 11, fin_mois: 4 }],
        temperatureGerminationMin: 10,
        temperatureGerminationMax: 20,
        eclairageGermination: false,
        dureeGerminationMin: 7,
        dureeGerminationMax: 14,
      });

      expect(v.periodeSemis).toEqual([
        { debut_mois: 8, fin_mois: 10 },
        { debut_mois: 10, fin_mois: 3 },
      ]);

      // Mois hors 1..12 rejeté
      expect(() =>
        creerVariete(handle.db, {
          nom: "Mois invalide",
          cultureId: mache.id,
          periodeSemis: [{ debut_mois: 0, fin_mois: 13 }],
        }),
      ).toThrow();

      // dureeGerminationMin > dureeGerminationMax rejeté à la création
      expect(() =>
        creerVariete(handle.db, {
          nom: "Durée invalide",
          cultureId: mache.id,
          dureeGerminationMin: 15,
          dureeGerminationMax: 10,
        }),
      ).toThrow();

      // Modification partielle rendant dureeGerminationMin > dureeGerminationMax -> ValidationError
      expect(() =>
        modifierVariete(handle.db, v.id, { dureeGerminationMin: 20 }),
      ).toThrow(ValidationError);

      // Modification partielle rendant temperatureGerminationMin > temperatureGerminationMax -> ValidationError
      expect(() =>
        modifierVariete(handle.db, v.id, { temperatureGerminationMax: 5 }),
      ).toThrow(ValidationError);

      // Culture référencée par variété -> suppression protégée (ConflictError)
      expect(() => supprimerCulture(handle.db, mache.id)).toThrow(ConflictError);

      const liste = listerVarietes(handle.db, { cultureId: mache.id });
      expect(liste).toHaveLength(1);
      expect(liste[0]?.cultureNom).toBe("Mâche");

      supprimerVariete(handle.db, v.id);
      expect(listerVarietes(handle.db)).toHaveLength(0);
    });
  });

  describe("F-CS-04 & F-CS-05 — Associations symbiotiques & Fournisseurs", () => {
    it("interdit l'auto-association et gère CRUD symbioses et fournisseurs", () => {
      const tomate = creerCulture(handle.db, {
        nom: "Tomate",
        uniteRecolte: "kg",
      });
      const basilic = creerCulture(handle.db, {
        nom: "Basilic",
        uniteRecolte: "g",
      });

      expect(() =>
        creerAssociationSymbiotique(handle.db, {
          cultureAId: tomate.id,
          cultureBId: tomate.id,
          benefice: "Invalide",
        }),
      ).toThrow();

      const assoc = creerAssociationSymbiotique(handle.db, {
        cultureAId: basilic.id,
        cultureBId: tomate.id,
        benefice: "Repousse les mouches blanches",
      });

      expect(listerAssociationsSymbiotiques(handle.db, { cultureId: tomate.id })).toHaveLength(1);

      expect(() =>
        modifierAssociationSymbiotique(handle.db, assoc.id, {
          cultureBId: basilic.id,
        }),
      ).toThrow(ValidationError);

      const assocMod = modifierAssociationSymbiotique(handle.db, assoc.id, {
        benefice: "Repousse mouches blanches et pucerons",
      });
      expect(assocMod.benefice).toContain("pucerons");
      supprimerAssociationSymbiotique(handle.db, assoc.id);
      expect(listerAssociationsSymbiotiques(handle.db)).toHaveLength(0);

      // Fournisseurs
      const f = creerFournisseur(handle.db, { nom: "Kokopelli" });
      expect(listerFournisseurs(handle.db)).toHaveLength(1);
      expect(() => creerFournisseur(handle.db, { nom: "Kokopelli" })).toThrow(
        ConflictError,
      );
      const fMod = modifierFournisseur(handle.db, f.id, {
        nom: "Semences Kokopelli",
      });
      expect(fMod.nom).toBe("Semences Kokopelli");
      supprimerFournisseur(handle.db, f.id);
      expect(listerFournisseurs(handle.db)).toHaveLength(0);
    });
  });

  describe("F-CS-07 & F-CS-08 — Lots de graines (validation conditionnelle & production interne)", () => {
    it("impose la validation conditionnelle selon l'origine du lot", () => {
      const c = creerCulture(handle.db, { nom: "Basilic", uniteRecolte: "g" });
      const v = creerVariete(handle.db, { nom: "Grand Vert", cultureId: c.id });
      const f = creerFournisseur(handle.db, { nom: "Ferme de Sainte Marthe" });
      const { alv1 } = creerSupportDeTest();

      // Origine achat sans fournisseurId ou dateAchat -> rejeté
      expect(() =>
        creerLotGraines(handle.db, {
          varieteId: v.id,
          typeSemence: "fertile",
          origine: "achat",
          quantiteInitiale: 100,
          unite: "graines",
        }),
      ).toThrow();

      // Origine production interne sans plantProductionId ou dateRecolteGraines -> rejeté
      expect(() =>
        creerLotGraines(handle.db, {
          varieteId: v.id,
          typeSemence: "fertile",
          origine: "production interne",
          quantiteInitiale: 50,
          unite: "graines",
        }),
      ).toThrow();

      // Lot achat valide
      const lotAchat = creerLotGraines(handle.db, {
        varieteId: v.id,
        typeSemence: "fertile",
        origine: "achat",
        fournisseurId: f.id,
        dateAchat: "2026-02-01",
        referenceFournisseur: "BAS-GV-01",
        quantiteInitiale: 200,
        unite: "graines",
      });
      expect(lotAchat.origine).toBe("achat");

      // Modification rendant le lot incohérent (supprime dateAchat) -> rejeté
      expect(() =>
        modifierLotGraines(handle.db, lotAchat.id, { dateAchat: null }),
      ).toThrow();

      // Modification valide
      const lotMod = modifierLotGraines(handle.db, lotAchat.id, {
        quantiteInitiale: 250,
      });
      expect(lotMod.quantiteInitiale).toBe(250);

      // Suppression fournisseur bloqué par FK
      expect(() => supprimerFournisseur(handle.db, f.id)).toThrow(ConflictError);

      // Plant pour F-CS-08
      const plantNormal = handle.db
        .insert(plant)
        .values({
          varieteId: v.id,
          origine: "achat",
          fournisseurId: f.id,
          dateAchat: "2026-03-01",
          emplacementId: alv1.id,
          etat: "en croissance",
          productionGraines: false,
        })
        .returning()
        .get();

      // F-CS-08 : plant inexistant -> NotFoundError
      expect(() =>
        creerLotProductionInterne(handle.db, {
          plantId: 99999,
          quantiteInitiale: 80,
          unite: "graines",
          dateRecolteGraines: "2026-08-20",
        }),
      ).toThrow(NotFoundError);

      // F-CS-08 : plant sans productionGraines = true -> ValidationError + rien au journal
      expect(() =>
        creerLotProductionInterne(handle.db, {
          plantId: plantNormal.id,
          quantiteInitiale: 80,
          unite: "graines",
          dateRecolteGraines: "2026-08-20",
        }),
      ).toThrow(ValidationError);
      expect(listerJournal(handle.db).total).toBe(0);

      // Passage du plant en productionGraines = true -> F-CS-08 crée le lot + journalise dans la même transaction
      handle.db
        .update(plant)
        .set({ productionGraines: true, etat: "en production de graines" })
        .where(eq(plant.id, plantNormal.id))
        .run();

      const lotInterne = creerLotProductionInterne(handle.db, {
        plantId: plantNormal.id,
        quantiteInitiale: 120,
        unite: "graines",
        dateRecolteGraines: "2026-08-25",
      });

      expect(lotInterne.origine).toBe("production interne");
      expect(lotInterne.plantProductionId).toBe(plantNormal.id);
      expect(lotInterne.varieteId).toBe(v.id);
      expect(lotInterne.typeSemence).toBe("fertile");
      expect(lotInterne.dateRecolteGraines).toBe("2026-08-25");

      const journalProd = listerJournal(handle.db, {
        typeOperation: "production de graines",
      });
      expect(journalProd.total).toBe(1);
      expect(journalProd.items[0]?.date).toBe("2026-08-25");
      expect(journalProd.items[0]?.operationSource).toBe(
        `lot_graines:${lotInterne.id}`,
      );

      expect(listerLotsGraines(handle.db)).toHaveLength(2);
      supprimerLotGraines(handle.db, lotInterne.id);
      expect(listerLotsGraines(handle.db)).toHaveLength(1);
    });
  });

  describe("F-CS-09 & F-CS-10 — Consommables & Calculs dérivés des stocks", () => {
    it("calcule stockRestant, tauxGermination (exact & indicatif), stock plateau dérivé et reapprovisionnement", () => {
      const c = creerCulture(handle.db, { nom: "Laitue", uniteRecolte: "pièce" });
      const v = creerVariete(handle.db, { nom: "Batavia", cultureId: c.id });
      const f = creerFournisseur(handle.db, { nom: "Baumaux" });
      const { alv1, alv2, alv3, zone1 } = creerSupportDeTest(); // 3 plateaux (P1, P2, P3)

      // Consommables F-CS-09
      const easyplug = creerConsommable(handle.db, {
        type: "easyplug",
        stock: 40,
        seuilAlerte: 50,
      });
      const plateauConso = creerConsommable(handle.db, {
        type: "plateau",
        stock: 99, // valeur ignorée à la lecture car dérivée des plateaux disponibles
        seuilAlerte: 2,
      });

      expect(() =>
        creerConsommable(handle.db, { type: "easyplug", stock: 10, seuilAlerte: 5 }),
      ).toThrow(ConflictError);

      // Lot 1 : aucun semis -> stockRestant = 100, tauxGermination = null
      const lotVide = creerLotGraines(handle.db, {
        varieteId: v.id,
        typeSemence: "fertile",
        origine: "achat",
        fournisseurId: f.id,
        dateAchat: "2026-01-10",
        quantiteInitiale: 100,
        unite: "graines",
      });

      // Lot 2 : semis en plateau (4 graines semées sur 3 plants : 2 levés, 1 non levé arraché)
      const lotPlateau = creerLotGraines(handle.db, {
        varieteId: v.id,
        typeSemence: "fertile",
        origine: "achat",
        fournisseurId: f.id,
        dateAchat: "2026-01-15",
        quantiteInitiale: 20,
        unite: "graines",
      });

      // Plant A sur P1 (alv1) : 2 graines semées, germé (actif -> occupe P1)
      handle.db
        .insert(plant)
        .values({
          varieteId: v.id,
          origine: "semis",
          lotGrainesId: lotPlateau.id,
          dateSemis: "2026-03-01",
          nombreGraines: 2,
          emplacementId: alv1.id,
          etat: "germé",
          productionGraines: false,
        })
        .run();

      // Plant B sur P1 (alv2) : 1 graine semée, passé en croissance puis arraché (compte comme levé via historique)
      const plantArracheApresLevee = handle.db
        .insert(plant)
        .values({
          varieteId: v.id,
          origine: "semis",
          lotGrainesId: lotPlateau.id,
          dateSemis: "2026-03-01",
          nombreGraines: 1,
          emplacementId: alv2.id,
          etat: "arraché",
          dateArrachage: "2026-04-20",
          productionGraines: false,
        })
        .returning()
        .get();
      handle.db
        .insert(historiqueEtatPlant)
        .values([
          { plantId: plantArracheApresLevee.id, etat: "semé", date: "2026-03-01", ordre: 0 },
          { plantId: plantArracheApresLevee.id, etat: "germé", date: "2026-03-05", ordre: 1 },
          { plantId: plantArracheApresLevee.id, etat: "arraché", date: "2026-04-20", ordre: 2 },
        ])
        .run();

      // Plant C sur P2 (alv3) : 1 graine semée, toujours à l'état semé (actif -> occupe P2)
      const plantP2 = handle.db
        .insert(plant)
        .values({
          varieteId: v.id,
          origine: "semis",
          lotGrainesId: lotPlateau.id,
          dateSemis: "2026-03-02",
          nombreGraines: 1,
          emplacementId: alv3.id,
          etat: "semé",
          productionGraines: false,
        })
        .returning()
        .get();

      // Lot 3 : semis direct (groupe_plants) -> flag indicatif = true, clamping stockRestant >= 0
      const lotDirect = creerLotGraines(handle.db, {
        varieteId: v.id,
        typeSemence: "hybride F1",
        origine: "achat",
        fournisseurId: f.id,
        dateAchat: "2026-02-01",
        quantiteInitiale: 40,
        unite: "graines",
      });

      handle.db
        .insert(groupePlants)
        .values({
          varieteId: v.id,
          emplacementId: zone1.id,
          lotGrainesId: lotDirect.id,
          nombreGraines: 50, // dépasse quantiteInitiale pour vérifier max(0, ...)
          dateSemis: "2026-03-10",
          etat: "en croissance",
        })
        .run();

      const stocks = consulterStocks(handle.db);

      const sVide = stocks.lotsGraines.find((l) => l.id === lotVide.id)!;
      expect(sVide.stockRestant).toBe(100);
      expect(sVide.tauxGermination).toBeNull();
      expect(sVide.indicatif).toBe(false);

      const sPlateau = stocks.lotsGraines.find((l) => l.id === lotPlateau.id)!;
      expect(sPlateau.totalGrainesSemees).toBe(4);
      expect(sPlateau.stockRestant).toBe(16);
      expect(sPlateau.tauxGermination).toBe(50); // 2 levées / 4 semées = 50%
      expect(sPlateau.indicatif).toBe(false);

      const sDirect = stocks.lotsGraines.find((l) => l.id === lotDirect.id)!;
      expect(sDirect.stockRestant).toBe(0); // max(0, 40 - 50)
      expect(sDirect.tauxGermination).toBe(100);
      expect(sDirect.indicatif).toBe(true);

      expect(obtenirLotGraines(handle.db, lotPlateau.id).stockRestant).toBe(16);

      // Consommables :
      // - easyplug: stock 40 < seuil 50 -> reapprovisionnement = true
      // - plateau: 3 plateaux au total, P1 et P2 occupés par des plants actifs -> 1 disponible < seuil 2 -> reapprovisionnement = true
      const cEasyplug = stocks.consommables.find((x) => x.id === easyplug.id)!;
      expect(cEasyplug.stock).toBe(40);
      expect(cEasyplug.reapprovisionnement).toBe(true);
      expect(cEasyplug.derive).toBe(false);

      const cPlateau = stocks.consommables.find((x) => x.id === plateauConso.id)!;
      expect(cPlateau.stock).toBe(1);
      expect(cPlateau.reapprovisionnement).toBe(true);
      expect(cPlateau.derive).toBe(true);

      // Si le plant sur P2 est arraché, P2 redevient disponible -> 2 plateaux disponibles (>= seuil 2 -> reapprovisionnement = false)
      handle.db
        .update(plant)
        .set({ etat: "arraché", dateArrachage: "2026-03-15" })
        .where(eq(plant.id, plantP2.id))
        .run();

      // Mise à jour stock easyplug au-dessus du seuil
      modifierConsommable(handle.db, easyplug.id, { stock: 60 });

      const consommablesApres = listerConsommables(handle.db);
      const cPlateauApres = consommablesApres.find(
        (x) => x.type === "plateau",
      )!;
      const cEasyplugApres = consommablesApres.find(
        (x) => x.type === "easyplug",
      )!;

      expect(cPlateauApres.stock).toBe(2);
      expect(cPlateauApres.reapprovisionnement).toBe(false);
      expect(cEasyplugApres.stock).toBe(60);
      expect(cEasyplugApres.reapprovisionnement).toBe(false);

      supprimerConsommable(handle.db, easyplug.id);
      expect(listerConsommables(handle.db)).toHaveLength(1);
    });
  });
});
