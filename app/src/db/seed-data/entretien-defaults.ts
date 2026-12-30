import type {
  ParametreEau,
  TypeConsommable,
  TypeElementAgencement,
} from "../schema/00-enums";

export interface ValeurCibleEauSeed {
  parametre: ParametreEau;
  valeurMin: number | null;
  valeurMax: number | null;
  unite: string;
}

/**
 * Valeurs cibles des paramètres d'eau du bassin MyFarm Passion (800 L).
 * Source : design/0-contexte/04-calendrier-entretien.md
 */
export const VALEURS_CIBLES_EAU_DEFAUT: readonly ValeurCibleEauSeed[] = [
  { parametre: "NO3", valeurMin: 25, valeurMax: 100, unite: "mg/L" },
  { parametre: "pH", valeurMin: 6.5, valeurMax: 7.0, unite: "pH" },
  { parametre: "température", valeurMin: null, valeurMax: 30, unite: "°C" },
  { parametre: "KH", valeurMin: 60, valeurMax: null, unite: "mg/L" },
  { parametre: "NO2", valeurMin: 0, valeurMax: 0, unite: "mg/L" },
];

export interface ConsommableSeed {
  type: TypeConsommable;
  stock: number;
  seuilAlerte: number;
}

export const CONSOMMABLES_DEFAUT: readonly ConsommableSeed[] = [
  { type: "easyplug", stock: 200, seuilAlerte: 50 },
  { type: "plateau", stock: 8, seuilAlerte: 2 },
];

/**
 * Types de tâches par défaut issus du calendrier d'entretien (04-calendrier-entretien.md).
 * Liste contrôlée éditable par l'utilisateur.
 */
export const TYPES_TACHES_DEFAUT: readonly string[] = [
  "Récolte",
  "Contrôle débit d'eau",
  "Contrôle santé des plantes",
  "Nettoyage résidus bassin",
  "Ajustement niveau d'eau",
  "Retrait feuilles mortes",
  "Remplissage distributeur & contrôle pH",
  "Préparation semis & repiquage",
  "Apport de sels minéraux",
  "Gestion température / ventilation",
  "Test bandelette eau",
  "Purge vannes & nettoyage filtre",
  "Nettoyage annuel supports & racines",
  "Serrage structure serre",
  "Autre",
];

/**
 * Motifs de gaspillage par défaut (liste contrôlée éditable par l'utilisateur).
 */
export const MOTIFS_GASPILLAGE_DEFAUT: readonly string[] = [
  "Surplus non consommé",
  "Flétrissement / pourriture",
  "Maladie / nuisibles",
  "Montée en graines non souhaitée",
  "Dégât thermique (gel / chaleur)",
  "Autre",
];

export interface AgencementVisuelSeed {
  typeElement: TypeElementAgencement;
  codeElement: string;
  x: number;
  y: number;
  largeur: number;
  hauteur: number;
  orientation: number;
  label: string;
}

/**
 * Agencement visuel par défaut (repère SVG 1000 × 700) :
 * - 6 tours T1–T6 à gauche
 * - 6 tours T7–T12 à droite
 * - 3 bacs horizontaux B1–B3 au centre
 * - Bassin bois 800 L au fond
 */
export const AGENCEMENT_VISUEL_DEFAUT: readonly AgencementVisuelSeed[] = [
  // 6 tours à gauche (T1..T6)
  { typeElement: "tour", codeElement: "T1", x: 60, y: 60, largeur: 84, hauteur: 78, orientation: 0, label: "Tour T1" },
  { typeElement: "tour", codeElement: "T2", x: 60, y: 156, largeur: 84, hauteur: 78, orientation: 0, label: "Tour T2" },
  { typeElement: "tour", codeElement: "T3", x: 60, y: 252, largeur: 84, hauteur: 78, orientation: 0, label: "Tour T3" },
  { typeElement: "tour", codeElement: "T4", x: 60, y: 348, largeur: 84, hauteur: 78, orientation: 0, label: "Tour T4" },
  { typeElement: "tour", codeElement: "T5", x: 60, y: 444, largeur: 84, hauteur: 78, orientation: 0, label: "Tour T5" },
  { typeElement: "tour", codeElement: "T6", x: 60, y: 540, largeur: 84, hauteur: 78, orientation: 0, label: "Tour T6" },

  // 6 tours à droite (T7..T12)
  { typeElement: "tour", codeElement: "T7", x: 856, y: 60, largeur: 84, hauteur: 78, orientation: 0, label: "Tour T7" },
  { typeElement: "tour", codeElement: "T8", x: 856, y: 156, largeur: 84, hauteur: 78, orientation: 0, label: "Tour T8" },
  { typeElement: "tour", codeElement: "T9", x: 856, y: 252, largeur: 84, hauteur: 78, orientation: 0, label: "Tour T9" },
  { typeElement: "tour", codeElement: "T10", x: 856, y: 348, largeur: 84, hauteur: 78, orientation: 0, label: "Tour T10" },
  { typeElement: "tour", codeElement: "T11", x: 856, y: 444, largeur: 84, hauteur: 78, orientation: 0, label: "Tour T11" },
  { typeElement: "tour", codeElement: "T12", x: 856, y: 540, largeur: 84, hauteur: 78, orientation: 0, label: "Tour T12" },

  // 3 bacs horizontaux au centre (B1..B3)
  { typeElement: "bac", codeElement: "B1", x: 240, y: 80, largeur: 520, hauteur: 100, orientation: 0, label: "Bac B1 (100×40 cm)" },
  { typeElement: "bac", codeElement: "B2", x: 240, y: 215, largeur: 520, hauteur: 100, orientation: 0, label: "Bac B2 (100×40 cm)" },
  { typeElement: "bac", codeElement: "B3", x: 240, y: 350, largeur: 520, hauteur: 100, orientation: 0, label: "Bac B3 (100×40 cm)" },

  // Bassin bois 800 L au fond
  { typeElement: "bassin", codeElement: "BASSIN", x: 240, y: 500, largeur: 520, hauteur: 130, orientation: 0, label: "Bassin bois 800 L" },
];
