import { sql, type SQL } from "drizzle-orm";

/**
 * Helper pour générer une contrainte SQLite CHECK (`col IN (...)`) avec échappement des apostrophes.
 */
export function checkIn(columnName: string, values: readonly string[]): SQL {
  const escaped = values
    .map((v) => `'${v.replaceAll("'", "''")}'`)
    .join(", ");
  return sql.raw(`"${columnName}" IN (${escaped})`);
}

/**
 * Structures partagées (design/1-entité/README.md)
 */
export interface PlageDeMois {
  /** Mois de début (1-12) */
  debut_mois: number;
  /** Mois de fin (1-12) ; si fin_mois < debut_mois, retour sur l'année (ex. oct.–mars) */
  fin_mois: number;
}

export interface PlageDeDates {
  /** Date de début ISO YYYY-MM-DD */
  date_debut: string;
  /** Date de fin ISO YYYY-MM-DD */
  date_fin: string;
}

// ============================================================================
// Domaine 1 — Cultures & Semences (6 listes contrôlées)
// ============================================================================

export const UNITES_RECOLTE = ["g", "kg", "pièce"] as const;
export type UniteRecolte = (typeof UNITES_RECOLTE)[number];

export const ORIGINES_LOT = ["achat", "production interne"] as const;
export type OrigineLot = (typeof ORIGINES_LOT)[number];

export const TYPES_SEMENCE = ["fertile", "hybride F1"] as const;
export type TypeSemence = (typeof TYPES_SEMENCE)[number];

export const UNITES_QUANTITE_GRAINES = ["graines", "grammes"] as const;
export type UniteQuantiteGraines = (typeof UNITES_QUANTITE_GRAINES)[number];

export const TYPES_CONSOMMABLE = ["easyplug", "plateau"] as const;
export type TypeConsommable = (typeof TYPES_CONSOMMABLE)[number];

export const TYPES_EMPLACEMENT_ADAPTE = [
  "godet",
  "seau",
  "zone de bac",
] as const;
export type TypeEmplacementAdapte = (typeof TYPES_EMPLACEMENT_ADAPTE)[number];

// ============================================================================
// Domaine 2 — Emplacements (5 listes contrôlées)
// ============================================================================

export const TYPES_EMPLACEMENT = [
  "godet",
  "seau",
  "alvéole",
  "zone de bac",
] as const;
export type TypeEmplacement = (typeof TYPES_EMPLACEMENT)[number];

export const STATUTS_PLATEAU = ["occupé", "disponible"] as const;
export type StatutPlateau = (typeof STATUTS_PLATEAU)[number];

export const LIEUX = ["serre", "maison"] as const;
export type Lieu = (typeof LIEUX)[number];

export const EXPOSITIONS = ["noir", "lumière"] as const;
export type Exposition = (typeof EXPOSITIONS)[number];

export const STATUTS_PLACEMENT = ["suggéré", "validé"] as const;
export type StatutPlacement = (typeof STATUTS_PLACEMENT)[number];

// ============================================================================
// Domaine 3 — Plants (2 listes contrôlées)
// ============================================================================

export const ETATS_PLANT = [
  "semé",
  "germé",
  "en croissance",
  "récoltable",
  "en production de graines",
  "arraché",
] as const;
export type EtatPlant = (typeof ETATS_PLANT)[number];

export const ORIGINES_PLANT = ["semis", "achat"] as const;
export type OriginePlant = (typeof ORIGINES_PLANT)[number];

// ============================================================================
// Domaine 4 — Récoltes (1 liste contrôlée)
// ============================================================================

export const TYPES_RECOLTE = ["unique", "successive"] as const;
export type TypeRecolte = (typeof TYPES_RECOLTE)[number];

// ============================================================================
// Domaine 5 — Tâches (4 listes contrôlées)
// ============================================================================

export const STATUTS_TACHE = ["à faire", "faite", "annulée"] as const;
export type StatutTache = (typeof STATUTS_TACHE)[number];

export const CIBLES_TACHE = ["plant", "groupe", "système"] as const;
export type CibleTache = (typeof CIBLES_TACHE)[number];

export const PARAMETRES_EAU = [
  "NO3",
  "pH",
  "température",
  "KH",
  "NO2",
] as const;
export type ParametreEau = (typeof PARAMETRES_EAU)[number];

export const TYPES_TEST_EAU = ["bandelette", "goutte", "numérique"] as const;
export type TypeTestEau = (typeof TYPES_TEST_EAU)[number];

// ============================================================================
// Domaine 6 — Planification (3 listes contrôlées)
// ============================================================================

export const MODES_SEMIS = ["plateau", "direct"] as const;
export type ModeSemis = (typeof MODES_SEMIS)[number];

export const STATUTS_PLAN_SEMIS = ["planifié", "réalisé", "annulé"] as const;
export type StatutPlanSemis = (typeof STATUTS_PLAN_SEMIS)[number];

export const STATUTS_VALIDATION = ["en attente", "validé", "rejeté"] as const;
export type StatutValidation = (typeof STATUTS_VALIDATION)[number];

// ============================================================================
// Domaine 7 — Traçabilité & Amélioration continue (1 liste contrôlée)
// ============================================================================

export const TYPES_OPERATION = [
  "semis",
  "germination",
  "déplacement",
  "repiquage",
  "récolte",
  "arrachage",
  "production de graines",
  "achat",
  "maintenance",
  "distribution d'alimentation",
  "apport de sels minéraux",
  "mesure d'eau",
  "note libre",
] as const;
export type TypeOperation = (typeof TYPES_OPERATION)[number];

// ============================================================================
// Domaine 8 — Achat (4 listes contrôlées)
// ============================================================================

export const TYPES_ACHAT = ["plant", "graine"] as const;
export type TypeAchat = (typeof TYPES_ACHAT)[number];

export const UNITES_ACHAT = ["graines", "grammes", "plants"] as const;
export type UniteAchat = (typeof UNITES_ACHAT)[number];

export const ORIGINES_ACHAT = ["planification", "manuel"] as const;
export type OrigineAchat = (typeof ORIGINES_ACHAT)[number];

export const STATUTS_ACHAT = ["à acheter", "acheté"] as const;
export type StatutAchat = (typeof STATUTS_ACHAT)[number];

// ============================================================================
// Technique UI — Agencement visuel
// ============================================================================

export const TYPES_ELEMENT_AGENCEMENT = ["tour", "bac", "bassin"] as const;
export type TypeElementAgencement = (typeof TYPES_ELEMENT_AGENCEMENT)[number];
