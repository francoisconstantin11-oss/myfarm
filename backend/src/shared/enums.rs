use serde::{Deserialize, Serialize};
use crate::error::{AppError, AppResult};

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PlageDeMois {
    pub debut_mois: i64,
    pub fin_mois: i64,
}

impl PlageDeMois {
    pub fn validate(&self) -> AppResult<()> {
        if !(1..=12).contains(&self.debut_mois) || !(1..=12).contains(&self.fin_mois) {
            return Err(AppError::validation(
                "Les mois d'une plage doivent être compris entre 1 et 12.",
            ));
        }
        Ok(())
    }
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PlageDeDates {
    pub date_debut: String,
    pub date_fin: String,
}

pub const UNITES_RECOLTE: &[&str] = &["g", "kg", "pièce"];
pub const ORIGINES_LOT: &[&str] = &["achat", "production interne"];
pub const TYPES_SEMENCE: &[&str] = &["fertile", "hybride F1"];
pub const UNITES_QUANTITE_GRAINES: &[&str] = &["graines", "grammes"];
pub const TYPES_CONSOMMABLE: &[&str] = &["easyplug", "plateau"];
pub const TYPES_EMPLACEMENT_ADAPTE: &[&str] = &["godet", "seau", "zone de bac"];

pub const TYPES_EMPLACEMENT: &[&str] = &["godet", "seau", "alvéole", "zone de bac"];
pub const STATUTS_PLATEAU: &[&str] = &["occupé", "disponible"];
pub const LIEUX: &[&str] = &["serre", "maison"];
pub const EXPOSITIONS: &[&str] = &["noir", "lumière"];
pub const STATUTS_PLACEMENT: &[&str] = &["suggéré", "validé"];

pub const ETATS_PLANT: &[&str] = &[
    "semé",
    "germé",
    "en croissance",
    "récoltable",
    "en production de graines",
    "arraché",
];
pub const ORIGINES_PLANT: &[&str] = &["semis", "achat"];

pub const TYPES_RECOLTE: &[&str] = &["unique", "successive"];

pub const STATUTS_TACHE: &[&str] = &["à faire", "faite", "annulée"];
pub const CIBLES_TACHE: &[&str] = &["plant", "groupe", "système"];
pub const PARAMETRES_EAU: &[&str] = &["NO3", "pH", "température", "KH", "NO2"];
pub const TYPES_TEST_EAU: &[&str] = &["bandelette", "goutte", "numérique"];

pub const MODES_SEMIS: &[&str] = &["plateau", "direct"];
pub const STATUTS_PLAN_SEMIS: &[&str] = &["planifié", "réalisé", "annulé"];
pub const STATUTS_VALIDATION: &[&str] = &["en attente", "validé", "rejeté"];

pub const TYPES_OPERATION: &[&str] = &[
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
];

pub const TYPES_ACHAT: &[&str] = &["plant", "graine"];
pub const UNITES_ACHAT: &[&str] = &["graines", "grammes", "plants"];
pub const ORIGINES_ACHAT: &[&str] = &["planification", "manuel"];
pub const STATUTS_ACHAT: &[&str] = &["à acheter", "acheté"];

pub const TYPES_ELEMENT_AGENCEMENT: &[&str] = &["tour", "bac", "bassin"];

pub fn validate_enum(value: &str, allowed: &[&str], label: &str) -> AppResult<()> {
    if allowed.contains(&value) {
        Ok(())
    } else {
        Err(AppError::validation(format!(
            "{label} invalide : « {value} ». Valeurs autorisées : {}.",
            allowed.join(", ")
        )))
    }
}
