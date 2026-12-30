pub struct CultureSeedDef {
    pub nom: &'static str,
    pub unite_recolte: &'static str,
    pub supports: &'static [&'static str],
}

const T: &str = "godet";
const B: &str = "zone de bac";
const S: &str = "seau";

/// Les 55 cultures de référence issues de `design/0-contexte/05-associations-cultures-emplacements.md`.
pub const CULTURES_EMPLACEMENTS_SEED: &[CultureSeedDef] = &[
    // Aromatiques (17)
    CultureSeedDef { nom: "Aneth", unite_recolte: "g", supports: &[T, B] },
    CultureSeedDef { nom: "Basilic", unite_recolte: "g", supports: &[T, B] },
    CultureSeedDef { nom: "Céleri", unite_recolte: "pièce", supports: &[T, B] },
    CultureSeedDef { nom: "Cerfeuil", unite_recolte: "g", supports: &[T, B] },
    CultureSeedDef { nom: "Ciboule / ciboulette", unite_recolte: "g", supports: &[T, B] },
    CultureSeedDef { nom: "Coriandre", unite_recolte: "g", supports: &[T, B] },
    CultureSeedDef { nom: "Marjolaine", unite_recolte: "g", supports: &[B, T] },
    CultureSeedDef { nom: "Mélisse", unite_recolte: "g", supports: &[B, T] },
    CultureSeedDef { nom: "Menthe", unite_recolte: "g", supports: &[T, B] },
    CultureSeedDef { nom: "Origan", unite_recolte: "g", supports: &[B, T] },
    CultureSeedDef { nom: "Oseille", unite_recolte: "g", supports: &[T, B] },
    CultureSeedDef { nom: "Persil", unite_recolte: "g", supports: &[T, B] },
    CultureSeedDef { nom: "Pourpier", unite_recolte: "g", supports: &[B, T] },
    CultureSeedDef { nom: "Romarin", unite_recolte: "g", supports: &[B] },
    CultureSeedDef { nom: "Sarriette", unite_recolte: "g", supports: &[B] },
    CultureSeedDef { nom: "Sauge", unite_recolte: "g", supports: &[B] },
    CultureSeedDef { nom: "Thym", unite_recolte: "g", supports: &[B] },
    // Autres légumes (2)
    CultureSeedDef { nom: "Fenouil", unite_recolte: "pièce", supports: &[B, T] },
    CultureSeedDef { nom: "Poireau", unite_recolte: "pièce", supports: &[B] },
    // Salades & légumes-feuilles (10)
    CultureSeedDef {
        nom: "Laitues (batavia, feuille de chêne, iceberg, lollo, romaine, sucrine…)",
        unite_recolte: "pièce",
        supports: &[T, B],
    },
    CultureSeedDef {
        nom: "Chicorées (frisée, scarole, pain de sucre…)",
        unite_recolte: "pièce",
        supports: &[T, B],
    },
    CultureSeedDef { nom: "Épinard", unite_recolte: "g", supports: &[B, T] },
    CultureSeedDef { nom: "Mâche", unite_recolte: "g", supports: &[B, T] },
    CultureSeedDef { nom: "Mesclun", unite_recolte: "g", supports: &[B, T] },
    CultureSeedDef { nom: "Mizuna / moutarde", unite_recolte: "g", supports: &[B, T] },
    CultureSeedDef { nom: "Pak choï / tatsoï", unite_recolte: "pièce", supports: &[T, B] },
    CultureSeedDef { nom: "Poirée / blette", unite_recolte: "g", supports: &[T, B] },
    CultureSeedDef { nom: "Roquette", unite_recolte: "g", supports: &[B, T] },
    CultureSeedDef { nom: "Cresson", unite_recolte: "g", supports: &[B, T] },
    // Choux (4)
    CultureSeedDef { nom: "Brocoli", unite_recolte: "pièce", supports: &[B, S] },
    CultureSeedDef { nom: "Chou-fleur", unite_recolte: "pièce", supports: &[B, S] },
    CultureSeedDef { nom: "Chou kale", unite_recolte: "g", supports: &[B, S, T] },
    CultureSeedDef { nom: "Chou-rave", unite_recolte: "pièce", supports: &[B, S, T] },
    // Légumes-fruits (8)
    CultureSeedDef { nom: "Aubergine", unite_recolte: "pièce", supports: &[S, B] },
    CultureSeedDef { nom: "Concombre", unite_recolte: "pièce", supports: &[S, B, T] },
    CultureSeedDef { nom: "Cornichon", unite_recolte: "g", supports: &[S, B, T] },
    CultureSeedDef { nom: "Courgette", unite_recolte: "pièce", supports: &[B, S] },
    CultureSeedDef { nom: "Piment", unite_recolte: "g", supports: &[T, S, B] },
    CultureSeedDef { nom: "Poivron", unite_recolte: "pièce", supports: &[S, B, T] },
    CultureSeedDef { nom: "Tomate", unite_recolte: "kg", supports: &[S, B] },
    CultureSeedDef { nom: "Tomate cerise", unite_recolte: "g", supports: &[S, B, T] },
    // Fèves, haricots & pois (5)
    CultureSeedDef { nom: "Fève", unite_recolte: "g", supports: &[B, T] },
    CultureSeedDef { nom: "Haricot nain", unite_recolte: "g", supports: &[T, B] },
    CultureSeedDef { nom: "Haricot à rames", unite_recolte: "g", supports: &[T, B] },
    CultureSeedDef { nom: "Pois", unite_recolte: "g", supports: &[T, B] },
    CultureSeedDef { nom: "Pois mange-tout", unite_recolte: "g", supports: &[T, B] },
    // Fruits rouges (3)
    CultureSeedDef { nom: "Fraise", unite_recolte: "g", supports: &[T, B, S] },
    CultureSeedDef { nom: "Framboise", unite_recolte: "g", supports: &[B, S] },
    CultureSeedDef { nom: "Mûre", unite_recolte: "g", supports: &[B, S] },
    // Fleurs comestibles (6)
    CultureSeedDef { nom: "Bégonia", unite_recolte: "pièce", supports: &[T, B] },
    CultureSeedDef { nom: "Bleuet", unite_recolte: "pièce", supports: &[T, B] },
    CultureSeedDef { nom: "Bourrache", unite_recolte: "pièce", supports: &[B, T] },
    CultureSeedDef { nom: "Capucine", unite_recolte: "pièce", supports: &[T, B] },
    CultureSeedDef { nom: "Pensée / viola / violette", unite_recolte: "pièce", supports: &[T, B] },
    CultureSeedDef { nom: "Souci / tagète", unite_recolte: "pièce", supports: &[T, B] },
];

