import type { EtatPlant } from "@/db/schema/00-enums";

/**
 * Doses indicatives de sels minéraux pour un bassin MyFarm Passion (800 L).
 * Source : design/0-contexte/04-calendrier-entretien.md
 */
export const DOSES_INDICATIVES_SELS_MINERAUX = {
  /** Sulfate de potassium (K) en grammes */
  quantite_k: 50,
  /** Sulfate de magnésium (Mg) en grammes */
  quantite_mg: 50,
  /** Chélate de fer (Fe) en grammes */
  quantite_fe: 2,
  /** Fréquence saisonnière en semaines : mars–octobre = 2 sem., oct.–mars = 4 sem. */
  frequenceSaisonniere: {
    hauteSaison: { debutMois: 3, finMois: 10, semaines: 2 },
    basseSaison: { debutMois: 11, finMois: 2, semaines: 4 },
  },
} as const;

/**
 * Transitions autorisées pour un Plant (individuel, plateau ou acheté).
 * Source : design/1-entité/03-plants.md
 * - semé → germé | arraché
 * - germé → en croissance (repiquage) | arraché
 * - en croissance → récoltable | en production de graines | arraché
 * - récoltable → en production de graines | arraché (reste récoltable après récolte successive)
 * - en production de graines → arraché
 * - arraché → (état terminal)
 */
export const TRANSITIONS_ETAT_PLANT: Readonly<
  Record<EtatPlant, readonly EtatPlant[]>
> = {
  semé: ["germé", "arraché"],
  germé: ["en croissance", "arraché"],
  "en croissance": ["récoltable", "en production de graines", "arraché"],
  récoltable: ["en production de graines", "arraché"],
  "en production de graines": ["arraché"],
  arraché: [],
};

/**
 * Transitions autorisées pour un Groupe de plants (semis direct en bac ou seau).
 * Pas de repiquage : semé → germé → en croissance (passage direct à la germination).
 * Pas de production de graines sur un groupe (suivi individuel requis).
 */
export const TRANSITIONS_ETAT_GROUPE: Readonly<
  Record<EtatPlant, readonly EtatPlant[]>
> = {
  semé: ["germé", "en croissance", "arraché"],
  germé: ["en croissance", "arraché"],
  "en croissance": ["récoltable", "arraché"],
  récoltable: ["arraché"],
  "en production de graines": [],
  arraché: [],
};

export type EtatVisuelEmplacement = EtatPlant | "libre";

export interface StyleEtatVisuel {
  label: string;
  couleur: string;
  fond: string;
  texte: string;
}

export const STYLES_ETATS_PLANT: Readonly<
  Record<EtatVisuelEmplacement, StyleEtatVisuel>
> = {
  libre: {
    label: "Libre",
    couleur: "#E5EBE7",
    fond: "#F4F7F5",
    texte: "#4C6357",
  },
  semé: {
    label: "Semé",
    couleur: "#D98A2B",
    fond: "#FDF3E6",
    texte: "#9A5B13",
  },
  germé: {
    label: "Germé",
    couleur: "#1E88A8",
    fond: "#E6F4F8",
    texte: "#145D73",
  },
  "en croissance": {
    label: "En croissance",
    couleur: "#52A447",
    fond: "#EAF6E8",
    texte: "#2B6624",
  },
  récoltable: {
    label: "Récoltable",
    couleur: "#1F5E3B",
    fond: "#DCEEE3",
    texte: "#16442A",
  },
  "en production de graines": {
    label: "En production de graines",
    couleur: "#8B5CF6",
    fond: "#F2EDFE",
    texte: "#5B21B6",
  },
  arraché: {
    label: "Arraché",
    couleur: "#6B7280",
    fond: "#F3F4F6",
    texte: "#374151",
  },
};

export const STRUCTURE_MYFARM_PASSION = {
  nbBacs: 3,
  nbTours: 12,
  godetsParTour: 9,
  seauxParTour: 1,
  nbPlateaux: 8,
  alveolesParPlateau: 24,
  capaciteBassinLitres: 800,
  capaciteMaxGodet: 1,
} as const;
