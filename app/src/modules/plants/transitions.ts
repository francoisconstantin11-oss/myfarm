import type { EtatPlant } from "@/db/schema/00-enums";
import {
  TRANSITIONS_ETAT_GROUPE,
  TRANSITIONS_ETAT_PLANT,
} from "@/shared/domain/constants";
import { InvalidTransitionError } from "@/shared/errors";

/**
 * Retourne la liste des états atteignables depuis `etatCourant` pour un `Plant`.
 */
export function transitionsAutoriseesPlant(
  etatCourant: EtatPlant,
): readonly EtatPlant[] {
  return TRANSITIONS_ETAT_PLANT[etatCourant];
}

/**
 * Retourne la liste des états atteignables depuis `etatCourant` pour un `Groupe de plants`.
 */
export function transitionsAutoriseesGroupe(
  etatCourant: EtatPlant,
): readonly EtatPlant[] {
  return TRANSITIONS_ETAT_GROUPE[etatCourant];
}

/**
 * Indique si la transition `etatCourant → nouvelEtat` est autorisée pour un `Plant`.
 */
export function estTransitionPlantValide(
  etatCourant: EtatPlant,
  nouvelEtat: EtatPlant,
): boolean {
  return TRANSITIONS_ETAT_PLANT[etatCourant].includes(nouvelEtat);
}

/**
 * Indique si la transition `etatCourant → nouvelEtat` est autorisée pour un `Groupe de plants`.
 */
export function estTransitionGroupeValide(
  etatCourant: EtatPlant,
  nouvelEtat: EtatPlant,
): boolean {
  return TRANSITIONS_ETAT_GROUPE[etatCourant].includes(nouvelEtat);
}

/**
 * Vérifie que la transition d'état d'un `Plant` est légale selon le modèle métier
 * (`design/1-entité/03-plants.md`). Lève `InvalidTransitionError` dans le cas contraire.
 */
export function verifierTransitionPlant(
  etatCourant: EtatPlant,
  nouvelEtat: EtatPlant,
): void {
  if (!estTransitionPlantValide(etatCourant, nouvelEtat)) {
    const autorisees = transitionsAutoriseesPlant(etatCourant);
    const suffixe =
      autorisees.length > 0
        ? `Transitions autorisées : ${autorisees.join(", ")}.`
        : "Cet état est terminal : aucune transition supplémentaire n'est autorisée.";

    throw new InvalidTransitionError(
      `Transition d'état interdite pour un plant : « ${etatCourant} » → « ${nouvelEtat} ». ${suffixe}`,
      {
        entite: "plant",
        etatCourant,
        nouvelEtat,
        transitionsAutorisees: autorisees,
      },
    );
  }
}

/**
 * Vérifie que la transition d'état d'un `Groupe de plants` (semis direct) est légale.
 * Lève `InvalidTransitionError` dans le cas contraire.
 */
export function verifierTransitionGroupe(
  etatCourant: EtatPlant,
  nouvelEtat: EtatPlant,
): void {
  if (!estTransitionGroupeValide(etatCourant, nouvelEtat)) {
    const autorisees = transitionsAutoriseesGroupe(etatCourant);
    const suffixe =
      autorisees.length > 0
        ? `Transitions autorisées : ${autorisees.join(", ")}.`
        : "Cet état est terminal : aucune transition supplémentaire n'est autorisée.";

    throw new InvalidTransitionError(
      `Transition d'état interdite pour un groupe de plants : « ${etatCourant} » → « ${nouvelEtat} ». ${suffixe}`,
      {
        entite: "groupe",
        etatCourant,
        nouvelEtat,
        transitionsAutorisees: autorisees,
      },
    );
  }
}
