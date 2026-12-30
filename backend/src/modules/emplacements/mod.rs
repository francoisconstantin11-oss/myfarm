use std::collections::{HashMap, HashSet};
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use serde_json::json;

use crate::db::with_savepoint;
use crate::error::{AppError, AppResult};
use crate::shared::constants::{ALVEOLES_PAR_PLATEAU, CAPACITE_MAX_GODET, GODETS_PAR_TOUR};
use crate::shared::dates::{compare_numero_naturel, now_iso_utc, today_iso, validate_iso_date};
use crate::shared::enums::{
    validate_enum, EXPOSITIONS, LIEUX, PARAMETRES_EAU, STATUTS_PLACEMENT,
    TYPES_ELEMENT_AGENCEMENT, TYPES_EMPLACEMENT,
};

pub const MOIS_SAISON_FROIDE_DEFAUT: &[u32] = &[11, 12, 1, 2];
pub const SEUIL_TEMPERATURE_MAISON_DEFAUT: f64 = 18.0;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BacRecord {
    pub id: i64,
    pub numero: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TourRecord {
    pub id: i64,
    pub numero: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlateauSemisRecord {
    pub id: i64,
    pub numero: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EmplacementRecord {
    pub id: i64,
    #[serde(rename = "type")]
    pub emp_type: String,
    pub tour_id: Option<i64>,
    pub bac_id: Option<i64>,
    pub plateau_id: Option<i64>,
    pub position: Option<i64>,
    pub nom: Option<String>,
    pub ordre: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlacementPlateauVue {
    pub id: i64,
    pub plateau_id: i64,
    pub date: String,
    pub lieu: String,
    pub exposition: String,
    pub statut: String,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgencementVisuelVue {
    pub id: i64,
    pub type_element: String,
    pub code_element: String,
    pub tour_id: Option<i64>,
    pub bac_id: Option<i64>,
    pub x: f64,
    pub y: f64,
    pub largeur: f64,
    pub hauteur: f64,
    pub orientation: f64,
    pub label: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SuggestionPlacementResult {
    pub lieu: String,
    pub exposition: String,
    pub motif: String,
    pub nb_plants_actifs: i64,
    pub nb_plants_germes: i64,
    pub eclairage_requis: bool,
    pub temperature_min_max: Option<f64>,
    pub saison_froide: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BacSummary {
    pub id: i64,
    pub numero: String,
    pub nb_zones: usize,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TourSummary {
    pub id: i64,
    pub numero: String,
    pub nb_godets: usize,
    pub has_seau: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlateauSummary {
    pub id: i64,
    pub numero: String,
    pub statut: String,
    pub nb_alveoles: usize,
    pub nb_alveoles_occupees: usize,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StructureSummary {
    pub bacs: Vec<BacSummary>,
    pub tours: Vec<TourSummary>,
    pub plateaux: Vec<PlateauSummary>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EmplacementListeItem {
    pub id: i64,
    #[serde(rename = "type")]
    pub emp_type: String,
    pub tour_id: Option<i64>,
    pub tour_numero: Option<String>,
    pub bac_id: Option<i64>,
    pub bac_numero: Option<String>,
    pub plateau_id: Option<i64>,
    pub plateau_numero: Option<String>,
    pub position: Option<i64>,
    pub nom: Option<String>,
    pub ordre: Option<i64>,
    pub nb_plants_actifs: usize,
    pub nb_groupes_actifs: usize,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlantActifVue {
    pub id: i64,
    pub emplacement_id: i64,
    pub etat: String,
    pub origine: String,
    pub date_semis: Option<String>,
    pub date_achat: Option<String>,
    pub nombre_graines: Option<i64>,
    pub production_graines: bool,
    pub date_cible_germination: Option<String>,
    pub date_cible_recolte: Option<String>,
    pub variete_id: i64,
    pub variete_nom: String,
    pub culture_id: i64,
    pub culture_nom: String,
    pub unite_recolte: String,
    pub eclairage_germination: Option<bool>,
    pub temperature_germination_min: Option<f64>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GroupeActifVue {
    pub id: i64,
    pub emplacement_id: i64,
    pub etat: String,
    pub date_semis: String,
    pub nombre_graines: i64,
    pub date_cible_germination: Option<String>,
    pub date_cible_recolte: Option<String>,
    pub variete_id: i64,
    pub variete_nom: String,
    pub culture_id: i64,
    pub culture_nom: String,
    pub unite_recolte: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AffectationPlanValideVue {
    pub id: i64,
    pub plan_occupation_id: i64,
    pub emplacement_id: i64,
    pub variete_id: i64,
    pub variete_nom: String,
    pub culture_id: i64,
    pub culture_nom: String,
    pub date_debut: String,
    pub date_fin: String,
    pub justification: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GodetOccupationVue {
    pub id: i64,
    #[serde(rename = "type")]
    pub emp_type: String,
    pub tour_id: i64,
    pub position: i64,
    pub plant_actif: Option<PlantActifVue>,
    pub plants_actifs: Vec<PlantActifVue>,
    pub affectation_plan_valide: Option<AffectationPlanValideVue>,
    pub affectations_plan_valide: Vec<AffectationPlanValideVue>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SeauOccupationVue {
    pub id: i64,
    #[serde(rename = "type")]
    pub emp_type: String,
    pub tour_id: i64,
    pub nom: Option<String>,
    pub plants_actifs: Vec<PlantActifVue>,
    pub groupes_actifs: Vec<GroupeActifVue>,
    pub affectation_plan_valide: Option<AffectationPlanValideVue>,
    pub affectations_plan_valide: Vec<AffectationPlanValideVue>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TourOccupationVue {
    pub id: i64,
    pub numero: String,
    pub godets: Vec<GodetOccupationVue>,
    pub seau: Option<SeauOccupationVue>,
    pub nb_godets_occupes: usize,
    pub nb_godets_total: usize,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ZoneBacOccupationVue {
    pub id: i64,
    #[serde(rename = "type")]
    pub emp_type: String,
    pub bac_id: i64,
    pub nom: String,
    pub ordre: i64,
    pub plants_actifs: Vec<PlantActifVue>,
    pub groupes_actifs: Vec<GroupeActifVue>,
    pub nb_occupants: usize,
    pub affectation_plan_valide: Option<AffectationPlanValideVue>,
    pub affectations_plan_valide: Vec<AffectationPlanValideVue>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BacOccupationVue {
    pub id: i64,
    pub numero: String,
    pub zones: Vec<ZoneBacOccupationVue>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AlveoleOccupationVue {
    pub id: i64,
    #[serde(rename = "type")]
    pub emp_type: String,
    pub plateau_id: i64,
    pub position: i64,
    pub plant_actif: Option<PlantActifVue>,
    pub plants_actifs: Vec<PlantActifVue>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlateauOccupationVue {
    pub id: i64,
    pub numero: String,
    pub statut: String,
    pub nb_alveoles_occupees: usize,
    pub nb_alveoles_total: usize,
    pub placement_courant: Option<PlacementPlateauVue>,
    pub historique_placements: Vec<PlacementPlateauVue>,
    pub suggestion_placement: SuggestionPlacementResult,
    pub alveoles: Vec<AlveoleOccupationVue>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DerniereMesureVue {
    pub id: i64,
    pub date: String,
    pub valeur: f64,
    pub type_test: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CibleEauSimpleVue {
    pub valeur_min: Option<f64>,
    pub valeur_max: Option<f64>,
    pub unite: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MesureParametreBassinVue {
    pub parametre: String,
    pub derniere_mesure: Option<DerniereMesureVue>,
    pub cible: Option<CibleEauSimpleVue>,
    pub conforme: Option<bool>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DernierApportSelsVue {
    pub id: i64,
    pub date: String,
    pub quantite_k: f64,
    pub quantite_mg: f64,
    pub quantite_fe: f64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DernierReglageVue {
    pub id: i64,
    pub date: String,
    pub valeur: f64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DerniereDistributionVue {
    pub id: i64,
    pub date: String,
    pub quantite_chargee: f64,
    pub quantite_distribuee: Option<f64>,
    pub reglage_id: Option<i64>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BassinOccupationVue {
    pub mesures: Vec<MesureParametreBassinVue>,
    pub conforme_global: Option<bool>,
    pub dernier_apport_sels: Option<DernierApportSelsVue>,
    pub dernier_reglage_distributeur: Option<DernierReglageVue>,
    pub derniere_distribution: Option<DerniereDistributionVue>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StatsOccupationSerre {
    pub total_godets: usize,
    pub godets_occupes: usize,
    pub plants_recoltables: usize,
    pub plateaux_disponibles: usize,
    pub total_plateaux: usize,
    pub total_plants_actifs: usize,
    pub total_groupes_actifs: usize,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OccupationSerreVue {
    pub tours: Vec<TourOccupationVue>,
    pub bacs: Vec<BacOccupationVue>,
    pub plateaux: Vec<PlateauOccupationVue>,
    pub bassin: BassinOccupationVue,
    pub agencement: Vec<AgencementVisuelVue>,
    pub stats: StatsOccupationSerre,
}

fn map_emp(r: &rusqlite::Row<'_>) -> rusqlite::Result<EmplacementRecord> {
    Ok(EmplacementRecord {
        id: r.get("id")?,
        emp_type: r.get("type")?,
        tour_id: r.get("tour_id")?,
        bac_id: r.get("bac_id")?,
        plateau_id: r.get("plateau_id")?,
        position: r.get("position")?,
        nom: r.get("nom")?,
        ordre: r.get("ordre")?,
    })
}

fn map_placement(r: &rusqlite::Row<'_>) -> rusqlite::Result<PlacementPlateauVue> {
    Ok(PlacementPlateauVue {
        id: r.get("id")?,
        plateau_id: r.get("plateau_id")?,
        date: r.get("date")?,
        lieu: r.get("lieu")?,
        exposition: r.get("exposition")?,
        statut: r.get("statut")?,
        created_at: r.get("created_at")?,
    })
}

fn map_agencement(r: &rusqlite::Row<'_>) -> rusqlite::Result<AgencementVisuelVue> {
    Ok(AgencementVisuelVue {
        id: r.get("id")?,
        type_element: r.get("type_element")?,
        code_element: r.get("code_element")?,
        tour_id: r.get("tour_id")?,
        bac_id: r.get("bac_id")?,
        x: r.get("x")?,
        y: r.get("y")?,
        largeur: r.get("largeur")?,
        hauteur: r.get("hauteur")?,
        orientation: r.get("orientation")?,
        label: r.get("label")?,
    })
}

pub fn deriver_statut_plateau(nb_plants_actifs: usize) -> String {
    if nb_plants_actifs > 0 {
        "occupé".to_string()
    } else {
        "disponible".to_string()
    }
}

pub fn calculer_statut_plateau(conn: &Connection, plateau_id: i64) -> AppResult<String> {
    let exists: Option<i64> = conn
        .query_row("SELECT id FROM plateau_semis WHERE id = ?1", params![plateau_id], |r| r.get(0))
        .optional()?;
    if exists.is_none() {
        return Err(AppError::not_found(format!(
            "Plateau de semis #{plateau_id} introuvable."
        )));
    }
    let count: i64 = conn.query_row(
        "SELECT COUNT(*) FROM plant p
         INNER JOIN emplacement e ON p.emplacement_id = e.id
         WHERE e.plateau_id = ?1 AND e.type = 'alvéole' AND p.etat != 'arraché'",
        params![plateau_id],
        |r| r.get(0),
    )?;
    Ok(deriver_statut_plateau(count as usize))
}

pub struct SuggestionPlantInput {
    pub etat: String,
    pub eclairage_germination: Option<bool>,
    pub temperature_germination_min: Option<f64>,
}

pub fn calculer_suggestion_placement_plateau(
    plants: &[SuggestionPlantInput],
    date_reference: Option<&str>,
) -> SuggestionPlacementResult {
    let date_ref = date_reference.map(String::from).unwrap_or_else(today_iso);
    let mois_courant: u32 = date_ref.get(5..7).and_then(|s| s.parse().ok()).unwrap_or(4);
    let is_saison_froide = MOIS_SAISON_FROIDE_DEFAUT.contains(&mois_courant);

    let actifs: Vec<&SuggestionPlantInput> = plants.iter().filter(|p| p.etat != "arraché").collect();
    let nb_germes = actifs.iter().filter(|p| p.etat != "semé").count() as i64;
    let eclairage_requis = actifs.iter().any(|p| p.eclairage_germination == Some(true));

    let mut temp_min_max: Option<f64> = None;
    for p in &actifs {
        if let Some(t) = p.temperature_germination_min {
            temp_min_max = Some(match temp_min_max {
                Some(cur) if cur > t => cur,
                _ => t,
            });
        }
    }

    let (exposition, motif_exp) = if nb_germes > 0 {
        (
            "lumière",
            "Au moins un plant est germé : exposition à la lumière requise pour les premières feuilles.",
        )
    } else if eclairage_requis {
        (
            "lumière",
            "Au moins une variété semée demande de la lumière pour germer.",
        )
    } else if actifs.is_empty() {
        ("noir", "Plateau vide : exposition au noir par défaut.")
    } else {
        (
            "noir",
            "Plants au stade semé sans besoin d'éclairage de germination : exposition au noir.",
        )
    };

    let (lieu, motif_lieu) = if let Some(t) = temp_min_max.filter(|&t| t > SEUIL_TEMPERATURE_MAISON_DEFAUT) {
        (
            "maison",
            format!("Température minimale de germination ({t} °C) > {SEUIL_TEMPERATURE_MAISON_DEFAUT} °C : placement en maison conseillé."),
        )
    } else if is_saison_froide {
        (
            "maison",
            "Saison froide en serre non chauffée : placement en maison conseillé.".to_string(),
        )
    } else {
        (
            "serre",
            "Température et saison compatibles avec la serre.".to_string(),
        )
    };

    SuggestionPlacementResult {
        lieu: lieu.to_string(),
        exposition: exposition.to_string(),
        motif: format!("{motif_exp} {motif_lieu}"),
        nb_plants_actifs: actifs.len() as i64,
        nb_plants_germes: nb_germes,
        eclairage_requis,
        temperature_min_max: temp_min_max,
        saison_froide: is_saison_froide,
    }
}

pub fn suggerer_placement_plateau(
    conn: &Connection,
    plateau_id: i64,
    date_reference: Option<&str>,
) -> AppResult<SuggestionPlacementResult> {
    let exists: Option<i64> = conn
        .query_row("SELECT id FROM plateau_semis WHERE id = ?1", params![plateau_id], |r| r.get(0))
        .optional()?;
    if exists.is_none() {
        return Err(AppError::not_found(format!(
            "Plateau de semis #{plateau_id} introuvable."
        )));
    }
    let mut stmt = conn.prepare(
        "SELECT p.etat, v.eclairage_germination, v.temperature_germination_min
         FROM plant p
         INNER JOIN emplacement e ON p.emplacement_id = e.id
         INNER JOIN variete v ON p.variete_id = v.id
         WHERE e.plateau_id = ?1 AND e.type = 'alvéole' AND p.etat != 'arraché'",
    )?;
    let rows = stmt
        .query_map(params![plateau_id], |r| {
            Ok(SuggestionPlantInput {
                etat: r.get(0)?,
                eclairage_germination: r.get(1)?,
                temperature_germination_min: r.get(2)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    Ok(calculer_suggestion_placement_plateau(&rows, date_reference))
}

pub fn lister_structure(conn: &Connection) -> AppResult<StructureSummary> {
    let mut bacs: Vec<BacRecord> = {
        let mut s = conn.prepare("SELECT id, numero FROM bac")?;
        s.query_map([], |r| Ok(BacRecord { id: r.get(0)?, numero: r.get(1)? }))?
            .collect::<Result<Vec<_>, _>>()?
    };
    bacs.sort_by(|a, b| compare_numero_naturel(&a.numero, &b.numero));

    let mut tours: Vec<TourRecord> = {
        let mut s = conn.prepare("SELECT id, numero FROM tour")?;
        s.query_map([], |r| Ok(TourRecord { id: r.get(0)?, numero: r.get(1)? }))?
            .collect::<Result<Vec<_>, _>>()?
    };
    tours.sort_by(|a, b| compare_numero_naturel(&a.numero, &b.numero));

    let mut plateaux: Vec<PlateauSemisRecord> = {
        let mut s = conn.prepare("SELECT id, numero FROM plateau_semis")?;
        s.query_map([], |r| Ok(PlateauSemisRecord { id: r.get(0)?, numero: r.get(1)? }))?
            .collect::<Result<Vec<_>, _>>()?
    };
    plateaux.sort_by(|a, b| compare_numero_naturel(&a.numero, &b.numero));

    let emps: Vec<EmplacementRecord> = {
        let mut s = conn.prepare("SELECT id, type, tour_id, bac_id, plateau_id, position, nom, ordre FROM emplacement")?;
        s.query_map([], map_emp)?.collect::<Result<Vec<_>, _>>()?
    };

    let mut active_by_emp: HashMap<i64, usize> = HashMap::new();
    {
        let mut s = conn.prepare("SELECT emplacement_id FROM plant WHERE etat != 'arraché'")?;
        for r in s.query_map([], |r| r.get::<_, i64>(0))? {
            *active_by_emp.entry(r?).or_insert(0) += 1;
        }
    }

    Ok(StructureSummary {
        bacs: bacs
            .into_iter()
            .map(|b| BacSummary {
                nb_zones: emps.iter().filter(|e| e.emp_type == "zone de bac" && e.bac_id == Some(b.id)).count(),
                id: b.id,
                numero: b.numero,
            })
            .collect(),
        tours: tours
            .into_iter()
            .map(|t| TourSummary {
                nb_godets: emps.iter().filter(|e| e.emp_type == "godet" && e.tour_id == Some(t.id)).count(),
                has_seau: emps.iter().any(|e| e.emp_type == "seau" && e.tour_id == Some(t.id)),
                id: t.id,
                numero: t.numero,
            })
            .collect(),
        plateaux: plateaux
            .into_iter()
            .map(|p| {
                let alvs: Vec<&EmplacementRecord> = emps
                    .iter()
                    .filter(|e| e.emp_type == "alvéole" && e.plateau_id == Some(p.id))
                    .collect();
                let mut nb_plants = 0usize;
                let mut nb_occ = 0usize;
                for a in &alvs {
                    let c = *active_by_emp.get(&a.id).unwrap_or(&0);
                    if c > 0 {
                        nb_occ += 1;
                        nb_plants += c;
                    }
                }
                PlateauSummary {
                    id: p.id,
                    numero: p.numero,
                    statut: deriver_statut_plateau(nb_plants),
                    nb_alveoles: alvs.len(),
                    nb_alveoles_occupees: nb_occ,
                }
            })
            .collect(),
    })
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FiltrerEmplacementsInput {
    #[serde(rename = "type")]
    pub emp_type: Option<String>,
    pub tour_id: Option<i64>,
    pub bac_id: Option<i64>,
    pub plateau_id: Option<i64>,
}

pub fn lister_emplacements(
    conn: &Connection,
    filtres: FiltrerEmplacementsInput,
) -> AppResult<Vec<EmplacementListeItem>> {
    let mut clauses = Vec::new();
    let mut values: Vec<rusqlite::types::Value> = Vec::new();
    if let Some(ref t) = filtres.emp_type {
        validate_enum(t, TYPES_EMPLACEMENT, "Type d'emplacement")?;
        clauses.push("type = ?".to_string());
        values.push(t.clone().into());
    }
    if let Some(tid) = filtres.tour_id {
        clauses.push("tour_id = ?".to_string());
        values.push(tid.into());
    }
    if let Some(bid) = filtres.bac_id {
        clauses.push("bac_id = ?".to_string());
        values.push(bid.into());
    }
    if let Some(pid) = filtres.plateau_id {
        clauses.push("plateau_id = ?".to_string());
        values.push(pid.into());
    }
    let where_sql = if clauses.is_empty() {
        String::new()
    } else {
        format!("WHERE {}", clauses.join(" AND "))
    };
    let sql = format!(
        "SELECT id, type, tour_id, bac_id, plateau_id, position, nom, ordre
         FROM emplacement {where_sql}
         ORDER BY type ASC, ordre ASC, position ASC, id ASC"
    );
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt
        .query_map(rusqlite::params_from_iter(values.iter()), map_emp)?
        .collect::<Result<Vec<_>, _>>()?;

    let tours_map: HashMap<i64, String> = conn
        .prepare("SELECT id, numero FROM tour")?
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?
        .collect::<Result<_, _>>()?;
    let bacs_map: HashMap<i64, String> = conn
        .prepare("SELECT id, numero FROM bac")?
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?
        .collect::<Result<_, _>>()?;
    let plateaux_map: HashMap<i64, String> = conn
        .prepare("SELECT id, numero FROM plateau_semis")?
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?
        .collect::<Result<_, _>>()?;

    let mut plant_cnt: HashMap<i64, usize> = HashMap::new();
    for r in conn.prepare("SELECT emplacement_id FROM plant WHERE etat != 'arraché'")?.query_map([], |r| r.get::<_, i64>(0))? {
        *plant_cnt.entry(r?).or_insert(0) += 1;
    }
    let mut groupe_cnt: HashMap<i64, usize> = HashMap::new();
    for r in conn.prepare("SELECT emplacement_id FROM groupe_plants WHERE etat != 'arraché'")?.query_map([], |r| r.get::<_, i64>(0))? {
        *groupe_cnt.entry(r?).or_insert(0) += 1;
    }

    Ok(rows
        .into_iter()
        .map(|row| EmplacementListeItem {
            id: row.id,
            emp_type: row.emp_type,
            tour_numero: row.tour_id.and_then(|id| tours_map.get(&id).cloned()),
            tour_id: row.tour_id,
            bac_numero: row.bac_id.and_then(|id| bacs_map.get(&id).cloned()),
            bac_id: row.bac_id,
            plateau_numero: row.plateau_id.and_then(|id| plateaux_map.get(&id).cloned()),
            plateau_id: row.plateau_id,
            position: row.position,
            nom: row.nom,
            ordre: row.ordre,
            nb_plants_actifs: *plant_cnt.get(&row.id).unwrap_or(&0),
            nb_groupes_actifs: *groupe_cnt.get(&row.id).unwrap_or(&0),
        })
        .collect())
}

pub fn lister_agencement(conn: &Connection) -> AppResult<Vec<AgencementVisuelVue>> {
    let mut rows = conn
        .prepare(
            "SELECT id, type_element, code_element, tour_id, bac_id, x, y, largeur, hauteur, orientation, label
             FROM agencement_visuel",
        )?
        .query_map([], map_agencement)?
        .collect::<Result<Vec<_>, _>>()?;
    rows.sort_by(|a, b| {
        a.type_element
            .cmp(&b.type_element)
            .then_with(|| compare_numero_naturel(&a.code_element, &b.code_element))
    });
    Ok(rows)
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlacementPlateauDetail {
    pub plateau: PlateauIdNumStatut,
    pub placement_courant: Option<PlacementPlateauVue>,
    pub historique: Vec<PlacementPlateauVue>,
    pub suggestion: SuggestionPlacementResult,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlateauIdNumStatut {
    pub id: i64,
    pub numero: String,
    pub statut: String,
}

pub fn obtenir_placement_plateau(
    conn: &Connection,
    plateau_id: i64,
    date_reference: Option<&str>,
) -> AppResult<PlacementPlateauDetail> {
    let p_row = conn
        .query_row(
            "SELECT id, numero FROM plateau_semis WHERE id = ?1",
            params![plateau_id],
            |r| Ok(PlateauSemisRecord { id: r.get(0)?, numero: r.get(1)? }),
        )
        .optional()?
        .ok_or_else(|| AppError::not_found(format!("Plateau de semis #{plateau_id} introuvable.")))?;

    let historique = conn
        .prepare(
            "SELECT id, plateau_id, date, lieu, exposition, statut, created_at
             FROM placement_plateau WHERE plateau_id = ?1 ORDER BY date DESC, id DESC",
        )?
        .query_map(params![plateau_id], map_placement)?
        .collect::<Result<Vec<_>, _>>()?;

    let suggestion = suggerer_placement_plateau(conn, plateau_id, date_reference)?;
    let statut = deriver_statut_plateau(suggestion.nb_plants_actifs as usize);

    Ok(PlacementPlateauDetail {
        plateau: PlateauIdNumStatut {
            id: p_row.id,
            numero: p_row.numero,
            statut,
        },
        placement_courant: historique.first().cloned(),
        historique,
        suggestion,
    })
}

fn load_active_plants_vue(conn: &Connection, only_alveoles: bool) -> AppResult<Vec<PlantActifVue>> {
    let sql = if only_alveoles {
        "SELECT p.id, p.emplacement_id, p.etat, p.origine, p.date_semis, p.date_achat,
                p.nombre_graines, p.production_graines, p.date_cible_germination, p.date_cible_recolte,
                v.id AS variete_id, v.nom AS variete_nom, c.id AS culture_id, c.nom AS culture_nom,
                c.unite_recolte, v.eclairage_germination, v.temperature_germination_min
         FROM plant p
         INNER JOIN emplacement e ON p.emplacement_id = e.id
         INNER JOIN variete v ON p.variete_id = v.id
         INNER JOIN culture c ON v.culture_id = c.id
         WHERE e.type = 'alvéole' AND p.etat != 'arraché'
         ORDER BY p.id ASC"
    } else {
        "SELECT p.id, p.emplacement_id, p.etat, p.origine, p.date_semis, p.date_achat,
                p.nombre_graines, p.production_graines, p.date_cible_germination, p.date_cible_recolte,
                v.id AS variete_id, v.nom AS variete_nom, c.id AS culture_id, c.nom AS culture_nom,
                c.unite_recolte, v.eclairage_germination, v.temperature_germination_min
         FROM plant p
         INNER JOIN variete v ON p.variete_id = v.id
         INNER JOIN culture c ON v.culture_id = c.id
         WHERE p.etat != 'arraché'
         ORDER BY p.id ASC"
    };
    let mut stmt = conn.prepare(sql)?;
    Ok(stmt
        .query_map([], |r| {
            Ok(PlantActifVue {
                id: r.get("id")?,
                emplacement_id: r.get("emplacement_id")?,
                etat: r.get("etat")?,
                origine: r.get("origine")?,
                date_semis: r.get("date_semis")?,
                date_achat: r.get("date_achat")?,
                nombre_graines: r.get("nombre_graines")?,
                production_graines: r.get("production_graines")?,
                date_cible_germination: r.get("date_cible_germination")?,
                date_cible_recolte: r.get("date_cible_recolte")?,
                variete_id: r.get("variete_id")?,
                variete_nom: r.get("variete_nom")?,
                culture_id: r.get("culture_id")?,
                culture_nom: r.get("culture_nom")?,
                unite_recolte: r.get("unite_recolte")?,
                eclairage_germination: r.get("eclairage_germination")?,
                temperature_germination_min: r.get("temperature_germination_min")?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?)
}

pub fn lister_plateaux(
    conn: &Connection,
    date_reference: Option<&str>,
) -> AppResult<Vec<PlateauOccupationVue>> {
    let mut plateaux_rows: Vec<PlateauSemisRecord> = conn
        .prepare("SELECT id, numero FROM plateau_semis")?
        .query_map([], |r| Ok(PlateauSemisRecord { id: r.get(0)?, numero: r.get(1)? }))?
        .collect::<Result<Vec<_>, _>>()?;
    plateaux_rows.sort_by(|a, b| compare_numero_naturel(&a.numero, &b.numero));

    let all_alvs: Vec<EmplacementRecord> = conn
        .prepare("SELECT id, type, tour_id, bac_id, plateau_id, position, nom, ordre FROM emplacement WHERE type = 'alvéole' ORDER BY position ASC, id ASC")?
        .query_map([], map_emp)?
        .collect::<Result<Vec<_>, _>>()?;

    let active_plants = load_active_plants_vue(conn, true)?;
    let mut plants_by_emp: HashMap<i64, Vec<PlantActifVue>> = HashMap::new();
    for p in active_plants {
        plants_by_emp.entry(p.emplacement_id).or_default().push(p);
    }

    let placements: Vec<PlacementPlateauVue> = conn
        .prepare("SELECT id, plateau_id, date, lieu, exposition, statut, created_at FROM placement_plateau ORDER BY date DESC, id DESC")?
        .query_map([], map_placement)?
        .collect::<Result<Vec<_>, _>>()?;
    let mut pl_by_plateau: HashMap<i64, Vec<PlacementPlateauVue>> = HashMap::new();
    for pl in placements {
        pl_by_plateau.entry(pl.plateau_id).or_default().push(pl);
    }

    Ok(plateaux_rows
        .into_iter()
        .map(|p_row| {
            let mut alvs_p: Vec<&EmplacementRecord> = all_alvs
                .iter()
                .filter(|a| a.plateau_id == Some(p_row.id))
                .collect();
            alvs_p.sort_by_key(|a| a.position.unwrap_or(0));

            let mut plants_plateau_inputs = Vec::new();
            let mut nb_occ = 0usize;
            let alveoles: Vec<AlveoleOccupationVue> = alvs_p
                .into_iter()
                .map(|a| {
                    let p_list = plants_by_emp.get(&a.id).cloned().unwrap_or_default();
                    if !p_list.is_empty() {
                        nb_occ += 1;
                        for p in &p_list {
                            plants_plateau_inputs.push(SuggestionPlantInput {
                                etat: p.etat.clone(),
                                eclairage_germination: p.eclairage_germination,
                                temperature_germination_min: p.temperature_germination_min,
                            });
                        }
                    }
                    AlveoleOccupationVue {
                        id: a.id,
                        emp_type: "alvéole".to_string(),
                        plateau_id: p_row.id,
                        position: a.position.unwrap_or(0),
                        plant_actif: p_list.first().cloned(),
                        plants_actifs: p_list,
                    }
                })
                .collect();

            let hist = pl_by_plateau.remove(&p_row.id).unwrap_or_default();
            let suggestion = calculer_suggestion_placement_plateau(&plants_plateau_inputs, date_reference);
            PlateauOccupationVue {
                id: p_row.id,
                numero: p_row.numero,
                statut: deriver_statut_plateau(plants_plateau_inputs.len()),
                nb_alveoles_occupees: nb_occ,
                nb_alveoles_total: alveoles.len(),
                placement_courant: hist.first().cloned(),
                historique_placements: hist,
                suggestion_placement: suggestion,
                alveoles,
            }
        })
        .collect())
}

fn choisir_affectation_principale(
    affs: &[AffectationPlanValideVue],
    date_ref: &str,
) -> Option<AffectationPlanValideVue> {
    if affs.is_empty() {
        return None;
    }
    if let Some(en_cours) = affs
        .iter()
        .find(|a| a.date_debut.as_str() <= date_ref && date_ref <= a.date_fin.as_str())
    {
        return Some(en_cours.clone());
    }
    let mut a_venir: Vec<&AffectationPlanValideVue> = affs
        .iter()
        .filter(|a| a.date_debut.as_str() > date_ref)
        .collect();
    a_venir.sort_by(|a, b| a.date_debut.cmp(&b.date_debut));
    if let Some(first) = a_venir.first() {
        return Some((*first).clone());
    }
    let mut passees: Vec<&AffectationPlanValideVue> = affs.iter().collect();
    passees.sort_by(|a, b| b.date_fin.cmp(&a.date_fin).then_with(|| b.id.cmp(&a.id)));
    passees.first().map(|a| (*a).clone())
}

pub fn consulter_occupation_serre(
    conn: &Connection,
    date_reference: Option<&str>,
) -> AppResult<OccupationSerreVue> {
    let date_ref = date_reference.map(String::from).unwrap_or_else(today_iso);

    let mut tours_rows: Vec<TourRecord> = conn
        .prepare("SELECT id, numero FROM tour")?
        .query_map([], |r| Ok(TourRecord { id: r.get(0)?, numero: r.get(1)? }))?
        .collect::<Result<Vec<_>, _>>()?;
    tours_rows.sort_by(|a, b| compare_numero_naturel(&a.numero, &b.numero));

    let mut bacs_rows: Vec<BacRecord> = conn
        .prepare("SELECT id, numero FROM bac")?
        .query_map([], |r| Ok(BacRecord { id: r.get(0)?, numero: r.get(1)? }))?
        .collect::<Result<Vec<_>, _>>()?;
    bacs_rows.sort_by(|a, b| compare_numero_naturel(&a.numero, &b.numero));

    let emps_rows: Vec<EmplacementRecord> = conn
        .prepare("SELECT id, type, tour_id, bac_id, plateau_id, position, nom, ordre FROM emplacement")?
        .query_map([], map_emp)?
        .collect::<Result<Vec<_>, _>>()?;

    let active_plants = load_active_plants_vue(conn, false)?;
    let active_groupes: Vec<GroupeActifVue> = conn
        .prepare(
            "SELECT g.id, g.emplacement_id, g.etat, g.date_semis, g.nombre_graines,
                    g.date_cible_germination, g.date_cible_recolte,
                    v.id AS variete_id, v.nom AS variete_nom, c.id AS culture_id, c.nom AS culture_nom,
                    c.unite_recolte
             FROM groupe_plants g
             INNER JOIN variete v ON g.variete_id = v.id
             INNER JOIN culture c ON v.culture_id = c.id
             WHERE g.etat != 'arraché'
             ORDER BY g.id ASC",
        )?
        .query_map([], |r| {
            Ok(GroupeActifVue {
                id: r.get("id")?,
                emplacement_id: r.get("emplacement_id")?,
                etat: r.get("etat")?,
                date_semis: r.get("date_semis")?,
                nombre_graines: r.get("nombre_graines")?,
                date_cible_germination: r.get("date_cible_germination")?,
                date_cible_recolte: r.get("date_cible_recolte")?,
                variete_id: r.get("variete_id")?,
                variete_nom: r.get("variete_nom")?,
                culture_id: r.get("culture_id")?,
                culture_nom: r.get("culture_nom")?,
                unite_recolte: r.get("unite_recolte")?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    let plants_recoltables = active_plants.iter().filter(|p| p.etat == "récoltable").count()
        + active_groupes.iter().filter(|g| g.etat == "récoltable").count();
    let total_plants_actifs = active_plants.len();
    let total_groupes_actifs = active_groupes.len();

    let mut plants_by_emp: HashMap<i64, Vec<PlantActifVue>> = HashMap::new();
    for p in active_plants {
        plants_by_emp.entry(p.emplacement_id).or_default().push(p);
    }
    let mut groupes_by_emp: HashMap<i64, Vec<GroupeActifVue>> = HashMap::new();
    for g in active_groupes {
        groupes_by_emp.entry(g.emplacement_id).or_default().push(g);
    }

    // Dernier plan d'occupation validé
    let dernier_plan_id: Option<i64> = conn
        .query_row(
            "SELECT id FROM plan_occupation WHERE statut_validation = 'validé'
             ORDER BY date_validation DESC, id DESC LIMIT 1",
            [],
            |r| r.get(0),
        )
        .optional()?;

    let mut aff_by_emp: HashMap<i64, Vec<AffectationPlanValideVue>> = HashMap::new();
    if let Some(pid) = dernier_plan_id {
        let mut stmt = conn.prepare(
            "SELECT a.id, a.plan_occupation_id, a.emplacement_id, v.id AS variete_id, v.nom AS variete_nom,
                    c.id AS culture_id, c.nom AS culture_nom, a.date_debut, a.date_fin, a.justification
             FROM affectation_occupation a
             INNER JOIN variete v ON a.variete_id = v.id
             INNER JOIN culture c ON v.culture_id = c.id
             WHERE a.plan_occupation_id = ?1
             ORDER BY a.date_debut ASC, a.id ASC",
        )?;
        for r in stmt.query_map(params![pid], |r| {
            Ok(AffectationPlanValideVue {
                id: r.get("id")?,
                plan_occupation_id: r.get("plan_occupation_id")?,
                emplacement_id: r.get("emplacement_id")?,
                variete_id: r.get("variete_id")?,
                variete_nom: r.get("variete_nom")?,
                culture_id: r.get("culture_id")?,
                culture_nom: r.get("culture_nom")?,
                date_debut: r.get("date_debut")?,
                date_fin: r.get("date_fin")?,
                justification: r.get("justification")?,
            })
        })? {
            let aff = r?;
            aff_by_emp.entry(aff.emplacement_id).or_default().push(aff);
        }
    }

    let mut total_godets = 0usize;
    let mut godets_occupes = 0usize;

    let tours: Vec<TourOccupationVue> = tours_rows
        .into_iter()
        .map(|t_row| {
            let mut g_rows: Vec<&EmplacementRecord> = emps_rows
                .iter()
                .filter(|e| e.emp_type == "godet" && e.tour_id == Some(t_row.id))
                .collect();
            g_rows.sort_by(|a, b| b.position.unwrap_or(0).cmp(&a.position.unwrap_or(0)));

            let godets: Vec<GodetOccupationVue> = g_rows
                .into_iter()
                .map(|g| {
                    let p_list = plants_by_emp.get(&g.id).cloned().unwrap_or_default();
                    let affs = aff_by_emp.get(&g.id).cloned().unwrap_or_default();
                    total_godets += 1;
                    if !p_list.is_empty() {
                        godets_occupes += 1;
                    }
                    GodetOccupationVue {
                        id: g.id,
                        emp_type: "godet".to_string(),
                        tour_id: t_row.id,
                        position: g.position.unwrap_or(0),
                        plant_actif: p_list.first().cloned(),
                        plants_actifs: p_list,
                        affectation_plan_valide: choisir_affectation_principale(&affs, &date_ref),
                        affectations_plan_valide: affs,
                    }
                })
                .collect();

            let seau = emps_rows
                .iter()
                .find(|e| e.emp_type == "seau" && e.tour_id == Some(t_row.id))
                .map(|s| {
                    let affs = aff_by_emp.get(&s.id).cloned().unwrap_or_default();
                    SeauOccupationVue {
                        id: s.id,
                        emp_type: "seau".to_string(),
                        tour_id: t_row.id,
                        nom: s.nom.clone(),
                        plants_actifs: plants_by_emp.get(&s.id).cloned().unwrap_or_default(),
                        groupes_actifs: groupes_by_emp.get(&s.id).cloned().unwrap_or_default(),
                        affectation_plan_valide: choisir_affectation_principale(&affs, &date_ref),
                        affectations_plan_valide: affs,
                    }
                });

            let nb_occ = godets.iter().filter(|g| !g.plants_actifs.is_empty()).count();
            let nb_tot = godets.len();
            TourOccupationVue {
                id: t_row.id,
                numero: t_row.numero,
                godets,
                seau,
                nb_godets_occupes: nb_occ,
                nb_godets_total: nb_tot,
            }
        })
        .collect();

    let bacs: Vec<BacOccupationVue> = bacs_rows
        .into_iter()
        .map(|b_row| {
            let mut z_rows: Vec<&EmplacementRecord> = emps_rows
                .iter()
                .filter(|e| e.emp_type == "zone de bac" && e.bac_id == Some(b_row.id))
                .collect();
            z_rows.sort_by(|a, b| a.ordre.unwrap_or(0).cmp(&b.ordre.unwrap_or(0)).then_with(|| a.id.cmp(&b.id)));

            let zones = z_rows
                .into_iter()
                .map(|z| {
                    let p_list = plants_by_emp.get(&z.id).cloned().unwrap_or_default();
                    let g_list = groupes_by_emp.get(&z.id).cloned().unwrap_or_default();
                    let affs = aff_by_emp.get(&z.id).cloned().unwrap_or_default();
                    let nb_occ = p_list.len() + g_list.len();
                    ZoneBacOccupationVue {
                        id: z.id,
                        emp_type: "zone de bac".to_string(),
                        bac_id: b_row.id,
                        nom: z.nom.clone().unwrap_or_default(),
                        ordre: z.ordre.unwrap_or(0),
                        plants_actifs: p_list,
                        groupes_actifs: g_list,
                        nb_occupants: nb_occ,
                        affectation_plan_valide: choisir_affectation_principale(&affs, &date_ref),
                        affectations_plan_valide: affs,
                    }
                })
                .collect();

            BacOccupationVue {
                id: b_row.id,
                numero: b_row.numero,
                zones,
            }
        })
        .collect();

    let plateaux = lister_plateaux(conn, Some(&date_ref))?;
    let plateaux_disponibles = plateaux.iter().filter(|p| p.statut == "disponible").count();
    let total_plateaux = plateaux.len();

    // Bassin
    let mut cibles_map: HashMap<String, CibleEauSimpleVue> = HashMap::new();
    for r in conn.prepare("SELECT parametre, valeur_min, valeur_max, unite FROM valeur_cible_eau")?.query_map([], |r| {
        Ok((
            r.get::<_, String>(0)?,
            CibleEauSimpleVue {
                valeur_min: r.get(1)?,
                valeur_max: r.get(2)?,
                unite: r.get(3)?,
            },
        ))
    })? {
        let (p, c) = r?;
        cibles_map.insert(p, c);
    }

    let mut derniere_mesure_by_param: HashMap<String, DerniereMesureVue> = HashMap::new();
    for r in conn
        .prepare("SELECT id, date, parametre, valeur, type_test FROM mesure_eau ORDER BY date DESC, id DESC")?
        .query_map([], |r| {
            Ok((
                r.get::<_, String>("parametre")?,
                DerniereMesureVue {
                    id: r.get("id")?,
                    date: r.get("date")?,
                    valeur: r.get("valeur")?,
                    type_test: r.get("type_test")?,
                },
            ))
        })?
    {
        let (param, m) = r?;
        derniere_mesure_by_param.entry(param).or_insert(m);
    }

    let mesures_bassin: Vec<MesureParametreBassinVue> = PARAMETRES_EAU
        .iter()
        .map(|&param| {
            let m = derniere_mesure_by_param.remove(param);
            let c = cibles_map.get(param).cloned();
            let conforme = match (&m, &c) {
                (Some(mv), Some(cv)) => {
                    let ok_min = cv.valeur_min.is_none_or(|mn| mv.valeur >= mn);
                    let ok_max = cv.valeur_max.is_none_or(|mx| mv.valeur <= mx);
                    Some(ok_min && ok_max)
                }
                _ => None,
            };
            MesureParametreBassinVue {
                parametre: param.to_string(),
                derniere_mesure: m,
                cible: c,
                conforme,
            }
        })
        .collect();

    let evals: Vec<bool> = mesures_bassin.iter().filter_map(|m| m.conforme).collect();
    let conforme_global = if evals.is_empty() {
        None
    } else {
        Some(evals.iter().all(|&v| v))
    };

    let dernier_apport_sels = conn
        .query_row(
            "SELECT id, date, quantite_k, quantite_mg, quantite_fe
             FROM apport_sels_mineraux ORDER BY date DESC, id DESC LIMIT 1",
            [],
            |r| {
                Ok(DernierApportSelsVue {
                    id: r.get(0)?,
                    date: r.get(1)?,
                    quantite_k: r.get(2)?,
                    quantite_mg: r.get(3)?,
                    quantite_fe: r.get(4)?,
                })
            },
        )
        .optional()?;

    let dernier_reglage_distributeur = conn
        .query_row(
            "SELECT id, date, valeur FROM reglage_distributeur ORDER BY date DESC, id DESC LIMIT 1",
            [],
            |r| Ok(DernierReglageVue { id: r.get(0)?, date: r.get(1)?, valeur: r.get(2)? }),
        )
        .optional()?;

    let derniere_distribution = conn
        .query_row(
            "SELECT id, date, quantite_chargee, quantite_distribuee, reglage_id
             FROM distribution_alimentation ORDER BY date DESC, id DESC LIMIT 1",
            [],
            |r| {
                Ok(DerniereDistributionVue {
                    id: r.get(0)?,
                    date: r.get(1)?,
                    quantite_chargee: r.get(2)?,
                    quantite_distribuee: r.get(3)?,
                    reglage_id: r.get(4)?,
                })
            },
        )
        .optional()?;

    let agencement = lister_agencement(conn)?;

    Ok(OccupationSerreVue {
        tours,
        bacs,
        plateaux,
        bassin: BassinOccupationVue {
            mesures: mesures_bassin,
            conforme_global,
            dernier_apport_sels,
            dernier_reglage_distributeur,
            derniere_distribution,
        },
        agencement,
        stats: StatsOccupationSerre {
            total_godets,
            godets_occupes,
            plants_recoltables,
            plateaux_disponibles,
            total_plateaux,
            total_plants_actifs,
            total_groupes_actifs,
        },
    })
}

// ============================================================================
// Mutations Structure, Emplacements, Zones, Placements, Agencement
// ============================================================================

fn deriver_nom_seau(numero_tour: &str) -> String {
    let trimmed = numero_tour.trim();
    if let Some(rest) = trimmed.strip_prefix('T').or_else(|| trimmed.strip_prefix('t')) {
        if !rest.is_empty() && rest.chars().all(|c| c.is_ascii_digit()) {
            return format!("S{rest}");
        }
    }
    format!("S-{trimmed}")
}

fn verifier_emplacements_supprimables(
    conn: &Connection,
    ids: &[i64],
    libelle: &str,
) -> AppResult<()> {
    if ids.is_empty() {
        return Ok(());
    }
    let placeholders = vec!["?"; ids.len()].join(",");
    let vals: Vec<rusqlite::types::Value> = ids.iter().map(|&id| id.into()).collect();

    let nb_plants_actifs: i64 = conn.query_row(
        &format!("SELECT COUNT(*) FROM plant WHERE emplacement_id IN ({placeholders}) AND etat != 'arraché'"),
        rusqlite::params_from_iter(vals.iter()),
        |r| r.get(0),
    )?;
    if nb_plants_actifs > 0 {
        return Err(AppError::conflict_with_details(
            format!("Impossible de supprimer {libelle} : {nb_plants_actifs} plant(s) actif(s) y sont présents."),
            json!({ "nbPlantsActifs": nb_plants_actifs }),
        ));
    }

    let nb_groupes_actifs: i64 = conn.query_row(
        &format!("SELECT COUNT(*) FROM groupe_plants WHERE emplacement_id IN ({placeholders}) AND etat != 'arraché'"),
        rusqlite::params_from_iter(vals.iter()),
        |r| r.get(0),
    )?;
    if nb_groupes_actifs > 0 {
        return Err(AppError::conflict_with_details(
            format!("Impossible de supprimer {libelle} : {nb_groupes_actifs} groupe(s) de plants actif(s) y sont présents."),
            json!({ "nbGroupesActifs": nb_groupes_actifs }),
        ));
    }

    let checks = [
        format!("SELECT EXISTS(SELECT 1 FROM plant WHERE emplacement_id IN ({placeholders}))"),
        format!("SELECT EXISTS(SELECT 1 FROM groupe_plants WHERE emplacement_id IN ({placeholders}))"),
        format!("SELECT EXISTS(SELECT 1 FROM mouvement WHERE emplacement_origine_id IN ({placeholders}))"),
        format!("SELECT EXISTS(SELECT 1 FROM mouvement WHERE emplacement_destination_id IN ({placeholders}))"),
        format!("SELECT EXISTS(SELECT 1 FROM plan_semis WHERE emplacement_cible_id IN ({placeholders}))"),
        format!("SELECT EXISTS(SELECT 1 FROM instruction_occupation WHERE emplacement_impose_id IN ({placeholders}))"),
        format!("SELECT EXISTS(SELECT 1 FROM affectation_occupation WHERE emplacement_id IN ({placeholders}))"),
    ];
    for sql in &checks {
        let has_ref: bool = conn.query_row(sql, rusqlite::params_from_iter(vals.iter()), |r| r.get(0))?;
        if has_ref {
            return Err(AppError::conflict(format!(
                "Impossible de supprimer {libelle} : des données historiques ou de planification y sont encore rattachées."
            )));
        }
    }
    Ok(())
}

fn validate_numero(numero: &str, label: &str) -> AppResult<String> {
    let t = numero.trim();
    if t.is_empty() {
        return Err(AppError::validation(format!("Le numéro {label} est obligatoire.")));
    }
    if t.chars().count() > 30 {
        return Err(AppError::validation(format!("Le numéro {label} est trop long.")));
    }
    Ok(t.to_string())
}

pub fn creer_bac(conn: &Connection, numero: &str) -> AppResult<BacRecord> {
    let num = validate_numero(numero, "du bac")?;
    let dup: Option<i64> = conn
        .query_row("SELECT id FROM bac WHERE numero = ?1", params![&num], |r| r.get(0))
        .optional()?;
    if dup.is_some() {
        return Err(AppError::conflict(format!("Un bac portant le numéro \"{num}\" existe déjà.")));
    }
    Ok(conn.query_row(
        "INSERT INTO bac (numero) VALUES (?1) RETURNING id, numero",
        params![num],
        |r| Ok(BacRecord { id: r.get(0)?, numero: r.get(1)? }),
    )?)
}

pub fn modifier_bac(conn: &Connection, bac_id: i64, numero: &str) -> AppResult<BacRecord> {
    let num = validate_numero(numero, "du bac")?;
    let existing = conn
        .query_row("SELECT id, numero FROM bac WHERE id = ?1", params![bac_id], |r| {
            Ok(BacRecord { id: r.get(0)?, numero: r.get(1)? })
        })
        .optional()?
        .ok_or_else(|| AppError::not_found(format!("Bac #{bac_id} introuvable.")))?;

    if existing.numero != num {
        let dup: Option<i64> = conn
            .query_row("SELECT id FROM bac WHERE numero = ?1", params![&num], |r| r.get(0))
            .optional()?;
        if dup.is_some() {
            return Err(AppError::conflict(format!("Un bac portant le numéro \"{num}\" existe déjà.")));
        }
    }
    Ok(conn.query_row(
        "UPDATE bac SET numero = ?1 WHERE id = ?2 RETURNING id, numero",
        params![num, bac_id],
        |r| Ok(BacRecord { id: r.get(0)?, numero: r.get(1)? }),
    )?)
}

pub fn supprimer_bac(conn: &Connection, bac_id: i64) -> AppResult<BacRecord> {
    with_savepoint(conn, "sp_suppr_bac", |tx| {
        let existing = tx
            .query_row("SELECT id, numero FROM bac WHERE id = ?1", params![bac_id], |r| {
                Ok(BacRecord { id: r.get(0)?, numero: r.get(1)? })
            })
            .optional()?
            .ok_or_else(|| AppError::not_found(format!("Bac #{bac_id} introuvable.")))?;

        let zone_ids: Vec<i64> = tx
            .prepare("SELECT id FROM emplacement WHERE bac_id = ?1")?
            .query_map(params![bac_id], |r| r.get(0))?
            .collect::<Result<Vec<_>, _>>()?;

        verifier_emplacements_supprimables(tx, &zone_ids, &format!("le bac {}", existing.numero))?;
        tx.execute("DELETE FROM bac WHERE id = ?1", params![bac_id])?;
        Ok(existing)
    })
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CreerTourResult {
    pub tour: TourRecord,
    pub godets: Vec<EmplacementRecord>,
    pub seau: EmplacementRecord,
}

pub fn creer_tour(conn: &Connection, numero: &str, nom_seau: Option<&str>) -> AppResult<CreerTourResult> {
    let num = validate_numero(numero, "de la tour")?;
    let seau_nom = match nom_seau {
        Some(s) => {
            let t = s.trim();
            if t.is_empty() {
                return Err(AppError::validation("Le nom du seau ne peut pas être vide."));
            }
            t.to_string()
        }
        None => deriver_nom_seau(&num),
    };

    with_savepoint(conn, "sp_creer_tour", |tx| {
        let dup: Option<i64> = tx
            .query_row("SELECT id FROM tour WHERE numero = ?1", params![&num], |r| r.get(0))
            .optional()?;
        if dup.is_some() {
            return Err(AppError::conflict(format!("Une tour portant le numéro \"{num}\" existe déjà.")));
        }

        let created_tour = tx.query_row(
            "INSERT INTO tour (numero) VALUES (?1) RETURNING id, numero",
            params![&num],
            |r| Ok(TourRecord { id: r.get(0)?, numero: r.get(1)? }),
        )?;

        let mut godets = Vec::new();
        for pos in 1..=GODETS_PAR_TOUR {
            let g = tx.query_row(
                "INSERT INTO emplacement (type, tour_id, position) VALUES ('godet', ?1, ?2)
                 RETURNING id, type, tour_id, bac_id, plateau_id, position, nom, ordre",
                params![created_tour.id, pos],
                map_emp,
            )?;
            godets.push(g);
        }

        let seau = tx.query_row(
            "INSERT INTO emplacement (type, tour_id, nom) VALUES ('seau', ?1, ?2)
             RETURNING id, type, tour_id, bac_id, plateau_id, position, nom, ordre",
            params![created_tour.id, seau_nom],
            map_emp,
        )?;

        Ok(CreerTourResult {
            tour: created_tour,
            godets,
            seau,
        })
    })
}

pub fn modifier_tour(conn: &Connection, tour_id: i64, numero: &str) -> AppResult<TourRecord> {
    let num = validate_numero(numero, "de la tour")?;
    let existing = conn
        .query_row("SELECT id, numero FROM tour WHERE id = ?1", params![tour_id], |r| {
            Ok(TourRecord { id: r.get(0)?, numero: r.get(1)? })
        })
        .optional()?
        .ok_or_else(|| AppError::not_found(format!("Tour #{tour_id} introuvable.")))?;

    if existing.numero != num {
        let dup: Option<i64> = conn
            .query_row("SELECT id FROM tour WHERE numero = ?1", params![&num], |r| r.get(0))
            .optional()?;
        if dup.is_some() {
            return Err(AppError::conflict(format!("Une tour portant le numéro \"{num}\" existe déjà.")));
        }
    }
    Ok(conn.query_row(
        "UPDATE tour SET numero = ?1 WHERE id = ?2 RETURNING id, numero",
        params![num, tour_id],
        |r| Ok(TourRecord { id: r.get(0)?, numero: r.get(1)? }),
    )?)
}

pub fn supprimer_tour(conn: &Connection, tour_id: i64) -> AppResult<TourRecord> {
    with_savepoint(conn, "sp_suppr_tour", |tx| {
        let existing = tx
            .query_row("SELECT id, numero FROM tour WHERE id = ?1", params![tour_id], |r| {
                Ok(TourRecord { id: r.get(0)?, numero: r.get(1)? })
            })
            .optional()?
            .ok_or_else(|| AppError::not_found(format!("Tour #{tour_id} introuvable.")))?;

        let emp_ids: Vec<i64> = tx
            .prepare("SELECT id FROM emplacement WHERE tour_id = ?1")?
            .query_map(params![tour_id], |r| r.get(0))?
            .collect::<Result<Vec<_>, _>>()?;

        verifier_emplacements_supprimables(tx, &emp_ids, &format!("la tour {}", existing.numero))?;
        tx.execute("DELETE FROM tour WHERE id = ?1", params![tour_id])?;
        Ok(existing)
    })
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CreerPlateauResult {
    pub plateau: PlateauSemisRecord,
    pub statut: String,
    pub alveoles: Vec<EmplacementRecord>,
}

pub fn creer_plateau(conn: &Connection, numero: &str) -> AppResult<CreerPlateauResult> {
    let num = validate_numero(numero, "du plateau")?;
    with_savepoint(conn, "sp_creer_plateau", |tx| {
        let dup: Option<i64> = tx
            .query_row("SELECT id FROM plateau_semis WHERE numero = ?1", params![&num], |r| r.get(0))
            .optional()?;
        if dup.is_some() {
            return Err(AppError::conflict(format!(
                "Un plateau de semis portant le numéro \"{num}\" existe déjà."
            )));
        }

        let created = tx.query_row(
            "INSERT INTO plateau_semis (numero) VALUES (?1) RETURNING id, numero",
            params![&num],
            |r| Ok(PlateauSemisRecord { id: r.get(0)?, numero: r.get(1)? }),
        )?;

        let mut alveoles = Vec::new();
        for pos in 1..=ALVEOLES_PAR_PLATEAU {
            let a = tx.query_row(
                "INSERT INTO emplacement (type, plateau_id, position) VALUES ('alvéole', ?1, ?2)
                 RETURNING id, type, tour_id, bac_id, plateau_id, position, nom, ordre",
                params![created.id, pos],
                map_emp,
            )?;
            alveoles.push(a);
        }

        Ok(CreerPlateauResult {
            plateau: created,
            statut: "disponible".to_string(),
            alveoles,
        })
    })
}

pub fn modifier_plateau(conn: &Connection, plateau_id: i64, numero: &str) -> AppResult<PlateauSemisRecord> {
    let num = validate_numero(numero, "du plateau")?;
    let existing = conn
        .query_row("SELECT id, numero FROM plateau_semis WHERE id = ?1", params![plateau_id], |r| {
            Ok(PlateauSemisRecord { id: r.get(0)?, numero: r.get(1)? })
        })
        .optional()?
        .ok_or_else(|| AppError::not_found(format!("Plateau de semis #{plateau_id} introuvable.")))?;

    if existing.numero != num {
        let dup: Option<i64> = conn
            .query_row("SELECT id FROM plateau_semis WHERE numero = ?1", params![&num], |r| r.get(0))
            .optional()?;
        if dup.is_some() {
            return Err(AppError::conflict(format!(
                "Un plateau de semis portant le numéro \"{num}\" existe déjà."
            )));
        }
    }
    Ok(conn.query_row(
        "UPDATE plateau_semis SET numero = ?1 WHERE id = ?2 RETURNING id, numero",
        params![num, plateau_id],
        |r| Ok(PlateauSemisRecord { id: r.get(0)?, numero: r.get(1)? }),
    )?)
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RemplacerPlateauResult {
    pub plateau: PlateauSemisRecord,
    pub statut: String,
    pub alveoles: Vec<EmplacementRecord>,
    pub ancien_plateau_id: i64,
    pub numero_conserve: bool,
    pub reinitialise_en_place: bool,
}

pub fn remplacer_plateau(conn: &Connection, plateau_id: i64) -> AppResult<RemplacerPlateauResult> {
    with_savepoint(conn, "sp_rempl_plateau", |tx| {
        let existing = tx
            .query_row("SELECT id, numero FROM plateau_semis WHERE id = ?1", params![plateau_id], |r| {
                Ok(PlateauSemisRecord { id: r.get(0)?, numero: r.get(1)? })
            })
            .optional()?
            .ok_or_else(|| AppError::not_found(format!("Plateau de semis #{plateau_id} introuvable.")))?;

        let alveoles: Vec<EmplacementRecord> = tx
            .prepare("SELECT id, type, tour_id, bac_id, plateau_id, position, nom, ordre FROM emplacement WHERE plateau_id = ?1 AND type = 'alvéole' ORDER BY position ASC")?
            .query_map(params![plateau_id], map_emp)?
            .collect::<Result<Vec<_>, _>>()?;

        let alv_ids: Vec<i64> = alveoles.iter().map(|a| a.id).collect();
        let vals: Vec<rusqlite::types::Value> = alv_ids.iter().map(|&id| id.into()).collect();
        let ph = vec!["?"; alv_ids.len()].join(",");

        if !alv_ids.is_empty() {
            let nb_actifs: i64 = tx.query_row(
                &format!("SELECT COUNT(*) FROM plant WHERE emplacement_id IN ({ph}) AND etat != 'arraché'"),
                rusqlite::params_from_iter(vals.iter()),
                |r| r.get(0),
            )?;
            if nb_actifs > 0 {
                return Err(AppError::conflict(format!(
                    "Impossible de remplacer le plateau {} : il est actuellement occupé par {nb_actifs} plant(s) actif(s).",
                    existing.numero
                )));
            }
        }

        let has_plant_ref = !alv_ids.is_empty()
            && tx.query_row(
                &format!("SELECT EXISTS(SELECT 1 FROM plant WHERE emplacement_id IN ({ph}))"),
                rusqlite::params_from_iter(vals.iter()),
                |r| r.get::<_, bool>(0),
            )?;
        let has_mouv_ref = !alv_ids.is_empty()
            && (tx.query_row(
                &format!("SELECT EXISTS(SELECT 1 FROM mouvement WHERE emplacement_origine_id IN ({ph}))"),
                rusqlite::params_from_iter(vals.iter()),
                |r| r.get::<_, bool>(0),
            )? || tx.query_row(
                &format!("SELECT EXISTS(SELECT 1 FROM mouvement WHERE emplacement_destination_id IN ({ph}))"),
                rusqlite::params_from_iter(vals.iter()),
                |r| r.get::<_, bool>(0),
            )?);
        let has_plan_ref: bool = tx.query_row(
            "SELECT EXISTS(SELECT 1 FROM plan_semis WHERE plateau_cible_id = ?1)",
            params![plateau_id],
            |r| r.get(0),
        )?;

        if !has_plant_ref && !has_mouv_ref && !has_plan_ref {
            let num = existing.numero.clone();
            tx.execute("DELETE FROM plateau_semis WHERE id = ?1", params![plateau_id])?;
            let nouveau = tx.query_row(
                "INSERT INTO plateau_semis (numero) VALUES (?1) RETURNING id, numero",
                params![&num],
                |r| Ok(PlateauSemisRecord { id: r.get(0)?, numero: r.get(1)? }),
            )?;
            let mut nouvelles_alvs = Vec::new();
            for pos in 1..=ALVEOLES_PAR_PLATEAU {
                nouvelles_alvs.push(tx.query_row(
                    "INSERT INTO emplacement (type, plateau_id, position) VALUES ('alvéole', ?1, ?2)
                     RETURNING id, type, tour_id, bac_id, plateau_id, position, nom, ordre",
                    params![nouveau.id, pos],
                    map_emp,
                )?);
            }
            return Ok(RemplacerPlateauResult {
                plateau: nouveau,
                statut: "disponible".to_string(),
                alveoles: nouvelles_alvs,
                ancien_plateau_id: plateau_id,
                numero_conserve: true,
                reinitialise_en_place: false,
            });
        }

        let existing_pos: HashSet<i64> = alveoles.iter().filter_map(|a| a.position).collect();
        for pos in 1..=ALVEOLES_PAR_PLATEAU {
            if !existing_pos.contains(&pos) {
                tx.execute(
                    "INSERT INTO emplacement (type, plateau_id, position) VALUES ('alvéole', ?1, ?2)",
                    params![existing.id, pos],
                )?;
            }
        }
        let finales = tx
            .prepare("SELECT id, type, tour_id, bac_id, plateau_id, position, nom, ordre FROM emplacement WHERE plateau_id = ?1 AND type = 'alvéole' ORDER BY position ASC")?
            .query_map(params![existing.id], map_emp)?
            .collect::<Result<Vec<_>, _>>()?;

        Ok(RemplacerPlateauResult {
            ancien_plateau_id: existing.id,
            plateau: existing,
            statut: "disponible".to_string(),
            alveoles: finales,
            numero_conserve: true,
            reinitialise_en_place: true,
        })
    })
}

pub fn supprimer_plateau(conn: &Connection, plateau_id: i64) -> AppResult<PlateauSemisRecord> {
    with_savepoint(conn, "sp_suppr_plateau", |tx| {
        let existing = tx
            .query_row("SELECT id, numero FROM plateau_semis WHERE id = ?1", params![plateau_id], |r| {
                Ok(PlateauSemisRecord { id: r.get(0)?, numero: r.get(1)? })
            })
            .optional()?
            .ok_or_else(|| AppError::not_found(format!("Plateau de semis #{plateau_id} introuvable.")))?;

        let has_plan: bool = tx.query_row(
            "SELECT EXISTS(SELECT 1 FROM plan_semis WHERE plateau_cible_id = ?1)",
            params![plateau_id],
            |r| r.get(0),
        )?;
        if has_plan {
            return Err(AppError::conflict(format!(
                "Impossible de supprimer le plateau {} : il est référencé par un plan de semis.",
                existing.numero
            )));
        }

        let alv_ids: Vec<i64> = tx
            .prepare("SELECT id FROM emplacement WHERE plateau_id = ?1")?
            .query_map(params![plateau_id], |r| r.get(0))?
            .collect::<Result<Vec<_>, _>>()?;
        verifier_emplacements_supprimables(tx, &alv_ids, &format!("le plateau {}", existing.numero))?;
        tx.execute("DELETE FROM plateau_semis WHERE id = ?1", params![plateau_id])?;
        Ok(existing)
    })
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreerEmplacementInput {
    #[serde(rename = "type")]
    pub emp_type: String,
    pub tour_id: Option<i64>,
    pub bac_id: Option<i64>,
    pub plateau_id: Option<i64>,
    pub position: Option<i64>,
    pub nom: Option<String>,
    pub ordre: Option<i64>,
}

pub fn creer_emplacement(conn: &Connection, input: CreerEmplacementInput) -> AppResult<EmplacementRecord> {
    validate_enum(&input.emp_type, TYPES_EMPLACEMENT, "Type d'emplacement")?;
    with_savepoint(conn, "sp_creer_emp", |tx| match input.emp_type.as_str() {
        "godet" => {
            let tid = input.tour_id.ok_or_else(|| AppError::validation("Un godet doit être rattaché à une tour."))?;
            let pos = input.position.ok_or_else(|| AppError::validation("La position d'un godet doit être comprise entre 1 et 9."))?;
            if !(1..=9).contains(&pos) {
                return Err(AppError::validation("La position d'un godet doit être comprise entre 1 et 9."));
            }
            if input.bac_id.is_some() || input.plateau_id.is_some() {
                return Err(AppError::validation("Un godet ne peut pas être rattaché à un bac ou un plateau."));
            }
            if tx.query_row("SELECT id FROM tour WHERE id = ?1", params![tid], |r| r.get::<_, i64>(0)).optional()?.is_none() {
                return Err(AppError::not_found(format!("Tour #{tid} introuvable.")));
            }
            if tx.query_row("SELECT id FROM emplacement WHERE type='godet' AND tour_id=?1 AND position=?2", params![tid, pos], |r| r.get::<_, i64>(0)).optional()?.is_some() {
                return Err(AppError::conflict(format!("Le godet position {pos} existe déjà sur la tour #{tid}.")));
            }
            Ok(tx.query_row(
                "INSERT INTO emplacement (type, tour_id, position) VALUES ('godet', ?1, ?2)
                 RETURNING id, type, tour_id, bac_id, plateau_id, position, nom, ordre",
                params![tid, pos],
                map_emp,
            )?)
        }
        "seau" => {
            let tid = input.tour_id.ok_or_else(|| AppError::validation("Un seau doit être rattaché à une tour."))?;
            if input.bac_id.is_some() || input.plateau_id.is_some() {
                return Err(AppError::validation("Un seau ne peut pas être rattaché à un bac ou un plateau."));
            }
            let t_num: String = tx
                .query_row("SELECT numero FROM tour WHERE id = ?1", params![tid], |r| r.get(0))
                .optional()?
                .ok_or_else(|| AppError::not_found(format!("Tour #{tid} introuvable.")))?;
            if tx.query_row("SELECT id FROM emplacement WHERE type='seau' AND tour_id=?1", params![tid], |r| r.get::<_, i64>(0)).optional()?.is_some() {
                return Err(AppError::conflict(format!("La tour {t_num} possède déjà un seau.")));
            }
            let nom = input.nom.as_deref().map(str::trim).filter(|s| !s.is_empty()).map(String::from).unwrap_or_else(|| deriver_nom_seau(&t_num));
            Ok(tx.query_row(
                "INSERT INTO emplacement (type, tour_id, nom) VALUES ('seau', ?1, ?2)
                 RETURNING id, type, tour_id, bac_id, plateau_id, position, nom, ordre",
                params![tid, nom],
                map_emp,
            )?)
        }
        "alvéole" => {
            let pid = input.plateau_id.ok_or_else(|| AppError::validation("Une alvéole doit être rattachée à un plateau de semis."))?;
            let pos = input.position.ok_or_else(|| AppError::validation("La position d'une alvéole doit être comprise entre 1 et 24."))?;
            if !(1..=24).contains(&pos) {
                return Err(AppError::validation("La position d'une alvéole doit être comprise entre 1 et 24."));
            }
            if input.tour_id.is_some() || input.bac_id.is_some() {
                return Err(AppError::validation("Une alvéole ne peut pas être rattachée à une tour ou un bac."));
            }
            if tx.query_row("SELECT id FROM plateau_semis WHERE id = ?1", params![pid], |r| r.get::<_, i64>(0)).optional()?.is_none() {
                return Err(AppError::not_found(format!("Plateau de semis #{pid} introuvable.")));
            }
            if tx.query_row("SELECT id FROM emplacement WHERE type='alvéole' AND plateau_id=?1 AND position=?2", params![pid, pos], |r| r.get::<_, i64>(0)).optional()?.is_some() {
                return Err(AppError::conflict(format!("L'alvéole position {pos} existe déjà sur le plateau #{pid}.")));
            }
            Ok(tx.query_row(
                "INSERT INTO emplacement (type, plateau_id, position) VALUES ('alvéole', ?1, ?2)
                 RETURNING id, type, tour_id, bac_id, plateau_id, position, nom, ordre",
                params![pid, pos],
                map_emp,
            )?)
        }
        _ => {
            let bid = input.bac_id.ok_or_else(|| AppError::validation("Une zone de bac doit être rattachée à un bac."))?;
            let nom = input.nom.as_deref().map(str::trim).filter(|s| !s.is_empty()).ok_or_else(|| AppError::validation("Le nom d'une zone de bac est obligatoire."))?;
            if input.tour_id.is_some() || input.plateau_id.is_some() {
                return Err(AppError::validation("Une zone de bac ne peut pas être rattachée à une tour ou un plateau."));
            }
            creer_zone_bac(tx, bid, nom, input.ordre)
        }
    })
}

pub fn creer_zone_bac(
    conn: &Connection,
    bac_id: i64,
    nom: &str,
    ordre: Option<i64>,
) -> AppResult<EmplacementRecord> {
    let nom_clean = nom.trim();
    if nom_clean.is_empty() {
        return Err(AppError::validation("Le nom de la zone est obligatoire."));
    }
    if nom_clean.chars().count() > 80 {
        return Err(AppError::validation("Le nom de la zone est trop long."));
    }
    with_savepoint(conn, "sp_creer_zone", |tx| {
        if tx.query_row("SELECT id FROM bac WHERE id = ?1", params![bac_id], |r| r.get::<_, i64>(0)).optional()?.is_none() {
            return Err(AppError::not_found(format!("Bac #{bac_id} introuvable.")));
        }
        let ord = match ordre {
            Some(o) if o >= 1 => o,
            Some(_) => return Err(AppError::validation("L'ordre doit être strictement positif.")),
            None => {
                let max_o: i64 = tx.query_row(
                    "SELECT COALESCE(MAX(ordre), 0) FROM emplacement WHERE type = 'zone de bac' AND bac_id = ?1",
                    params![bac_id],
                    |r| r.get(0),
                )?;
                max_o + 1
            }
        };
        Ok(tx.query_row(
            "INSERT INTO emplacement (type, bac_id, nom, ordre) VALUES ('zone de bac', ?1, ?2, ?3)
             RETURNING id, type, tour_id, bac_id, plateau_id, position, nom, ordre",
            params![bac_id, nom_clean, ord],
            map_emp,
        )?)
    })
}

pub fn modifier_zone_bac(
    conn: &Connection,
    zone_id: i64,
    nom: Option<String>,
    ordre: Option<i64>,
) -> AppResult<EmplacementRecord> {
    if nom.is_none() && ordre.is_none() {
        return Err(AppError::validation(
            "Au moins un champ (nom ou ordre) doit être fourni.",
        ));
    }
    let existing = conn
        .query_row(
            "SELECT id, type, tour_id, bac_id, plateau_id, position, nom, ordre FROM emplacement WHERE id = ?1",
            params![zone_id],
            map_emp,
        )
        .optional()?
        .ok_or_else(|| AppError::not_found(format!("Zone de bac #{zone_id} introuvable.")))?;

    if existing.emp_type != "zone de bac" {
        return Err(AppError::validation(format!(
            "L'emplacement #{zone_id} n'est pas une zone de bac (type : {}).",
            existing.emp_type
        )));
    }

    let next_nom = match nom {
        Some(n) => {
            let t = n.trim().to_string();
            if t.is_empty() {
                return Err(AppError::validation("Le nom de la zone ne peut pas être vide."));
            }
            Some(t)
        }
        None => existing.nom,
    };
    let next_ordre = match ordre {
        Some(o) if o >= 1 => Some(o),
        Some(_) => return Err(AppError::validation("L'ordre doit être strictement positif.")),
        None => existing.ordre,
    };

    Ok(conn.query_row(
        "UPDATE emplacement SET nom = ?1, ordre = ?2 WHERE id = ?3
         RETURNING id, type, tour_id, bac_id, plateau_id, position, nom, ordre",
        params![next_nom, next_ordre, zone_id],
        map_emp,
    )?)
}

pub fn reordonner_zones_bac(
    conn: &Connection,
    bac_id: i64,
    zone_ids: &[i64],
) -> AppResult<Vec<EmplacementRecord>> {
    if zone_ids.is_empty() {
        return Err(AppError::validation("La liste des zones à réordonner ne peut pas être vide."));
    }
    let unique: HashSet<i64> = zone_ids.iter().copied().collect();
    if unique.len() != zone_ids.len() {
        return Err(AppError::validation("La liste des zones contient des doublons."));
    }

    with_savepoint(conn, "sp_reord_zones", |tx| {
        let bac_num: String = tx
            .query_row("SELECT numero FROM bac WHERE id = ?1", params![bac_id], |r| r.get(0))
            .optional()?
            .ok_or_else(|| AppError::not_found(format!("Bac #{bac_id} introuvable.")))?;

        let existantes: Vec<i64> = tx
            .prepare("SELECT id FROM emplacement WHERE type = 'zone de bac' AND bac_id = ?1")?
            .query_map(params![bac_id], |r| r.get(0))?
            .collect::<Result<Vec<_>, _>>()?;
        let set_ex: HashSet<i64> = existantes.iter().copied().collect();

        for &id in zone_ids {
            if !set_ex.contains(&id) {
                return Err(AppError::validation(format!(
                    "La zone #{id} n'appartient pas au bac {bac_num}."
                )));
            }
        }
        if zone_ids.len() != existantes.len() {
            return Err(AppError::validation(format!(
                "Toutes les zones du bac {bac_num} ({}) doivent être fournies pour le réordonnancement.",
                existantes.len()
            )));
        }

        for (idx, &zid) in zone_ids.iter().enumerate() {
            tx.execute(
                "UPDATE emplacement SET ordre = ?1 WHERE id = ?2",
                params![(idx + 1) as i64, zid],
            )?;
        }

        Ok(tx
            .prepare("SELECT id, type, tour_id, bac_id, plateau_id, position, nom, ordre FROM emplacement WHERE type = 'zone de bac' AND bac_id = ?1 ORDER BY ordre ASC, id ASC")?
            .query_map(params![bac_id], map_emp)?
            .collect::<Result<Vec<_>, _>>()?)
    })
}

pub fn supprimer_zone_bac(conn: &Connection, zone_id: i64) -> AppResult<EmplacementRecord> {
    with_savepoint(conn, "sp_suppr_zone", |tx| {
        let existing = tx
            .query_row(
                "SELECT id, type, tour_id, bac_id, plateau_id, position, nom, ordre FROM emplacement WHERE id = ?1",
                params![zone_id],
                map_emp,
            )
            .optional()?
            .ok_or_else(|| AppError::not_found(format!("Zone de bac #{zone_id} introuvable.")))?;

        if existing.emp_type != "zone de bac" {
            return Err(AppError::validation(format!(
                "L'emplacement #{zone_id} n'est pas une zone de bac (type : {}).",
                existing.emp_type
            )));
        }

        let label = format!("la zone \"{}\"", existing.nom.clone().unwrap_or_else(|| format!("#{zone_id}")));
        verifier_emplacements_supprimables(tx, &[zone_id], &label)?;
        tx.execute("DELETE FROM emplacement WHERE id = ?1", params![zone_id])?;
        Ok(existing)
    })
}

pub struct VerificationCapaciteResult {
    pub emplacement: EmplacementRecord,
    pub capacite_max: Option<i64>,
    pub nb_plants_actifs: i64,
}

pub fn verifier_capacite_emplacement(
    conn: &Connection,
    emplacement_id: i64,
    quantite_ajout: i64,
    strict_alveole: bool,
) -> AppResult<VerificationCapaciteResult> {
    if quantite_ajout < 1 {
        return Err(AppError::validation(
            "La quantité à ajouter doit être un entier strictement positif.",
        ));
    }

    let emp = conn
        .query_row(
            "SELECT id, type, tour_id, bac_id, plateau_id, position, nom, ordre FROM emplacement WHERE id = ?1",
            params![emplacement_id],
            map_emp,
        )
        .optional()?
        .ok_or_else(|| AppError::not_found(format!("Emplacement #{emplacement_id} introuvable.")))?;

    let nb_actifs: i64 = conn.query_row(
        "SELECT COUNT(*) FROM plant WHERE emplacement_id = ?1 AND etat != 'arraché'",
        params![emplacement_id],
        |r| r.get(0),
    )?;

    if emp.emp_type == "godet" {
        if nb_actifs + quantite_ajout > CAPACITE_MAX_GODET {
            return Err(AppError::capacity(
                format!(
                    "Capacité dépassée pour le godet #{emplacement_id} : capacité maximale = {CAPACITE_MAX_GODET}, occupé = {nb_actifs}, ajout demandé = {quantite_ajout}."
                ),
                Some(json!({
                    "emplacementId": emplacement_id,
                    "type": emp.emp_type,
                    "capaciteMax": CAPACITE_MAX_GODET,
                    "nbPlantsActifs": nb_actifs,
                    "quantiteAjout": quantite_ajout
                })),
            ));
        }
        return Ok(VerificationCapaciteResult {
            emplacement: emp,
            capacite_max: Some(CAPACITE_MAX_GODET),
            nb_plants_actifs: nb_actifs,
        });
    }

    if emp.emp_type == "alvéole" && strict_alveole {
        if nb_actifs + quantite_ajout > 1 {
            return Err(AppError::capacity(
                format!("L'alvéole #{emplacement_id} est déjà occupée par {nb_actifs} plant(s) actif(s)."),
                Some(json!({
                    "emplacementId": emplacement_id,
                    "type": emp.emp_type,
                    "capaciteMax": 1,
                    "nbPlantsActifs": nb_actifs,
                    "quantiteAjout": quantite_ajout
                })),
            ));
        }
        return Ok(VerificationCapaciteResult {
            emplacement: emp,
            capacite_max: Some(1),
            nb_plants_actifs: nb_actifs,
        });
    }

    Ok(VerificationCapaciteResult {
        emplacement: emp,
        capacite_max: None,
        nb_plants_actifs: nb_actifs,
    })
}

pub fn enregistrer_placement_plateau(
    conn: &Connection,
    plateau_id: i64,
    date: Option<&str>,
    lieu: &str,
    exposition: &str,
    statut: &str,
) -> AppResult<PlacementPlateauVue> {
    validate_enum(lieu, LIEUX, "Lieu")?;
    validate_enum(exposition, EXPOSITIONS, "Exposition")?;
    validate_enum(statut, STATUTS_PLACEMENT, "Statut de placement")?;
    let date_val = match date {
        Some(d) => {
            validate_iso_date(d)?;
            d.to_string()
        }
        None => today_iso(),
    };
    if conn.query_row("SELECT id FROM plateau_semis WHERE id = ?1", params![plateau_id], |r| r.get::<_, i64>(0)).optional()?.is_none() {
        return Err(AppError::not_found(format!("Plateau de semis #{plateau_id} introuvable.")));
    }

    Ok(conn.query_row(
        "INSERT INTO placement_plateau (plateau_id, date, lieu, exposition, statut, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)
         RETURNING id, plateau_id, date, lieu, exposition, statut, created_at",
        params![plateau_id, date_val, lieu, exposition, statut, now_iso_utc()],
        map_placement,
    )?)
}

pub fn valider_placement_plateau(
    conn: &Connection,
    placement_id: i64,
    lieu: Option<&str>,
    exposition: Option<&str>,
    date: Option<&str>,
) -> AppResult<PlacementPlateauVue> {
    let existing = conn
        .query_row(
            "SELECT id, plateau_id, date, lieu, exposition, statut, created_at FROM placement_plateau WHERE id = ?1",
            params![placement_id],
            map_placement,
        )
        .optional()?
        .ok_or_else(|| AppError::not_found(format!("Placement de plateau #{placement_id} introuvable.")))?;

    let next_lieu = match lieu {
        Some(l) => {
            validate_enum(l, LIEUX, "Lieu")?;
            l.to_string()
        }
        None => existing.lieu,
    };
    let next_exp = match exposition {
        Some(e) => {
            validate_enum(e, EXPOSITIONS, "Exposition")?;
            e.to_string()
        }
        None => existing.exposition,
    };
    let next_date = match date {
        Some(d) => {
            validate_iso_date(d)?;
            d.to_string()
        }
        None => existing.date,
    };

    Ok(conn.query_row(
        "UPDATE placement_plateau SET statut = 'validé', lieu = ?1, exposition = ?2, date = ?3
         WHERE id = ?4
         RETURNING id, plateau_id, date, lieu, exposition, statut, created_at",
        params![next_lieu, next_exp, next_date, placement_id],
        map_placement,
    )?)
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AgencementItemInput {
    pub type_element: String,
    pub code_element: String,
    pub tour_id: Option<i64>,
    pub bac_id: Option<i64>,
    pub x: f64,
    pub y: f64,
    pub largeur: f64,
    pub hauteur: f64,
    #[serde(default)]
    pub orientation: f64,
    pub label: Option<String>,
}

pub fn mettre_a_jour_agencement(
    conn: &Connection,
    items: Vec<AgencementItemInput>,
) -> AppResult<Vec<AgencementVisuelVue>> {
    if items.is_empty() {
        return Err(AppError::validation(
            "Au moins un élément d'agencement doit être fourni.",
        ));
    }
    let mut codes = HashSet::new();
    for item in &items {
        validate_enum(&item.type_element, TYPES_ELEMENT_AGENCEMENT, "Type d'élément")?;
        let code = item.code_element.trim();
        if code.is_empty() {
            return Err(AppError::validation("Le code d'élément est obligatoire."));
        }
        if !codes.insert(code.to_string()) {
            return Err(AppError::validation(
                "Deux éléments d'agencement ne peuvent pas partager le même codeElement.",
            ));
        }
        if !(item.largeur > 0.0 && item.largeur.is_finite() && item.hauteur > 0.0 && item.hauteur.is_finite()) {
            return Err(AppError::validation("largeur et hauteur doivent être strictement positives."));
        }
    }

    with_savepoint(conn, "sp_agencement", |tx| {
        for item in &items {
            if let Some(tid) = item.tour_id {
                if tx.query_row("SELECT id FROM tour WHERE id = ?1", params![tid], |r| r.get::<_, i64>(0)).optional()?.is_none() {
                    return Err(AppError::not_found(format!("Tour #{tid} introuvable.")));
                }
            }
            if let Some(bid) = item.bac_id {
                if tx.query_row("SELECT id FROM bac WHERE id = ?1", params![bid], |r| r.get::<_, i64>(0)).optional()?.is_none() {
                    return Err(AppError::not_found(format!("Bac #{bid} introuvable.")));
                }
            }
            let code = item.code_element.trim();
            let label = item.label.as_deref().map(str::trim);
            tx.execute(
                "INSERT INTO agencement_visuel
                 (type_element, code_element, tour_id, bac_id, x, y, largeur, hauteur, orientation, label)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
                 ON CONFLICT(code_element) DO UPDATE SET
                   type_element = excluded.type_element,
                   tour_id = excluded.tour_id,
                   bac_id = excluded.bac_id,
                   x = excluded.x,
                   y = excluded.y,
                   largeur = excluded.largeur,
                   hauteur = excluded.hauteur,
                   orientation = excluded.orientation,
                   label = excluded.label",
                params![
                    item.type_element,
                    code,
                    item.tour_id,
                    item.bac_id,
                    item.x,
                    item.y,
                    item.largeur,
                    item.hauteur,
                    item.orientation,
                    label,
                ],
            )?;
        }
        lister_agencement(tx)
    })
}