pub struct ValeurCibleEauSeed {
    pub parametre: &'static str,
    pub valeur_min: Option<f64>,
    pub valeur_max: Option<f64>,
    pub unite: &'static str,
}

pub const VALEURS_CIBLES_EAU_DEFAUT: &[ValeurCibleEauSeed] = &[
    ValeurCibleEauSeed { parametre: "NO3", valeur_min: Some(25.0), valeur_max: Some(100.0), unite: "mg/L" },
    ValeurCibleEauSeed { parametre: "pH", valeur_min: Some(6.5), valeur_max: Some(7.0), unite: "pH" },
    ValeurCibleEauSeed { parametre: "température", valeur_min: None, valeur_max: Some(30.0), unite: "°C" },
    ValeurCibleEauSeed { parametre: "KH", valeur_min: Some(60.0), valeur_max: None, unite: "mg/L" },
    ValeurCibleEauSeed { parametre: "NO2", valeur_min: Some(0.0), valeur_max: Some(0.0), unite: "mg/L" },
];

pub struct ConsommableSeed {
    pub type_conso: &'static str,
    pub stock: i64,
    pub seuil_alerte: i64,
}

pub const CONSOMMABLES_DEFAUT: &[ConsommableSeed] = &[
    ConsommableSeed { type_conso: "easyplug", stock: 200, seuil_alerte: 50 },
    ConsommableSeed { type_conso: "plateau", stock: 8, seuil_alerte: 2 },
];

