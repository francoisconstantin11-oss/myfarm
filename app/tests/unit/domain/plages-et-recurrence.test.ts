import { describe, expect, it } from "vitest";
import { plageDeMoisSchema } from "@/modules/cultures-semences/schemas";
import {
  filtresCalendrierSemisSchema,
  filtresEcartsSchema,
  instructionOccupationInputSchema,
} from "@/modules/planification/schemas";
import {
  ajouterAnnees,
  ajouterJours,
  ajouterMois,
  calculerProchaineEcheance,
  evaluerConformiteMesure,
} from "@/modules/taches/recurrence";
import {
  creerCampagneSchema,
  filtresJournalSchema,
  isoDateSchema,
} from "@/modules/tracabilite/schemas";
import { ValidationError } from "@/shared/errors";

describe("Plages de mois, Plages de dates, Récurrence & Conformité eau", () => {
  describe("Plage de mois (`plageDeMoisSchema`)", () => {
    it("accepte les plages standard, mono-mois et retour-année (debut_mois > fin_mois)", () => {
      // Plage intra-année classique : février à avril
      expect(plageDeMoisSchema.parse({ debut_mois: 2, fin_mois: 4 })).toEqual({
        debut_mois: 2,
        fin_mois: 4,
      });

      // Plage sur un seul mois
      expect(plageDeMoisSchema.parse({ debut_mois: 6, fin_mois: 6 })).toEqual({
        debut_mois: 6,
        fin_mois: 6,
      });

      // Retour-année (chevauchement décembre → janvier) : octobre à mars
      expect(plageDeMoisSchema.parse({ debut_mois: 10, fin_mois: 3 })).toEqual({
        debut_mois: 10,
        fin_mois: 3,
      });

      // Bornes extrêmes : janvier à décembre et décembre à janvier
      expect(plageDeMoisSchema.parse({ debut_mois: 1, fin_mois: 12 })).toEqual({
        debut_mois: 1,
        fin_mois: 12,
      });
      expect(plageDeMoisSchema.parse({ debut_mois: 12, fin_mois: 1 })).toEqual({
        debut_mois: 12,
        fin_mois: 1,
      });
    });

    it("rejette les mois hors [1..12], non entiers ou manquants", () => {
      const invalides = [
        { debut_mois: 0, fin_mois: 4 },
        { debut_mois: 1, fin_mois: 13 },
        { debut_mois: -1, fin_mois: 6 },
        { debut_mois: 2.5, fin_mois: 4 },
        { debut_mois: 2, fin_mois: 4.1 },
        { debut_mois: 2 },
        { fin_mois: 4 },
        {},
      ];
      for (const cas of invalides) {
        expect(plageDeMoisSchema.safeParse(cas).success).toBe(false);
      }
    });
  });

  describe("Plage de dates & dates ISO calendaires", () => {
    it("valide les dates ISO calendaires (y compris 29 février bissextile) et rejette les dates impossibles", () => {
      expect(isoDateSchema.safeParse("2024-02-29").success).toBe(true);
      expect(isoDateSchema.safeParse("2026-01-01").success).toBe(true);
      expect(isoDateSchema.safeParse("2026-12-31").success).toBe(true);

      const invalides = [
        "2026-02-29", // non bissextile
        "2026-02-30",
        "2026-04-31",
        "2026-13-01",
        "2026-00-10",
        "2026-05-00",
        "01-05-2026",
        "2026/05/01",
        "2026-5-1",
        "",
      ];
      for (const d of invalides) {
        expect(isoDateSchema.safeParse(d).success, `date: ${d}`).toBe(false);
      }
    });

    it("impose dateDebut <= dateFin sur les structures de plages de dates", () => {
      // Campagne : égalité acceptée, inversion rejetée
      expect(
        creerCampagneSchema.safeParse({
          nom: "Saison test",
          dateDebut: "2026-03-01",
          dateFin: "2026-03-01",
        }).success,
      ).toBe(true);
      expect(
        creerCampagneSchema.safeParse({
          nom: "Saison invalide",
          dateDebut: "2026-09-01",
          dateFin: "2026-03-01",
        }).success,
      ).toBe(false);

      // Instruction d'occupation
      expect(
        instructionOccupationInputSchema.safeParse({
          varieteId: 1,
          quantiteCible: 2,
          dateDebut: "2026-04-01",
          dateFin: "2026-09-30",
        }).success,
      ).toBe(true);
      expect(
        instructionOccupationInputSchema.safeParse({
          varieteId: 1,
          quantiteCible: 2,
          dateDebut: "2026-10-01",
          dateFin: "2026-04-01",
        }).success,
      ).toBe(false);

      // Filtres calendrier / journal / écarts
      expect(
        filtresJournalSchema.safeParse({
          dateDebut: "2026-06-01",
          dateFin: "2026-05-31",
        }).success,
      ).toBe(false);
      expect(
        filtresCalendrierSemisSchema.safeParse({
          dateDebut: "2026-06-01",
          dateFin: "2026-05-31",
        }).success,
      ).toBe(false);
      expect(
        filtresEcartsSchema.safeParse({
          dateDebut: "2026-06-01",
          dateFin: "2026-05-31",
        }).success,
      ).toBe(false);
    });
  });

  describe("Arithmétique calendaire & `calculerProchaineEcheance`", () => {
    it("vérifie les helpers ajouterJours, ajouterMois (clamp fin de mois) et ajouterAnnees", () => {
      expect(ajouterJours("2026-02-27", 2)).toBe("2026-03-01");
      expect(ajouterJours("2024-02-27", 2)).toBe("2024-02-29");
      expect(ajouterJours("2026-12-25", 10)).toBe("2027-01-04");

      // Clamp fin de mois
      expect(ajouterMois("2026-01-31", 1)).toBe("2026-02-28");
      expect(ajouterMois("2024-01-31", 1)).toBe("2024-02-29");
      expect(ajouterMois("2026-03-31", 1)).toBe("2026-04-30");
      expect(ajouterMois("2026-08-31", 1)).toBe("2026-09-30");
      expect(ajouterMois("2026-11-30", 2)).toBe("2027-01-30");

      // Années (y compris bissextile)
      expect(ajouterAnnees("2024-02-29", 1)).toBe("2025-02-28");
      expect(ajouterAnnees("2024-02-29", 4)).toBe("2028-02-29");

      // Rejet des dates invalides
      expect(() => ajouterJours("2026-02-30", 1)).toThrow(ValidationError);
      expect(() => ajouterMois("not-a-date", 1)).toThrow(ValidationError);
    });

    it("applique la règle saisonnière sels minéraux sur les 12 mois (mars–octobre = +14 j, nov.–février = +28 j)", () => {
      const attenduParMois: Array<[string, string]> = [
        // Basse saison (+28 j) : jan, fév
        ["2026-01-05", "2026-02-02"],
        ["2026-02-05", "2026-03-05"],
        // Haute saison (+14 j) : mars à octobre inclus
        ["2026-03-01", "2026-03-15"],
        ["2026-04-10", "2026-04-24"],
        ["2026-05-15", "2026-05-29"],
        ["2026-06-20", "2026-07-04"],
        ["2026-07-01", "2026-07-15"],
        ["2026-08-25", "2026-09-08"],
        ["2026-09-10", "2026-09-24"],
        ["2026-10-31", "2026-11-14"],
        // Basse saison (+28 j) : nov, déc
        ["2026-11-01", "2026-11-29"],
        ["2026-12-20", "2027-01-17"],
      ];

      for (const [dateRef, echeanceAttendue] of attenduParMois) {
        expect(
          calculerProchaineEcheance(
            dateRef,
            "saisonnière : 2 sem. mars–oct., 4 sem. oct.–mars",
          ),
          `dateRef=${dateRef}`,
        ).toBe(echeanceAttendue);
      }

      // Variante mot-clé "sels"
      expect(calculerProchaineEcheance("2026-07-10", "Apport sels minéraux")).toBe(
        "2026-07-24",
      );
      expect(calculerProchaineEcheance("2026-12-01", "Apport sels")).toBe(
        "2026-12-29",
      );
    });

    it("supporte toutes les fréquences courantes, numériques (jours, semaines, mois, ans) et le repli par défaut", () => {
      // Quotidien
      expect(calculerProchaineEcheance("2026-05-10", "quotidien")).toBe("2026-05-11");
      expect(calculerProchaineEcheance("2026-05-10", "Quotidienne")).toBe("2026-05-11");
      expect(calculerProchaineEcheance("2026-05-10", "journalière")).toBe("2026-05-11");
      expect(calculerProchaineEcheance("2026-05-10", "tous les jours")).toBe("2026-05-11");
      expect(calculerProchaineEcheance("2026-05-10", "chaque jour")).toBe("2026-05-11");

      // Régulièrement (+3 j)
      expect(calculerProchaineEcheance("2026-05-10", "régulièrement")).toBe("2026-05-13");
      expect(calculerProchaineEcheance("2026-05-10", "Regulier")).toBe("2026-05-13");

      // Hebdomadaire (+7 j)
      expect(calculerProchaineEcheance("2026-05-10", "hebdomadaire")).toBe("2026-05-17");
      expect(calculerProchaineEcheance("2026-05-10", "toutes les semaines")).toBe("2026-05-17");
      expect(calculerProchaineEcheance("2026-05-10", "chaque semaine")).toBe("2026-05-17");

      // Bimensuel (+14 j)
      expect(calculerProchaineEcheance("2026-05-10", "bimensuel")).toBe("2026-05-24");
      expect(calculerProchaineEcheance("2026-05-10", "toutes les quinzaines")).toBe("2026-05-17"); // "quinzaines" ≠ "quinzaine"
      expect(calculerProchaineEcheance("2026-05-10", "chaque quinzaine")).toBe("2026-05-24");

      // Numériques : N jours, N semaines, N mois, N ans
      expect(calculerProchaineEcheance("2026-05-10", "tous les 4 jours")).toBe("2026-05-14");
      expect(calculerProchaineEcheance("2026-05-10", "10 j")).toBe("2026-05-20");
      expect(calculerProchaineEcheance("2026-05-10", "toutes les 2 semaines")).toBe("2026-05-24");
      expect(calculerProchaineEcheance("2026-05-10", "3 sem.")).toBe("2026-05-31");
      expect(calculerProchaineEcheance("2026-01-31", "tous les 1 mois")).toBe("2026-02-28");
      expect(calculerProchaineEcheance("2026-01-31", "tous les 3 mois")).toBe("2026-04-30");
      expect(calculerProchaineEcheance("2026-05-10", "tous les 2 ans")).toBe("2028-05-10");
      expect(calculerProchaineEcheance("2024-02-29", "2 années")).toBe("2026-02-28");

      // Mensuel avec clamp fin de mois (31 jan → 28 fév non bissextile, 29 fév bissextile)
      expect(calculerProchaineEcheance("2026-01-31", "mensuel")).toBe("2026-02-28");
      expect(calculerProchaineEcheance("2024-01-31", "mensuelle")).toBe("2024-02-29");
      expect(calculerProchaineEcheance("2026-03-31", "tous les mois")).toBe("2026-04-30");

      // Annuel
      expect(calculerProchaineEcheance("2026-05-10", "annuel")).toBe("2027-05-10");
      expect(calculerProchaineEcheance("2026-05-10", "tous les ans")).toBe("2027-05-10");
      expect(calculerProchaineEcheance("2024-02-29", "annuelle")).toBe("2025-02-28");

      // Repli par défaut (+7 j) pour libellé libre inconnu
      expect(calculerProchaineEcheance("2026-05-10", "au besoin")).toBe("2026-05-17");
    });
  });

  describe("Conformité des mesures d'eau (`evaluerConformiteMesure`)", () => {
    it("évalue les bornes doubles (min & max inclusifs) : NO3 et pH", () => {
      const cibleNO3 = { valeurMin: 25, valeurMax: 100 };
      expect(evaluerConformiteMesure(24.99, cibleNO3)).toBe("hors_cible_bas");
      expect(evaluerConformiteMesure(25, cibleNO3)).toBe("conforme");
      expect(evaluerConformiteMesure(60, cibleNO3)).toBe("conforme");
      expect(evaluerConformiteMesure(100, cibleNO3)).toBe("conforme");
      expect(evaluerConformiteMesure(100.01, cibleNO3)).toBe("hors_cible_haut");

      const ciblePH = { valeurMin: 6.8, valeurMax: 7.0 };
      expect(evaluerConformiteMesure(6.79, ciblePH)).toBe("hors_cible_bas");
      expect(evaluerConformiteMesure(6.8, ciblePH)).toBe("conforme");
      expect(evaluerConformiteMesure(6.9, ciblePH)).toBe("conforme");
      expect(evaluerConformiteMesure(7.0, ciblePH)).toBe("conforme");
      expect(evaluerConformiteMesure(7.01, ciblePH)).toBe("hors_cible_haut");
    });

    it("évalue l'égalité stricte NO2 = 0 (min = 0, max = 0)", () => {
      const cibleNO2 = { valeurMin: 0, valeurMax: 0 };
      expect(evaluerConformiteMesure(0, cibleNO2)).toBe("conforme");
      expect(evaluerConformiteMesure(0.01, cibleNO2)).toBe("hors_cible_haut");
      expect(evaluerConformiteMesure(0.5, cibleNO2)).toBe("hors_cible_haut");
      expect(evaluerConformiteMesure(-0.1, cibleNO2)).toBe("hors_cible_bas");
    });

    it("évalue les bornes unilatérales (min seule pour KH, max seule pour température) et l'absence de borne", () => {
      // KH >= 4
      const cibleKH = { valeurMin: 4, valeurMax: null };
      expect(evaluerConformiteMesure(3.9, cibleKH)).toBe("hors_cible_bas");
      expect(evaluerConformiteMesure(4, cibleKH)).toBe("conforme");
      expect(evaluerConformiteMesure(12, cibleKH)).toBe("conforme");

      // Température <= 30
      const cibleTemp = { valeurMin: null, valeurMax: 30 };
      expect(evaluerConformiteMesure(8, cibleTemp)).toBe("conforme");
      expect(evaluerConformiteMesure(30, cibleTemp)).toBe("conforme");
      expect(evaluerConformiteMesure(30.5, cibleTemp)).toBe("hors_cible_haut");

      // Aucune borne définie
      expect(
        evaluerConformiteMesure(999, { valeurMin: null, valeurMax: null }),
      ).toBe("conforme");
    });
  });
});
