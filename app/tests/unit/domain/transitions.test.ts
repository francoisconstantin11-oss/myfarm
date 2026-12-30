import { describe, expect, it } from "vitest";
import { ETATS_PLANT, type EtatPlant } from "@/db/schema/00-enums";
import {
  estTransitionGroupeValide,
  estTransitionPlantValide,
  transitionsAutoriseesGroupe,
  transitionsAutoriseesPlant,
  verifierTransitionGroupe,
  verifierTransitionPlant,
} from "@/modules/plants/transitions";
import {
  TRANSITIONS_ETAT_GROUPE,
  TRANSITIONS_ETAT_PLANT,
} from "@/shared/domain/constants";
import { InvalidTransitionError } from "@/shared/errors";

describe("Matrice complète des transitions d'état — Plant & Groupe de plants", () => {
  const MATRICE_ATTENDUE_PLANT: Record<EtatPlant, readonly EtatPlant[]> = {
    semé: ["germé", "arraché"],
    germé: ["en croissance", "arraché"],
    "en croissance": ["récoltable", "en production de graines", "arraché"],
    récoltable: ["en production de graines", "arraché"],
    "en production de graines": ["arraché"],
    arraché: [],
  };

  const MATRICE_ATTENDUE_GROUPE: Record<EtatPlant, readonly EtatPlant[]> = {
    semé: ["germé", "en croissance", "arraché"],
    germé: ["en croissance", "arraché"],
    "en croissance": ["récoltable", "arraché"],
    récoltable: ["arraché"],
    "en production de graines": [],
    arraché: [],
  };

  it("couvre exactement les 6 états du modèle métier", () => {
    expect(ETATS_PLANT).toEqual([
      "semé",
      "germé",
      "en croissance",
      "récoltable",
      "en production de graines",
      "arraché",
    ]);
    expect(Object.keys(TRANSITIONS_ETAT_PLANT).sort()).toEqual(
      [...ETATS_PLANT].sort(),
    );
    expect(Object.keys(TRANSITIONS_ETAT_GROUPE).sort()).toEqual(
      [...ETATS_PLANT].sort(),
    );
  });

  describe("Plant individuel (semis plateau & plant acheté) — matrice 6×6 exhaustive", () => {
    for (const source of ETATS_PLANT) {
      for (const cible of ETATS_PLANT) {
        const attenduValide = MATRICE_ATTENDUE_PLANT[source].includes(cible);

        it(`${source} → ${cible} doit être ${attenduValide ? "autorisée" : "interdite"}`, () => {
          expect(estTransitionPlantValide(source, cible)).toBe(attenduValide);
          expect(transitionsAutoriseesPlant(source)).toEqual(
            MATRICE_ATTENDUE_PLANT[source],
          );

          if (attenduValide) {
            expect(() => verifierTransitionPlant(source, cible)).not.toThrow();
          } else {
            expect(() => verifierTransitionPlant(source, cible)).toThrow(
              InvalidTransitionError,
            );

            try {
              verifierTransitionPlant(source, cible);
            } catch (err) {
              expect(err).toBeInstanceOf(InvalidTransitionError);
              const e = err as InvalidTransitionError;
              expect(e.code).toBe("TRANSITION_INTERDITE");
              expect(e.statusCode).toBe(422);
              expect(e.details).toMatchObject({
                entite: "plant",
                etatCourant: source,
                nouvelEtat: cible,
                transitionsAutorisees: MATRICE_ATTENDUE_PLANT[source],
              });
              if (source === "arraché") {
                expect(e.message).toContain("terminal");
              } else {
                expect(e.message).toContain("Transitions autorisées");
              }
            }
          }
        });
      }
    }
  });

  describe("Groupe de plants (semis direct) — matrice 6×6 exhaustive", () => {
    for (const source of ETATS_PLANT) {
      for (const cible of ETATS_PLANT) {
        const attenduValide = MATRICE_ATTENDUE_GROUPE[source].includes(cible);

        it(`${source} → ${cible} doit être ${attenduValide ? "autorisée" : "interdite"}`, () => {
          expect(estTransitionGroupeValide(source, cible)).toBe(attenduValide);
          expect(transitionsAutoriseesGroupe(source)).toEqual(
            MATRICE_ATTENDUE_GROUPE[source],
          );

          if (attenduValide) {
            expect(() => verifierTransitionGroupe(source, cible)).not.toThrow();
          } else {
            expect(() => verifierTransitionGroupe(source, cible)).toThrow(
              InvalidTransitionError,
            );

            try {
              verifierTransitionGroupe(source, cible);
            } catch (err) {
              expect(err).toBeInstanceOf(InvalidTransitionError);
              const e = err as InvalidTransitionError;
              expect(e.code).toBe("TRANSITION_INTERDITE");
              expect(e.statusCode).toBe(422);
              expect(e.details).toMatchObject({
                entite: "groupe",
                etatCourant: source,
                nouvelEtat: cible,
                transitionsAutorisees: MATRICE_ATTENDUE_GROUPE[source],
              });
            }
          }
        });
      }
    }
  });

  describe("Parcours de cycle de vie et invariants critiques", () => {
    it("valide le cycle nominal d'un plant semé en plateau (avec production de graines)", () => {
      const parcours: EtatPlant[] = [
        "semé",
        "germé",
        "en croissance",
        "récoltable",
        "en production de graines",
        "arraché",
      ];
      for (let i = 0; i < parcours.length - 1; i++) {
        expect(() =>
          verifierTransitionPlant(parcours[i]!, parcours[i + 1]!),
        ).not.toThrow();
      }
    });

    it("valide le cycle nominal d'un plant acheté (démarre directement en croissance)", () => {
      const parcours: EtatPlant[] = [
        "en croissance",
        "récoltable",
        "arraché",
      ];
      for (let i = 0; i < parcours.length - 1; i++) {
        expect(() =>
          verifierTransitionPlant(parcours[i]!, parcours[i + 1]!),
        ).not.toThrow();
      }
      // Un plant acheté en croissance ne peut jamais revenir à semé ou germé
      expect(() => verifierTransitionPlant("en croissance", "semé")).toThrow(
        InvalidTransitionError,
      );
      expect(() => verifierTransitionPlant("en croissance", "germé")).toThrow(
        InvalidTransitionError,
      );
    });

    it("valide les parcours d'un groupe en semis direct (passage direct semé → en croissance ou via germé)", () => {
      expect(() =>
        verifierTransitionGroupe("semé", "en croissance"),
      ).not.toThrow();
      expect(() =>
        verifierTransitionGroupe("en croissance", "récoltable"),
      ).not.toThrow();
      expect(() =>
        verifierTransitionGroupe("récoltable", "arraché"),
      ).not.toThrow();

      // Mais interdit pour un plant plateau (doit germer puis être repiqué)
      expect(() => verifierTransitionPlant("semé", "en croissance")).toThrow(
        InvalidTransitionError,
      );
    });

    it("rejette explicitement les sauts interdits, boucles et sorties de l'état terminal arraché", () => {
      // semé → récoltable interdit partout
      expect(() => verifierTransitionPlant("semé", "récoltable")).toThrow(
        InvalidTransitionError,
      );
      expect(() => verifierTransitionGroupe("semé", "récoltable")).toThrow(
        InvalidTransitionError,
      );

      // Aucune auto-transition autorisée
      for (const etat of ETATS_PLANT) {
        expect(() => verifierTransitionPlant(etat, etat)).toThrow(
          InvalidTransitionError,
        );
        expect(() => verifierTransitionGroupe(etat, etat)).toThrow(
          InvalidTransitionError,
        );
      }

      // arraché est strictement terminal pour tous les états cibles
      for (const cible of ETATS_PLANT) {
        expect(() => verifierTransitionPlant("arraché", cible)).toThrow(
          InvalidTransitionError,
        );
        expect(() => verifierTransitionGroupe("arraché", cible)).toThrow(
          InvalidTransitionError,
        );
      }
    });
  });
});