pub const TYPES_TACHES_DEFAUT: &[&str] = &[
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

pub const MOTIFS_GASPILLAGE_DEFAUT: &[&str] = &[
    "Surplus non consommé",
    "Flétrissement / pourriture",
    "Maladie / nuisibles",
    "Montée en graines non souhaitée",
    "Dégât thermique (gel / chaleur)",
    "Autre",
];

pub struct AgencementVisuelSeed {
    pub type_element: &'static str,
    pub code_element: &'static str,
    pub x: f64,
    pub y: f64,
    pub largeur: f64,
    pub hauteur: f64,
    pub orientation: f64,
    pub label: &'static str,
}

pub const AGENCEMENT_VISUEL_DEFAUT: &[AgencementVisuelSeed] = &[
    AgencementVisuelSeed { type_element: "tour", code_element: "T1", x: 60.0, y: 60.0, largeur: 84.0, hauteur: 78.0, orientation: 0.0, label: "Tour T1" },
    AgencementVisuelSeed { type_element: "tour", code_element: "T2", x: 60.0, y: 156.0, largeur: 84.0, hauteur: 78.0, orientation: 0.0, label: "Tour T2" },
    AgencementVisuelSeed { type_element: "tour", code_element: "T3", x: 60.0, y: 252.0, largeur: 84.0, hauteur: 78.0, orientation: 0.0, label: "Tour T3" },
    AgencementVisuelSeed { type_element: "tour", code_element: "T4", x: 60.0, y: 348.0, largeur: 84.0, hauteur: 78.0, orientation: 0.0, label: "Tour T4" },
    AgencementVisuelSeed { type_element: "tour", code_element: "T5", x: 60.0, y: 444.0, largeur: 84.0, hauteur: 78.0, orientation: 0.0, label: "Tour T5" },
    AgencementVisuelSeed { type_element: "tour", code_element: "T6", x: 60.0, y: 540.0, largeur: 84.0, hauteur: 78.0, orientation: 0.0, label: "Tour T6" },
    AgencementVisuelSeed { type_element: "tour", code_element: "T7", x: 856.0, y: 60.0, largeur: 84.0, hauteur: 78.0, orientation: 0.0, label: "Tour T7" },
    AgencementVisuelSeed { type_element: "tour", code_element: "T8", x: 856.0, y: 156.0, largeur: 84.0, hauteur: 78.0, orientation: 0.0, label: "Tour T8" },
    AgencementVisuelSeed { type_element: "tour", code_element: "T9", x: 856.0, y: 252.0, largeur: 84.0, hauteur: 78.0, orientation: 0.0, label: "Tour T9" },
    AgencementVisuelSeed { type_element: "tour", code_element: "T10", x: 856.0, y: 348.0, largeur: 84.0, hauteur: 78.0, orientation: 0.0, label: "Tour T10" },
    AgencementVisuelSeed { type_element: "tour", code_element: "T11", x: 856.0, y: 444.0, largeur: 84.0, hauteur: 78.0, orientation: 0.0, label: "Tour T11" },
    AgencementVisuelSeed { type_element: "tour", code_element: "T12", x: 856.0, y: 540.0, largeur: 84.0, hauteur: 78.0, orientation: 0.0, label: "Tour T12" },
    AgencementVisuelSeed { type_element: "bac", code_element: "B1", x: 240.0, y: 80.0, largeur: 520.0, hauteur: 100.0, orientation: 0.0, label: "Bac B1 (100×40 cm)" },
    AgencementVisuelSeed { type_element: "bac", code_element: "B2", x: 240.0, y: 215.0, largeur: 520.0, hauteur: 100.0, orientation: 0.0, label: "Bac B2 (100×40 cm)" },
    AgencementVisuelSeed { type_element: "bac", code_element: "B3", x: 240.0, y: 350.0, largeur: 520.0, hauteur: 100.0, orientation: 0.0, label: "Bac B3 (100×40 cm)" },
    AgencementVisuelSeed { type_element: "bassin", code_element: "BASSIN", x: 240.0, y: 500.0, largeur: 520.0, hauteur: 130.0, orientation: 0.0, label: "Bassin bois 800 L" },
];
