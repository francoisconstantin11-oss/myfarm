import type {
  TypeEmplacementAdapte,
  UniteRecolte,
} from "../schema/00-enums";

export interface CultureSeedDef {
  nom: string;
  uniteRecolte: UniteRecolte;
  /** Supports par ordre de préférence (index 0 => preference = 1) */
  supports: readonly TypeEmplacementAdapte[];
}

const T: TypeEmplacementAdapte = "godet";
const B: TypeEmplacementAdapte = "zone de bac";
const S: TypeEmplacementAdapte = "seau";

/**
 * Les 55 cultures de référence issues de `design/0-contexte/05-associations-cultures-emplacements.md`.
 * Mapping : T (Tour) → godet, B (Bac) → zone de bac, S (Seau) → seau.
 */
export const CULTURES_EMPLACEMENTS_SEED: readonly CultureSeedDef[] = [
  // Aromatiques (17)
  { nom: "Aneth", uniteRecolte: "g", supports: [T, B] },
  { nom: "Basilic", uniteRecolte: "g", supports: [T, B] },
  { nom: "Céleri", uniteRecolte: "pièce", supports: [T, B] },
  { nom: "Cerfeuil", uniteRecolte: "g", supports: [T, B] },
  { nom: "Ciboule / ciboulette", uniteRecolte: "g", supports: [T, B] },
  { nom: "Coriandre", uniteRecolte: "g", supports: [T, B] },
  { nom: "Marjolaine", uniteRecolte: "g", supports: [B, T] },
  { nom: "Mélisse", uniteRecolte: "g", supports: [B, T] },
  { nom: "Menthe", uniteRecolte: "g", supports: [T, B] },
  { nom: "Origan", uniteRecolte: "g", supports: [B, T] },
  { nom: "Oseille", uniteRecolte: "g", supports: [T, B] },
  { nom: "Persil", uniteRecolte: "g", supports: [T, B] },
  { nom: "Pourpier", uniteRecolte: "g", supports: [B, T] },
  { nom: "Romarin", uniteRecolte: "g", supports: [B] },
  { nom: "Sarriette", uniteRecolte: "g", supports: [B] },
  { nom: "Sauge", uniteRecolte: "g", supports: [B] },
  { nom: "Thym", uniteRecolte: "g", supports: [B] },

  // Autres légumes (2)
  { nom: "Fenouil", uniteRecolte: "pièce", supports: [B, T] },
  { nom: "Poireau", uniteRecolte: "pièce", supports: [B] },

  // Salades & légumes-feuilles (10)
  {
    nom: "Laitues (batavia, feuille de chêne, iceberg, lollo, romaine, sucrine…)",
    uniteRecolte: "pièce",
    supports: [T, B],
  },
  {
    nom: "Chicorées (frisée, scarole, pain de sucre…)",
    uniteRecolte: "pièce",
    supports: [T, B],
  },
  { nom: "Épinard", uniteRecolte: "g", supports: [B, T] },
  { nom: "Mâche", uniteRecolte: "g", supports: [B, T] },
  { nom: "Mesclun", uniteRecolte: "g", supports: [B, T] },
  { nom: "Mizuna / moutarde", uniteRecolte: "g", supports: [B, T] },
  { nom: "Pak choï / tatsoï", uniteRecolte: "pièce", supports: [T, B] },
  { nom: "Poirée / blette", uniteRecolte: "g", supports: [T, B] },
  { nom: "Roquette", uniteRecolte: "g", supports: [B, T] },
  { nom: "Cresson", uniteRecolte: "g", supports: [B, T] },

  // Choux (4)
  { nom: "Brocoli", uniteRecolte: "pièce", supports: [B, S] },
  { nom: "Chou-fleur", uniteRecolte: "pièce", supports: [B, S] },
  { nom: "Chou kale", uniteRecolte: "g", supports: [B, S, T] },
  { nom: "Chou-rave", uniteRecolte: "pièce", supports: [B, S, T] },

  // Légumes-fruits (8)
  { nom: "Aubergine", uniteRecolte: "pièce", supports: [S, B] },
  { nom: "Concombre", uniteRecolte: "pièce", supports: [S, B, T] },
  { nom: "Cornichon", uniteRecolte: "g", supports: [S, B, T] },
  { nom: "Courgette", uniteRecolte: "pièce", supports: [B, S] },
  { nom: "Piment", uniteRecolte: "g", supports: [T, S, B] },
  { nom: "Poivron", uniteRecolte: "pièce", supports: [S, B, T] },
  { nom: "Tomate", uniteRecolte: "kg", supports: [S, B] },
  { nom: "Tomate cerise", uniteRecolte: "g", supports: [S, B, T] },

  // Fèves, haricots & pois (5)
  { nom: "Fève", uniteRecolte: "g", supports: [B, T] },
  { nom: "Haricot nain", uniteRecolte: "g", supports: [T, B] },
  { nom: "Haricot à rames", uniteRecolte: "g", supports: [T, B] },
  { nom: "Pois", uniteRecolte: "g", supports: [T, B] },
  { nom: "Pois mange-tout", uniteRecolte: "g", supports: [T, B] },

  // Fruits rouges (3)
  { nom: "Fraise", uniteRecolte: "g", supports: [T, B, S] },
  { nom: "Framboise", uniteRecolte: "g", supports: [B, S] },
  { nom: "Mûre", uniteRecolte: "g", supports: [B, S] },

  // Fleurs comestibles (6)
  { nom: "Bégonia", uniteRecolte: "pièce", supports: [T, B] },
  { nom: "Bleuet", uniteRecolte: "pièce", supports: [T, B] },
  { nom: "Bourrache", uniteRecolte: "pièce", supports: [B, T] },
  { nom: "Capucine", uniteRecolte: "pièce", supports: [T, B] },
  { nom: "Pensée / viola / violette", uniteRecolte: "pièce", supports: [T, B] },
  { nom: "Souci / tagète", uniteRecolte: "pièce", supports: [T, B] },
];
