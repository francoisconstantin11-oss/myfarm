pub const NB_BACS: i64 = 3;
pub const NB_TOURS: i64 = 12;
pub const GODETS_PAR_TOUR: i64 = 9;
pub const SEAUX_PAR_TOUR: i64 = 1;
pub const NB_PLATEAUX: i64 = 8;
pub const ALVEOLES_PAR_PLATEAU: i64 = 24;
pub const CAPACITE_BASSIN_LITRES: i64 = 800;
pub const CAPACITE_MAX_GODET: i64 = 1;

pub const SELS_HAUTE_SAISON_DEBUT_MOIS: u32 = 3;
pub const SELS_HAUTE_SAISON_FIN_MOIS: u32 = 10;
pub const SELS_HAUTE_SAISON_SEMAINES: i64 = 2;
pub const SELS_BASSE_SAISON_SEMAINES: i64 = 4;

pub fn transitions_autorisees_plant(etat: &str) -> &'static [&'static str] {
    match etat {
        "semé" => &["germé", "arraché"],
        "germé" => &["en croissance", "arraché"],
        "en croissance" => &["récoltable", "en production de graines", "arraché"],
        "récoltable" => &["en production de graines", "arraché"],
        "en production de graines" => &["arraché"],
        "arraché" => &[],
        _ => &[],
    }
}

pub fn transitions_autorisees_groupe(etat: &str) -> &'static [&'static str] {
    match etat {
        "semé" => &["germé", "en croissance", "arraché"],
        "germé" => &["en croissance", "arraché"],
        "en croissance" => &["récoltable", "arraché"],
        "récoltable" => &["arraché"],
        "en production de graines" => &[],
        "arraché" => &[],
        _ => &[],
    }
}
