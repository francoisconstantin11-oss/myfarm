use std::collections::{HashMap, HashSet};
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use serde_json::json;

use crate::db::with_savepoint;
use crate::error::{AppError, AppResult};
use crate::modules::cultures_semences::ConsommableSemisRecord;
use crate::modules::emplacements::{
    calculer_statut_plateau, enregistrer_placement_plateau, suggerer_placement_plateau,
    verifier_capacite_emplacement, PlacementPlateauVue, SuggestionPlacementResult,
};
use crate::modules::tracabilite::{enregistrer_operation, JournalOperationRecord};
use crate::shared::constants::{
    transitions_autorisees_groupe, transitions_autorisees_plant, CAPACITE_MAX_GODET,
};
use crate::shared::dates::{ajouter_jours_iso, today_iso, validate_iso_date};
use crate::shared::enums::{
    validate_enum, ETATS_PLANT, EXPOSITIONS, LIEUX, ORIGINES_PLANT, STATUTS_PLACEMENT,
};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlantRecord {
    pub id: i64,
    pub variete_id: i64,
    pub origine: String,
    pub lot_graines_id: Option<i64>,
    pub date_semis: Option<String>,
    pub nombre_graines: Option<i64>,
    pub fournisseur_id: Option<i64>,
    pub reference_fournisseur: Option<String>,
    pub date_achat: Option<String>,
    pub emplacement_id: i64,
    pub etat: String,
    pub production_graines: bool,
    pub date_cible_germination: Option<String>,
    pub date_cible_recolte: Option<String>,
    pub date_arrachage: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HistoriqueEtatPlantRecord {
    pub id: i64,
    pub plant_id: i64,
    pub etat: String,
    pub date: String,
    pub ordre: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GroupePlantsRecord {
    pub id: i64,
    pub variete_id: i64,
    pub emplacement_id: i64,
    pub lot_graines_id: i64,
    pub nombre_graines: i64,
    pub date_semis: String,
    pub etat: String,
    pub date_cible_germination: Option<String>,
    pub date_cible_recolte: Option<String>,
    pub date_arrachage: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HistoriqueEtatGroupeRecord {
    pub id: i64,
    pub groupe_id: i64,
    pub etat: String,
    pub date: String,
    pub ordre: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MouvementRecord {
    pub id: i64,
    pub plant_id: i64,
    pub date: String,
    pub emplacement_origine_id: i64,
    pub emplacement_destination_id: i64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EmplacementResume {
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
    pub libelle: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MouvementEnrichi {
    #[serde(flatten)]
    pub mouvement: MouvementRecord,
    pub emplacement_origine_libelle: String,
    pub emplacement_destination_libelle: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlantEnrichi {
    #[serde(flatten)]
    pub plant: PlantRecord,
    pub variete_nom: String,
    pub culture_id: i64,
    pub culture_nom: String,
    pub unite_recolte: String,
    pub fournisseur_nom: Option<String>,
    pub emplacement: EmplacementResume,
    pub historique: Vec<HistoriqueEtatPlantRecord>,
    pub mouvements: Vec<MouvementEnrichi>,
    pub transitions_autorisees: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GroupeEnrichi {
    #[serde(flatten)]
    pub groupe: GroupePlantsRecord,
    pub variete_nom: String,
    pub culture_id: i64,
    pub culture_nom: String,
    pub unite_recolte: String,
    pub emplacement: EmplacementResume,
    pub historique: Vec<HistoriqueEtatGroupeRecord>,
    pub transitions_autorisees: Vec<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SuggestionEmplacementRepiquageItem {
    pub affectation_id: i64,
    pub plan_occupation_id: i64,
    pub emplacement: EmplacementResume,
    pub date_debut: String,
    pub date_fin: String,
    pub justification: Option<String>,
    pub disponible: bool,
    pub nb_plants_actifs: i64,
    pub nb_groupes_actifs: i64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SuggestionEmplacementRepiquageResult {
    pub variete_id: i64,
    pub plan_occupation_id: Option<i64>,
    pub suggestions: Vec<SuggestionEmplacementRepiquageItem>,
    pub emplacement_recommande: Option<SuggestionEmplacementRepiquageItem>,
}

pub fn map_plant(r: &rusqlite::Row<'_>) -> rusqlite::Result<PlantRecord> {
    Ok(PlantRecord {
        id: r.get("id")?,
        variete_id: r.get("variete_id")?,
        origine: r.get("origine")?,
        lot_graines_id: r.get("lot_graines_id")?,
        date_semis: r.get("date_semis")?,
        nombre_graines: r.get("nombre_graines")?,
        fournisseur_id: r.get("fournisseur_id")?,
        reference_fournisseur: r.get("reference_fournisseur")?,
        date_achat: r.get("date_achat")?,
        emplacement_id: r.get("emplacement_id")?,
        etat: r.get("etat")?,
        production_graines: r.get("production_graines")?,
        date_cible_germination: r.get("date_cible_germination")?,
        date_cible_recolte: r.get("date_cible_recolte")?,
        date_arrachage: r.get("date_arrachage")?,
    })
}

pub fn map_groupe(r: &rusqlite::Row<'_>) -> rusqlite::Result<GroupePlantsRecord> {
    Ok(GroupePlantsRecord {
        id: r.get("id")?,
        variete_id: r.get("variete_id")?,
        emplacement_id: r.get("emplacement_id")?,
        lot_graines_id: r.get("lot_graines_id")?,
        nombre_graines: r.get("nombre_graines")?,
        date_semis: r.get("date_semis")?,
        etat: r.get("etat")?,
        date_cible_germination: r.get("date_cible_germination")?,
        date_cible_recolte: r.get("date_cible_recolte")?,
        date_arrachage: r.get("date_arrachage")?,
    })
}

fn map_hist_plant(r: &rusqlite::Row<'_>) -> rusqlite::Result<HistoriqueEtatPlantRecord> {
    Ok(HistoriqueEtatPlantRecord {
        id: r.get("id")?,
        plant_id: r.get("plant_id")?,
        etat: r.get("etat")?,
        date: r.get("date")?,
        ordre: r.get("ordre")?,
    })
}

fn map_hist_groupe(r: &rusqlite::Row<'_>) -> rusqlite::Result<HistoriqueEtatGroupeRecord> {
    Ok(HistoriqueEtatGroupeRecord {
        id: r.get("id")?,
        groupe_id: r.get("groupe_id")?,
        etat: r.get("etat")?,
        date: r.get("date")?,
        ordre: r.get("ordre")?,
    })
}

fn map_mouvement(r: &rusqlite::Row<'_>) -> rusqlite::Result<MouvementRecord> {
    Ok(MouvementRecord {
        id: r.get("id")?,
        plant_id: r.get("plant_id")?,
        date: r.get("date")?,
        emplacement_origine_id: r.get("emplacement_origine_id")?,
        emplacement_destination_id: r.get("emplacement_destination_id")?,
    })
}

pub fn verifier_transition_plant(etat_courant: &str, nouvel_etat: &str) -> AppResult<()> {
    let autorisees = transitions_autorisees_plant(etat_courant);
    if !autorisees.contains(&nouvel_etat) {
        let suffixe = if autorisees.is_empty() {
            "Cet état est terminal : aucune transition supplémentaire n'est autorisée.".to_string()
        } else {
            format!("Transitions autorisées : {}.", autorisees.join(", "))
        };
        return Err(AppError::invalid_transition(
            format!("Transition d'état interdite pour un plant : « {etat_courant} » → « {nouvel_etat} ». {suffixe}"),
            Some(json!({
                "entite": "plant",
                "etatCourant": etat_courant,
                "nouvelEtat": nouvel_etat,
                "transitionsAutorisees": autorisees
            })),
        ));
    }
    Ok(())
}

pub fn verifier_transition_groupe(etat_courant: &str, nouvel_etat: &str) -> AppResult<()> {
    let autorisees = transitions_autorisees_groupe(etat_courant);
    if !autorisees.contains(&nouvel_etat) {
        let suffixe = if autorisees.is_empty() {
            "Cet état est terminal : aucune transition supplémentaire n'est autorisée.".to_string()
        } else {
            format!("Transitions autorisées : {}.", autorisees.join(", "))
        };
        return Err(AppError::invalid_transition(
            format!("Transition d'état interdite pour un groupe de plants : « {etat_courant} » → « {nouvel_etat} ». {suffixe}"),
            Some(json!({
                "entite": "groupe",
                "etatCourant": etat_courant,
                "nouvelEtat": nouvel_etat,
                "transitionsAutorisees": autorisees
            })),
        ));
    }
    Ok(())
}

pub fn formater_libelle_emplacement(
    id: i64,
    emp_type: &str,
    tour_numero: Option<&str>,
    bac_numero: Option<&str>,
    plateau_numero: Option<&str>,
    position: Option<i64>,
    nom: Option<&str>,
) -> String {
    match emp_type {
        "godet" => format!(
            "{} · G{}",
            tour_numero.unwrap_or("Tour"),
            position.map(|p| p.to_string()).unwrap_or_else(|| "?".to_string())
        ),
        "seau" => match (tour_numero, nom) {
            (Some(t), Some(n)) => format!("{t} · {n}"),
            (_, Some(n)) => n.to_string(),
            (Some(t), None) => t.to_string(),
            _ => format!("Seau #{id}"),
        },
        "alvéole" => format!(
            "{} · A{}",
            plateau_numero.unwrap_or("Plateau"),
            position.map(|p| p.to_string()).unwrap_or_else(|| "?".to_string())
        ),
        _ => {
            let prefix = bac_numero.unwrap_or("Bac");
            match nom {
                Some(n) => format!("{prefix} · {n}"),
                None => format!("{prefix} · Zone #{id}"),
            }
        }
    }
}

pub fn construire_emplacements_map(
    conn: &Connection,
    ids: Option<&[i64]>,
) -> AppResult<HashMap<i64, EmplacementResume>> {
    if let Some(slice) = ids {
        if slice.is_empty() {
            return Ok(HashMap::new());
        }
    }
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

    let rows: Vec<(i64, String, Option<i64>, Option<i64>, Option<i64>, Option<i64>, Option<String>, Option<i64>)> =
        if let Some(slice) = ids {
            let ph = vec!["?"; slice.len()].join(",");
            let vals: Vec<rusqlite::types::Value> = slice.iter().map(|&i| i.into()).collect();
            let sql = format!(
                "SELECT id, type, tour_id, bac_id, plateau_id, position, nom, ordre FROM emplacement WHERE id IN ({ph})"
            );
            conn.prepare(&sql)?
                .query_map(rusqlite::params_from_iter(vals.iter()), |r| {
                    Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?, r.get(5)?, r.get(6)?, r.get(7)?))
                })?
                .collect::<Result<Vec<_>, _>>()?
        } else {
            conn.prepare("SELECT id, type, tour_id, bac_id, plateau_id, position, nom, ordre FROM emplacement")?
                .query_map([], |r| {
                    Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?, r.get(5)?, r.get(6)?, r.get(7)?))
                })?
                .collect::<Result<Vec<_>, _>>()?
        };

    let mut map = HashMap::new();
    for (id, emp_type, tour_id, bac_id, plateau_id, position, nom, ordre) in rows {
        let tour_numero = tour_id.and_then(|i| tours_map.get(&i).cloned());
        let bac_numero = bac_id.and_then(|i| bacs_map.get(&i).cloned());
        let plateau_numero = plateau_id.and_then(|i| plateaux_map.get(&i).cloned());
        let libelle = formater_libelle_emplacement(
            id,
            &emp_type,
            tour_numero.as_deref(),
            bac_numero.as_deref(),
            plateau_numero.as_deref(),
            position,
            nom.as_deref(),
        );
        map.insert(
            id,
            EmplacementResume {
                id,
                emp_type,
                tour_id,
                tour_numero,
                bac_id,
                bac_numero,
                plateau_id,
                plateau_numero,
                position,
                nom,
                ordre,
                libelle,
            },
        );
    }
    Ok(map)
}

// ============================================================================
// Queries Plants & Groupes
// ============================================================================

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FiltrerPlantsInput {
    pub etat: Option<String>,
    pub actifs_uniquement: Option<bool>,
    pub variete_id: Option<i64>,
    pub culture_id: Option<i64>,
    pub emplacement_id: Option<i64>,
    pub plateau_id: Option<i64>,
    pub tour_id: Option<i64>,
    pub bac_id: Option<i64>,
    pub origine: Option<String>,
    pub production_graines: Option<bool>,
}

pub fn lister_plants(conn: &Connection, filtres: FiltrerPlantsInput) -> AppResult<Vec<PlantEnrichi>> {
    let mut clauses = Vec::new();
    let mut values: Vec<rusqlite::types::Value> = Vec::new();

    if let Some(ref e) = filtres.etat {
        validate_enum(e, ETATS_PLANT, "État du plant")?;
        clauses.push("p.etat = ?".to_string());
        values.push(e.clone().into());
    }
    if filtres.actifs_uniquement == Some(true) {
        clauses.push("p.etat != 'arraché'".to_string());
    }
    if let Some(v) = filtres.variete_id {
        clauses.push("p.variete_id = ?".to_string());
        values.push(v.into());
    }
    if let Some(c) = filtres.culture_id {
        clauses.push("v.culture_id = ?".to_string());
        values.push(c.into());
    }
    if let Some(e) = filtres.emplacement_id {
        clauses.push("p.emplacement_id = ?".to_string());
        values.push(e.into());
    }
    if let Some(pl) = filtres.plateau_id {
        clauses.push("e.plateau_id = ?".to_string());
        values.push(pl.into());
    }
    if let Some(t) = filtres.tour_id {
        clauses.push("e.tour_id = ?".to_string());
        values.push(t.into());
    }
    if let Some(b) = filtres.bac_id {
        clauses.push("e.bac_id = ?".to_string());
        values.push(b.into());
    }
    if let Some(ref o) = filtres.origine {
        validate_enum(o, ORIGINES_PLANT, "Origine du plant")?;
        clauses.push("p.origine = ?".to_string());
        values.push(o.clone().into());
    }
    if let Some(pg) = filtres.production_graines {
        clauses.push("p.production_graines = ?".to_string());
        values.push((if pg { 1i64 } else { 0i64 }).into());
    }

    let where_sql = if clauses.is_empty() {
        String::new()
    } else {
        format!("WHERE {}", clauses.join(" AND "))
    };
    let sql = format!(
        "SELECT p.id, p.variete_id, p.origine, p.lot_graines_id, p.date_semis, p.nombre_graines,
                p.fournisseur_id, p.reference_fournisseur, p.date_achat, p.emplacement_id,
                p.etat, p.production_graines, p.date_cible_germination, p.date_cible_recolte, p.date_arrachage,
                v.nom AS variete_nom, c.id AS culture_id, c.nom AS culture_nom, c.unite_recolte,
                f.nom AS fournisseur_nom
         FROM plant p
         INNER JOIN variete v ON p.variete_id = v.id
         INNER JOIN culture c ON v.culture_id = c.id
         INNER JOIN emplacement e ON p.emplacement_id = e.id
         LEFT JOIN fournisseur f ON p.fournisseur_id = f.id
         {where_sql}
         ORDER BY p.id DESC"
    );
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt
        .query_map(rusqlite::params_from_iter(values.iter()), |r| {
            Ok((
                map_plant(r)?,
                r.get::<_, String>("variete_nom")?,
                r.get::<_, i64>("culture_id")?,
                r.get::<_, String>("culture_nom")?,
                r.get::<_, String>("unite_recolte")?,
                r.get::<_, Option<String>>("fournisseur_nom")?,
            ))
        })?
        .collect::<Result<Vec<_>, _>>()?;

    if rows.is_empty() {
        return Ok(Vec::new());
    }

    let plant_ids: Vec<i64> = rows.iter().map(|r| r.0.id).collect();
    let ph = vec!["?"; plant_ids.len()].join(",");
    let id_vals: Vec<rusqlite::types::Value> = plant_ids.iter().map(|&i| i.into()).collect();

    let hist_rows = conn
        .prepare(&format!(
            "SELECT id, plant_id, etat, date, ordre FROM historique_etat_plant WHERE plant_id IN ({ph}) ORDER BY ordre ASC, id ASC"
        ))?
        .query_map(rusqlite::params_from_iter(id_vals.iter()), map_hist_plant)?
        .collect::<Result<Vec<_>, _>>()?;

    let mouv_rows = conn
        .prepare(&format!(
            "SELECT id, plant_id, date, emplacement_origine_id, emplacement_destination_id FROM mouvement WHERE plant_id IN ({ph}) ORDER BY date ASC, id ASC"
        ))?
        .query_map(rusqlite::params_from_iter(id_vals.iter()), map_mouvement)?
        .collect::<Result<Vec<_>, _>>()?;

    let mut emp_ids = HashSet::new();
    for r in &rows {
        emp_ids.insert(r.0.emplacement_id);
    }
    for m in &mouv_rows {
        emp_ids.insert(m.emplacement_origine_id);
        emp_ids.insert(m.emplacement_destination_id);
    }
    let emp_vec: Vec<i64> = emp_ids.into_iter().collect();
    let emp_map = construire_emplacements_map(conn, Some(&emp_vec))?;

    let mut hist_by_plant: HashMap<i64, Vec<HistoriqueEtatPlantRecord>> = HashMap::new();
    for h in hist_rows {
        hist_by_plant.entry(h.plant_id).or_default().push(h);
    }
    let mut mouv_by_plant: HashMap<i64, Vec<MouvementEnrichi>> = HashMap::new();
    for m in mouv_rows {
        let orig_lib = emp_map
            .get(&m.emplacement_origine_id)
            .map(|e| e.libelle.clone())
            .unwrap_or_else(|| format!("Emplacement #{}", m.emplacement_origine_id));
        let dest_lib = emp_map
            .get(&m.emplacement_destination_id)
            .map(|e| e.libelle.clone())
            .unwrap_or_else(|| format!("Emplacement #{}", m.emplacement_destination_id));
        mouv_by_plant.entry(m.plant_id).or_default().push(MouvementEnrichi {
            mouvement: m,
            emplacement_origine_libelle: orig_lib,
            emplacement_destination_libelle: dest_lib,
        });
    }

    Ok(rows
        .into_iter()
        .map(|(p, vnom, cid, cnom, unite, fnom)| {
            let pid = p.id;
            let emp = emp_map[&p.emplacement_id].clone();
            let trans = transitions_autorisees_plant(&p.etat)
                .iter()
                .map(|s| s.to_string())
                .collect();
            PlantEnrichi {
                plant: p,
                variete_nom: vnom,
                culture_id: cid,
                culture_nom: cnom,
                unite_recolte: unite,
                fournisseur_nom: fnom,
                emplacement: emp,
                historique: hist_by_plant.remove(&pid).unwrap_or_default(),
                mouvements: mouv_by_plant.remove(&pid).unwrap_or_default(),
                transitions_autorisees: trans,
            }
        })
        .collect())
}

pub fn obtenir_plant(conn: &Connection, id: i64) -> AppResult<PlantEnrichi> {
    let row = conn
        .query_row(
            "SELECT p.id, p.variete_id, p.origine, p.lot_graines_id, p.date_semis, p.nombre_graines,
                    p.fournisseur_id, p.reference_fournisseur, p.date_achat, p.emplacement_id,
                    p.etat, p.production_graines, p.date_cible_germination, p.date_cible_recolte, p.date_arrachage,
                    v.nom AS variete_nom, c.id AS culture_id, c.nom AS culture_nom, c.unite_recolte,
                    f.nom AS fournisseur_nom
             FROM plant p
             INNER JOIN variete v ON p.variete_id = v.id
             INNER JOIN culture c ON v.culture_id = c.id
             LEFT JOIN fournisseur f ON p.fournisseur_id = f.id
             WHERE p.id = ?1",
            params![id],
            |r| {
                Ok((
                    map_plant(r)?,
                    r.get::<_, String>("variete_nom")?,
                    r.get::<_, i64>("culture_id")?,
                    r.get::<_, String>("culture_nom")?,
                    r.get::<_, String>("unite_recolte")?,
                    r.get::<_, Option<String>>("fournisseur_nom")?,
                ))
            },
        )
        .optional()?
        .ok_or_else(|| AppError::not_found(format!("Plant introuvable (id={id}).")))?;

    let hist = conn
        .prepare("SELECT id, plant_id, etat, date, ordre FROM historique_etat_plant WHERE plant_id = ?1 ORDER BY ordre ASC, id ASC")?
        .query_map(params![id], map_hist_plant)?
        .collect::<Result<Vec<_>, _>>()?;

    let mouvs = conn
        .prepare("SELECT id, plant_id, date, emplacement_origine_id, emplacement_destination_id FROM mouvement WHERE plant_id = ?1 ORDER BY date ASC, id ASC")?
        .query_map(params![id], map_mouvement)?
        .collect::<Result<Vec<_>, _>>()?;

    let mut emp_ids = HashSet::from([row.0.emplacement_id]);
    for m in &mouvs {
        emp_ids.insert(m.emplacement_origine_id);
        emp_ids.insert(m.emplacement_destination_id);
    }
    let emp_vec: Vec<i64> = emp_ids.into_iter().collect();
    let emp_map = construire_emplacements_map(conn, Some(&emp_vec))?;

    let mouvements = mouvs
        .into_iter()
        .map(|m| {
            let orig_lib = emp_map
                .get(&m.emplacement_origine_id)
                .map(|e| e.libelle.clone())
                .unwrap_or_else(|| format!("Emplacement #{}", m.emplacement_origine_id));
            let dest_lib = emp_map
                .get(&m.emplacement_destination_id)
                .map(|e| e.libelle.clone())
                .unwrap_or_else(|| format!("Emplacement #{}", m.emplacement_destination_id));
            MouvementEnrichi {
                mouvement: m,
                emplacement_origine_libelle: orig_lib,
                emplacement_destination_libelle: dest_lib,
            }
        })
        .collect();

    let emp = emp_map[&row.0.emplacement_id].clone();
    let trans = transitions_autorisees_plant(&row.0.etat)
        .iter()
        .map(|s| s.to_string())
        .collect();

    Ok(PlantEnrichi {
        plant: row.0,
        variete_nom: row.1,
        culture_id: row.2,
        culture_nom: row.3,
        unite_recolte: row.4,
        fournisseur_nom: row.5,
        emplacement: emp,
        historique: hist,
        mouvements,
        transitions_autorisees: trans,
    })
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FiltrerGroupesInput {
    pub etat: Option<String>,
    pub actifs_uniquement: Option<bool>,
    pub variete_id: Option<i64>,
    pub culture_id: Option<i64>,
    pub emplacement_id: Option<i64>,
    pub bac_id: Option<i64>,
    pub tour_id: Option<i64>,
}

pub fn lister_groupes(conn: &Connection, filtres: FiltrerGroupesInput) -> AppResult<Vec<GroupeEnrichi>> {
    let mut clauses = Vec::new();
    let mut values: Vec<rusqlite::types::Value> = Vec::new();

    if let Some(ref e) = filtres.etat {
        validate_enum(e, ETATS_PLANT, "État du groupe")?;
        clauses.push("g.etat = ?".to_string());
        values.push(e.clone().into());
    }
    if filtres.actifs_uniquement == Some(true) {
        clauses.push("g.etat != 'arraché'".to_string());
    }
    if let Some(v) = filtres.variete_id {
        clauses.push("g.variete_id = ?".to_string());
        values.push(v.into());
    }
    if let Some(c) = filtres.culture_id {
        clauses.push("v.culture_id = ?".to_string());
        values.push(c.into());
    }
    if let Some(e) = filtres.emplacement_id {
        clauses.push("g.emplacement_id = ?".to_string());
        values.push(e.into());
    }
    if let Some(b) = filtres.bac_id {
        clauses.push("e.bac_id = ?".to_string());
        values.push(b.into());
    }
    if let Some(t) = filtres.tour_id {
        clauses.push("e.tour_id = ?".to_string());
        values.push(t.into());
    }

    let where_sql = if clauses.is_empty() {
        String::new()
    } else {
        format!("WHERE {}", clauses.join(" AND "))
    };
    let sql = format!(
        "SELECT g.id, g.variete_id, g.emplacement_id, g.lot_graines_id, g.nombre_graines,
                g.date_semis, g.etat, g.date_cible_germination, g.date_cible_recolte, g.date_arrachage,
                v.nom AS variete_nom, c.id AS culture_id, c.nom AS culture_nom, c.unite_recolte
         FROM groupe_plants g
         INNER JOIN variete v ON g.variete_id = v.id
         INNER JOIN culture c ON v.culture_id = c.id
         INNER JOIN emplacement e ON g.emplacement_id = e.id
         {where_sql}
         ORDER BY g.id DESC"
    );
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt
        .query_map(rusqlite::params_from_iter(values.iter()), |r| {
            Ok((
                map_groupe(r)?,
                r.get::<_, String>("variete_nom")?,
                r.get::<_, i64>("culture_id")?,
                r.get::<_, String>("culture_nom")?,
                r.get::<_, String>("unite_recolte")?,
            ))
        })?
        .collect::<Result<Vec<_>, _>>()?;

    if rows.is_empty() {
        return Ok(Vec::new());
    }

    let g_ids: Vec<i64> = rows.iter().map(|r| r.0.id).collect();
    let ph = vec!["?"; g_ids.len()].join(",");
    let id_vals: Vec<rusqlite::types::Value> = g_ids.iter().map(|&i| i.into()).collect();
    let hist_rows = conn
        .prepare(&format!(
            "SELECT id, groupe_id, etat, date, ordre FROM historique_etat_groupe WHERE groupe_id IN ({ph}) ORDER BY ordre ASC, id ASC"
        ))?
        .query_map(rusqlite::params_from_iter(id_vals.iter()), map_hist_groupe)?
        .collect::<Result<Vec<_>, _>>()?;

    let mut hist_by_g: HashMap<i64, Vec<HistoriqueEtatGroupeRecord>> = HashMap::new();
    for h in hist_rows {
        hist_by_g.entry(h.groupe_id).or_default().push(h);
    }

    let emp_ids: Vec<i64> = rows.iter().map(|r| r.0.emplacement_id).collect::<HashSet<_>>().into_iter().collect();
    let emp_map = construire_emplacements_map(conn, Some(&emp_ids))?;

    Ok(rows
        .into_iter()
        .map(|(g, vnom, cid, cnom, unite)| {
            let gid = g.id;
            let emp = emp_map[&g.emplacement_id].clone();
            let trans = transitions_autorisees_groupe(&g.etat)
                .iter()
                .map(|s| s.to_string())
                .collect();
            GroupeEnrichi {
                groupe: g,
                variete_nom: vnom,
                culture_id: cid,
                culture_nom: cnom,
                unite_recolte: unite,
                emplacement: emp,
                historique: hist_by_g.remove(&gid).unwrap_or_default(),
                transitions_autorisees: trans,
            }
        })
        .collect())
}

pub fn obtenir_groupe(conn: &Connection, id: i64) -> AppResult<GroupeEnrichi> {
    let row = conn
        .query_row(
            "SELECT g.id, g.variete_id, g.emplacement_id, g.lot_graines_id, g.nombre_graines,
                    g.date_semis, g.etat, g.date_cible_germination, g.date_cible_recolte, g.date_arrachage,
                    v.nom AS variete_nom, c.id AS culture_id, c.nom AS culture_nom, c.unite_recolte
             FROM groupe_plants g
             INNER JOIN variete v ON g.variete_id = v.id
             INNER JOIN culture c ON v.culture_id = c.id
             WHERE g.id = ?1",
            params![id],
            |r| {
                Ok((
                    map_groupe(r)?,
                    r.get::<_, String>("variete_nom")?,
                    r.get::<_, i64>("culture_id")?,
                    r.get::<_, String>("culture_nom")?,
                    r.get::<_, String>("unite_recolte")?,
                ))
            },
        )
        .optional()?
        .ok_or_else(|| AppError::not_found(format!("Groupe de plants introuvable (id={id}).")))?;

    let hist = conn
        .prepare("SELECT id, groupe_id, etat, date, ordre FROM historique_etat_groupe WHERE groupe_id = ?1 ORDER BY ordre ASC, id ASC")?
        .query_map(params![id], map_hist_groupe)?
        .collect::<Result<Vec<_>, _>>()?;
    let emp_map = construire_emplacements_map(conn, Some(&[row.0.emplacement_id]))?;
    let emp = emp_map[&row.0.emplacement_id].clone();
    let trans = transitions_autorisees_groupe(&row.0.etat)
        .iter()
        .map(|s| s.to_string())
        .collect();

    Ok(GroupeEnrichi {
        groupe: row.0,
        variete_nom: row.1,
        culture_id: row.2,
        culture_nom: row.3,
        unite_recolte: row.4,
        emplacement: emp,
        historique: hist,
        transitions_autorisees: trans,
    })
}

pub fn suggerer_emplacement_repiquage(
    conn: &Connection,
    variete_id: i64,
    date_reference: Option<&str>,
) -> AppResult<SuggestionEmplacementRepiquageResult> {
    if conn.query_row("SELECT id FROM variete WHERE id = ?1", params![variete_id], |r| r.get::<_, i64>(0)).optional()?.is_none() {
        return Err(AppError::not_found(format!("Variété introuvable (id={variete_id}).")));
    }

    let dernier_plan: Option<i64> = conn
        .query_row(
            "SELECT id FROM plan_occupation WHERE statut_validation = 'validé' ORDER BY date_validation DESC, id DESC LIMIT 1",
            [],
            |r| r.get(0),
        )
        .optional()?;

    let Some(plan_id) = dernier_plan else {
        return Ok(SuggestionEmplacementRepiquageResult {
            variete_id,
            plan_occupation_id: None,
            suggestions: Vec::new(),
            emplacement_recommande: None,
        });
    };

    let affs: Vec<(i64, i64, i64, String, String, Option<String>)> = conn
        .prepare(
            "SELECT id, plan_occupation_id, emplacement_id, date_debut, date_fin, justification
             FROM affectation_occupation
             WHERE plan_occupation_id = ?1 AND variete_id = ?2
             ORDER BY date_debut ASC, id ASC",
        )?
        .query_map(params![plan_id, variete_id], |r| {
            Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?, r.get(5)?))
        })?
        .collect::<Result<Vec<_>, _>>()?;

    if affs.is_empty() {
        return Ok(SuggestionEmplacementRepiquageResult {
            variete_id,
            plan_occupation_id: Some(plan_id),
            suggestions: Vec::new(),
            emplacement_recommande: None,
        });
    }

    let emp_ids: Vec<i64> = affs.iter().map(|a| a.2).collect::<HashSet<_>>().into_iter().collect();
    let emp_map = construire_emplacements_map(conn, Some(&emp_ids))?;

    let ph = vec!["?"; emp_ids.len()].join(",");
    let vals: Vec<rusqlite::types::Value> = emp_ids.iter().map(|&i| i.into()).collect();
    let mut p_cnt: HashMap<i64, i64> = HashMap::new();
    for r in conn
        .prepare(&format!("SELECT emplacement_id FROM plant WHERE emplacement_id IN ({ph}) AND etat != 'arraché'"))?
        .query_map(rusqlite::params_from_iter(vals.iter()), |r| r.get::<_, i64>(0))?
    {
        *p_cnt.entry(r?).or_insert(0) += 1;
    }
    let mut g_cnt: HashMap<i64, i64> = HashMap::new();
    for r in conn
        .prepare(&format!("SELECT emplacement_id FROM groupe_plants WHERE emplacement_id IN ({ph}) AND etat != 'arraché'"))?
        .query_map(rusqlite::params_from_iter(vals.iter()), |r| r.get::<_, i64>(0))?
    {
        *g_cnt.entry(r?).or_insert(0) += 1;
    }

    let mut suggestions = Vec::new();
    for (aff_id, pid, emp_id, dd, df, justif) in affs {
        let Some(emp) = emp_map.get(&emp_id) else { continue };
        if emp.emp_type == "alvéole" {
            continue;
        }
        let nb_p = *p_cnt.get(&emp_id).unwrap_or(&0);
        let nb_g = *g_cnt.get(&emp_id).unwrap_or(&0);
        let disponible = if emp.emp_type == "godet" {
            nb_p < CAPACITE_MAX_GODET
        } else {
            true
        };
        suggestions.push(SuggestionEmplacementRepiquageItem {
            affectation_id: aff_id,
            plan_occupation_id: pid,
            emplacement: emp.clone(),
            date_debut: dd,
            date_fin: df,
            justification: justif,
            disponible,
            nb_plants_actifs: nb_p,
            nb_groupes_actifs: nb_g,
        });
    }

    let mut rec = None;
    if let Some(dref) = date_reference {
        rec = suggestions
            .iter()
            .find(|s| s.disponible && s.date_debut.as_str() <= dref && dref <= s.date_fin.as_str())
            .cloned();
    }
    if rec.is_none() {
        rec = suggestions.iter().find(|s| s.disponible).cloned();
    }

    Ok(SuggestionEmplacementRepiquageResult {
        variete_id,
        plan_occupation_id: Some(plan_id),
        suggestions,
        emplacement_recommande: rec,
    })
}

// ============================================================================
// Services Plants & Groupes (F-PL-01 .. F-PL-09)
// ============================================================================

fn prochain_ordre_hist_plant(conn: &Connection, plant_id: i64) -> AppResult<i64> {
    let max_o: i64 = conn.query_row(
        "SELECT COALESCE(MAX(ordre), 0) FROM historique_etat_plant WHERE plant_id = ?1",
        params![plant_id],
        |r| r.get(0),
    )?;
    Ok(max_o + 1)
}

fn prochain_ordre_hist_groupe(conn: &Connection, groupe_id: i64) -> AppResult<i64> {
    let max_o: i64 = conn.query_row(
        "SELECT COALESCE(MAX(ordre), 0) FROM historique_etat_groupe WHERE groupe_id = ?1",
        params![groupe_id],
        |r| r.get(0),
    )?;
    Ok(max_o + 1)
}

fn decrementer_easyplug(conn: &Connection, quantite: i64) -> AppResult<Option<ConsommableSemisRecord>> {
    if quantite <= 0 {
        return Ok(None);
    }
    let existant = conn
        .query_row(
            "SELECT id, type, stock, seuil_alerte FROM consommable_semis WHERE type = 'easyplug'",
            [],
            |r| {
                Ok(ConsommableSemisRecord {
                    id: r.get(0)?,
                    type_conso: r.get(1)?,
                    stock: r.get(2)?,
                    seuil_alerte: r.get(3)?,
                })
            },
        )
        .optional()?;
    let Some(ex) = existant else { return Ok(None) };
    let new_stock = (ex.stock - quantite).max(0);
    let upd = conn.query_row(
        "UPDATE consommable_semis SET stock = ?1 WHERE id = ?2 RETURNING id, type, stock, seuil_alerte",
        params![new_stock, ex.id],
        |r| {
            Ok(ConsommableSemisRecord {
                id: r.get(0)?,
                type_conso: r.get(1)?,
                stock: r.get(2)?,
                seuil_alerte: r.get(3)?,
            })
        },
    )?;
    Ok(Some(upd))
}

fn type_operation_pour_transition(etat: &str) -> &'static str {
    match etat {
        "semé" => "semis",
        "germé" => "germination",
        "en production de graines" => "production de graines",
        "arraché" => "arrachage",
        _ => "note libre",
    }
}

fn calculer_date_cible_germination(
    date_semis: &str,
    duree_min: Option<i64>,
    duree_max: Option<i64>,
) -> Option<String> {
    let duree = duree_max.or(duree_min)?;
    if duree <= 0 {
        return None;
    }
    ajouter_jours_iso(date_semis, duree).ok()
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlacementOverrideInput {
    pub lieu: Option<String>,
    pub exposition: Option<String>,
    pub statut: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EnregistrerSemisPlateauInput {
    pub variete_id: i64,
    pub lot_graines_id: i64,
    pub alveole_ids: Vec<i64>,
    pub nombre_graines_par_plug: Option<i64>,
    pub date_semis: Option<String>,
    #[serde(default, deserialize_with = "crate::shared::double_option")]
    pub date_cible_germination: Option<Option<String>>,
    pub date_cible_recolte: Option<String>,
    pub placement_valide: Option<bool>,
    pub placement_override: Option<PlacementOverrideInput>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SemisPlateauResult {
    pub plants: Vec<PlantRecord>,
    pub placements: Vec<PlacementPlateauVue>,
    pub suggestions: HashMap<i64, SuggestionPlacementResult>,
    pub consommable_easyplug: Option<ConsommableSemisRecord>,
    pub journal_entry: JournalOperationRecord,
}

pub fn enregistrer_semis_plateau(
    conn: &Connection,
    input: EnregistrerSemisPlateauInput,
) -> AppResult<SemisPlateauResult> {
    if input.alveole_ids.is_empty() {
        return Err(AppError::validation("Au moins une alvéole doit être sélectionnée."));
    }
    let uniq: HashSet<i64> = input.alveole_ids.iter().copied().collect();
    if uniq.len() != input.alveole_ids.len() {
        return Err(AppError::validation("La liste des alvéoles contient des doublons."));
    }
    let nb_graines = input.nombre_graines_par_plug.unwrap_or(1);
    if nb_graines < 1 {
        return Err(AppError::validation("nombreGrainesParPlug doit être >= 1."));
    }
    let date_semis = match input.date_semis {
        Some(d) => {
            validate_iso_date(&d)?;
            d
        }
        None => today_iso(),
    };
    if let Some(Some(ref d)) = input.date_cible_germination {
        validate_iso_date(d)?;
    }
    if let Some(ref d) = input.date_cible_recolte {
        validate_iso_date(d)?;
    }
    if let Some(ref ov) = input.placement_override {
        if let Some(ref l) = ov.lieu {
            validate_enum(l, LIEUX, "Lieu")?;
        }
        if let Some(ref e) = ov.exposition {
            validate_enum(e, EXPOSITIONS, "Exposition")?;
        }
        if let Some(ref s) = ov.statut {
            validate_enum(s, STATUTS_PLACEMENT, "Statut")?;
        }
    }

    with_savepoint(conn, "sp_semis_plateau", |tx| {
        let (var_id, var_nom, d_min, d_max): (i64, String, Option<i64>, Option<i64>) = tx
            .query_row(
                "SELECT id, nom, duree_germination_min, duree_germination_max FROM variete WHERE id = ?1",
                params![input.variete_id],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
            )
            .optional()?
            .ok_or_else(|| AppError::not_found(format!("Variété introuvable (id={}).", input.variete_id)))?;

        let (lot_id, lot_var_id): (i64, i64) = tx
            .query_row(
                "SELECT id, variete_id FROM lot_graines WHERE id = ?1",
                params![input.lot_graines_id],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .optional()?
            .ok_or_else(|| AppError::not_found(format!("Lot de graines introuvable (id={}).", input.lot_graines_id)))?;

        if lot_var_id != var_id {
            return Err(AppError::validation(format!(
                "Le lot de graines #{lot_id} ne correspond pas à la variété « {var_nom} »."
            )));
        }

        let mut plateau_ids = HashSet::new();
        for &alv_id in &input.alveole_ids {
            let check = verifier_capacite_emplacement(tx, alv_id, 1, true)?;
            if check.emplacement.emp_type != "alvéole" {
                return Err(AppError::validation(format!(
                    "L'emplacement #{alv_id} n'est pas une alvéole de plateau (type : {}).",
                    check.emplacement.emp_type
                )));
            }
            let pid = check.emplacement.plateau_id.ok_or_else(|| {
                AppError::validation(format!("L'alvéole #{alv_id} n'est rattachée à aucun plateau de semis."))
            })?;
            plateau_ids.insert(pid);
        }

        let date_cible_germ = match input.date_cible_germination {
            Some(opt) => opt,
            None => calculer_date_cible_germination(&date_semis, d_min, d_max),
        };

        let mut created_plants = Vec::new();
        for &alv_id in &input.alveole_ids {
            let created = tx.query_row(
                "INSERT INTO plant
                 (variete_id, origine, lot_graines_id, date_semis, nombre_graines, emplacement_id,
                  etat, production_graines, date_cible_germination, date_cible_recolte)
                 VALUES (?1, 'semis', ?2, ?3, ?4, ?5, 'semé', 0, ?6, ?7)
                 RETURNING id, variete_id, origine, lot_graines_id, date_semis, nombre_graines,
                           fournisseur_id, reference_fournisseur, date_achat, emplacement_id,
                           etat, production_graines, date_cible_germination, date_cible_recolte, date_arrachage",
                params![var_id, lot_id, &date_semis, nb_graines, alv_id, &date_cible_germ, &input.date_cible_recolte],
                map_plant,
            )?;
            tx.execute(
                "INSERT INTO historique_etat_plant (plant_id, etat, date, ordre) VALUES (?1, 'semé', ?2, 1)",
                params![created.id, &date_semis],
            )?;
            created_plants.push(created);
        }

        let conso = decrementer_easyplug(tx, input.alveole_ids.len() as i64)?;
        let mut placements = Vec::new();
        let mut suggestions = HashMap::new();

        for pid in plateau_ids {
            let sug = suggerer_placement_plateau(tx, pid, Some(&date_semis))?;
            let statut = input
                .placement_override
                .as_ref()
                .and_then(|o| o.statut.as_deref())
                .unwrap_or(if input.placement_valide == Some(true) { "validé" } else { "suggéré" });
            let lieu = input
                .placement_override
                .as_ref()
                .and_then(|o| o.lieu.as_deref())
                .unwrap_or(&sug.lieu);
            let exp = input
                .placement_override
                .as_ref()
                .and_then(|o| o.exposition.as_deref())
                .unwrap_or(&sug.exposition);
            let pl = enregistrer_placement_plateau(tx, pid, Some(&date_semis), lieu, exp, statut)?;
            suggestions.insert(pid, sug);
            placements.push(pl);
        }

        let total_graines = input.alveole_ids.len() as i64 * nb_graines;
        let journal_entry = enregistrer_operation(
            tx,
            &date_semis,
            "semis",
            Some(&format!(
                "Semis en plateau de {var_nom} ({} plug(s), lot #{lot_id})",
                input.alveole_ids.len()
            )),
            Some(&format!(
                "{} plant(s) créés, {total_graines} graine(s) semée(s)",
                created_plants.len()
            )),
            Some(&format!("lot_graines:{lot_id}")),
        )?;

        Ok(SemisPlateauResult {
            plants: created_plants,
            placements,
            suggestions,
            consommable_easyplug: conso,
            journal_entry,
        })
    })
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EnregistrerSemisDirectInput {
    pub variete_id: i64,
    pub lot_graines_id: i64,
    pub emplacement_id: i64,
    pub nombre_graines: i64,
    pub date_semis: Option<String>,
    #[serde(default, deserialize_with = "crate::shared::double_option")]
    pub date_cible_germination: Option<Option<String>>,
    pub date_cible_recolte: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SemisDirectResult {
    pub groupe: GroupePlantsRecord,
    pub journal_entry: JournalOperationRecord,
}

pub fn enregistrer_semis_direct(
    conn: &Connection,
    input: EnregistrerSemisDirectInput,
) -> AppResult<SemisDirectResult> {
    if input.nombre_graines < 1 {
        return Err(AppError::validation("nombreGraines doit être >= 1."));
    }
    let date_semis = match input.date_semis {
        Some(d) => {
            validate_iso_date(&d)?;
            d
        }
        None => today_iso(),
    };
    if let Some(Some(ref d)) = input.date_cible_germination {
        validate_iso_date(d)?;
    }
    if let Some(ref d) = input.date_cible_recolte {
        validate_iso_date(d)?;
    }

    with_savepoint(conn, "sp_semis_direct", |tx| {
        let (var_id, var_nom, d_min, d_max): (i64, String, Option<i64>, Option<i64>) = tx
            .query_row(
                "SELECT id, nom, duree_germination_min, duree_germination_max FROM variete WHERE id = ?1",
                params![input.variete_id],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
            )
            .optional()?
            .ok_or_else(|| AppError::not_found(format!("Variété introuvable (id={}).", input.variete_id)))?;

        let (lot_id, lot_var_id): (i64, i64) = tx
            .query_row("SELECT id, variete_id FROM lot_graines WHERE id = ?1", params![input.lot_graines_id], |r| Ok((r.get(0)?, r.get(1)?)))
            .optional()?
            .ok_or_else(|| AppError::not_found(format!("Lot de graines introuvable (id={}).", input.lot_graines_id)))?;
        if lot_var_id != var_id {
            return Err(AppError::validation(format!(
                "Le lot de graines #{lot_id} ne correspond pas à la variété « {var_nom} »."
            )));
        }

        let emp_type: String = tx
            .query_row("SELECT type FROM emplacement WHERE id = ?1", params![input.emplacement_id], |r| r.get(0))
            .optional()?
            .ok_or_else(|| AppError::not_found(format!("Emplacement introuvable (id={}).", input.emplacement_id)))?;
        if emp_type != "zone de bac" && emp_type != "seau" {
            return Err(AppError::validation(format!(
                "Un semis direct ne peut être réalisé que dans une zone de bac ou un seau (type reçu : {emp_type})."
            )));
        }

        let date_cible_germ = match input.date_cible_germination {
            Some(opt) => opt,
            None => calculer_date_cible_germination(&date_semis, d_min, d_max),
        };

        let groupe = tx.query_row(
            "INSERT INTO groupe_plants
             (variete_id, emplacement_id, lot_graines_id, nombre_graines, date_semis, etat,
              date_cible_germination, date_cible_recolte)
             VALUES (?1, ?2, ?3, ?4, ?5, 'semé', ?6, ?7)
             RETURNING id, variete_id, emplacement_id, lot_graines_id, nombre_graines,
                       date_semis, etat, date_cible_germination, date_cible_recolte, date_arrachage",
            params![var_id, input.emplacement_id, lot_id, input.nombre_graines, &date_semis, &date_cible_germ, &input.date_cible_recolte],
            map_groupe,
        )?;
        tx.execute(
            "INSERT INTO historique_etat_groupe (groupe_id, etat, date, ordre) VALUES (?1, 'semé', ?2, 1)",
            params![groupe.id, &date_semis],
        )?;

        let journal_entry = enregistrer_operation(
            tx,
            &date_semis,
            "semis",
            Some(&format!("Semis direct de {var_nom} dans {emp_type} #{} (lot #{lot_id})", input.emplacement_id)),
            Some(&format!("Groupe #{} créé (~{} graines)", groupe.id, input.nombre_graines)),
            Some(&format!("groupe_plants:{}", groupe.id)),
        )?;

        Ok(SemisDirectResult { groupe, journal_entry })
    })
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EnregistrerGerminationInput {
    pub date: Option<String>,
    pub creer_suggestion_placement: Option<bool>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GerminationPlantResult {
    pub plant: PlantRecord,
    pub historique_entry: HistoriqueEtatPlantRecord,
    pub suggestion_placement: Option<SuggestionPlacementResult>,
    pub placement_cree: Option<PlacementPlateauVue>,
    pub journal_entry: JournalOperationRecord,
}

pub fn enregistrer_germination_plant(
    conn: &Connection,
    plant_id: i64,
    input: EnregistrerGerminationInput,
) -> AppResult<GerminationPlantResult> {
    let date = match input.date {
        Some(d) => {
            validate_iso_date(&d)?;
            d
        }
        None => today_iso(),
    };

    with_savepoint(conn, "sp_germ_plant", |tx| {
        let existing = tx
            .query_row(
                "SELECT id, variete_id, origine, lot_graines_id, date_semis, nombre_graines,
                        fournisseur_id, reference_fournisseur, date_achat, emplacement_id,
                        etat, production_graines, date_cible_germination, date_cible_recolte, date_arrachage
                 FROM plant WHERE id = ?1",
                params![plant_id],
                map_plant,
            )
            .optional()?
            .ok_or_else(|| AppError::not_found(format!("Plant introuvable (id={plant_id}).")))?;

        verifier_transition_plant(&existing.etat, "germé")?;

        let var_nom: String = tx
            .query_row("SELECT nom FROM variete WHERE id = ?1", params![existing.variete_id], |r| r.get(0))
            .optional()?
            .unwrap_or_else(|| format!("variété #{}", existing.variete_id));

        let emp_info: Option<(String, Option<i64>)> = tx
            .query_row(
                "SELECT type, plateau_id FROM emplacement WHERE id = ?1",
                params![existing.emplacement_id],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .optional()?;

        let updated = tx.query_row(
            "UPDATE plant SET etat = 'germé' WHERE id = ?1
             RETURNING id, variete_id, origine, lot_graines_id, date_semis, nombre_graines,
                       fournisseur_id, reference_fournisseur, date_achat, emplacement_id,
                       etat, production_graines, date_cible_germination, date_cible_recolte, date_arrachage",
            params![plant_id],
            map_plant,
        )?;

        let ordre = prochain_ordre_hist_plant(tx, plant_id)?;
        let hist = tx.query_row(
            "INSERT INTO historique_etat_plant (plant_id, etat, date, ordre) VALUES (?1, 'germé', ?2, ?3)
             RETURNING id, plant_id, etat, date, ordre",
            params![plant_id, &date, ordre],
            map_hist_plant,
        )?;

        let mut suggestion_placement = None;
        let mut placement_cree = None;
        if let Some((etype, Some(pid))) = emp_info {
            if etype == "alvéole" {
                let sug = suggerer_placement_plateau(tx, pid, Some(&date))?;
                let dernier: Option<(String, String)> = tx
                    .query_row(
                        "SELECT lieu, exposition FROM placement_plateau WHERE plateau_id = ?1 ORDER BY date DESC, id DESC LIMIT 1",
                        params![pid],
                        |r| Ok((r.get(0)?, r.get(1)?)),
                    )
                    .optional()?;
                let exp_changee = match &dernier {
                    Some((_, exp)) => exp != &sug.exposition,
                    None => true,
                };
                if exp_changee && input.creer_suggestion_placement != Some(false) {
                    let lieu = dernier.as_ref().map(|(l, _)| l.as_str()).unwrap_or(&sug.lieu);
                    placement_cree = Some(enregistrer_placement_plateau(
                        tx,
                        pid,
                        Some(&date),
                        lieu,
                        &sug.exposition,
                        "suggéré",
                    )?);
                }
                suggestion_placement = Some(sug);
            }
        }

        let res_txt = match &placement_cree {
            Some(pl) => format!("semé → germé (suggestion plateau : {})", pl.exposition),
            None => "semé → germé".to_string(),
        };
        let journal_entry = enregistrer_operation(
            tx,
            &date,
            "germination",
            Some(&format!("Germination du plant #{plant_id} ({var_nom})")),
            Some(&res_txt),
            Some(&format!("plant:{plant_id}")),
        )?;

        Ok(GerminationPlantResult {
            plant: updated,
            historique_entry: hist,
            suggestion_placement,
            placement_cree,
            journal_entry,
        })
    })
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GerminationGroupeResult {
    pub groupe: GroupePlantsRecord,
    pub historique_entries: Vec<HistoriqueEtatGroupeRecord>,
    pub journal_entry: JournalOperationRecord,
}

pub fn enregistrer_germination_groupe(
    conn: &Connection,
    groupe_id: i64,
    input: EnregistrerGerminationInput,
) -> AppResult<GerminationGroupeResult> {
    let date = match input.date {
        Some(d) => {
            validate_iso_date(&d)?;
            d
        }
        None => today_iso(),
    };
    with_savepoint(conn, "sp_germ_groupe", |tx| {
        let existing = tx
            .query_row(
                "SELECT id, variete_id, emplacement_id, lot_graines_id, nombre_graines,
                        date_semis, etat, date_cible_germination, date_cible_recolte, date_arrachage
                 FROM groupe_plants WHERE id = ?1",
                params![groupe_id],
                map_groupe,
            )
            .optional()?
            .ok_or_else(|| AppError::not_found(format!("Groupe de plants introuvable (id={groupe_id}).")))?;

        verifier_transition_groupe(&existing.etat, "germé")?;
        verifier_transition_groupe("germé", "en croissance")?;

        let var_nom: String = tx
            .query_row("SELECT nom FROM variete WHERE id = ?1", params![existing.variete_id], |r| r.get(0))
            .optional()?
            .unwrap_or_else(|| format!("variété #{}", existing.variete_id));

        let updated = tx.query_row(
            "UPDATE groupe_plants SET etat = 'en croissance' WHERE id = ?1
             RETURNING id, variete_id, emplacement_id, lot_graines_id, nombre_graines,
                       date_semis, etat, date_cible_germination, date_cible_recolte, date_arrachage",
            params![groupe_id],
            map_groupe,
        )?;

        let ob = prochain_ordre_hist_groupe(tx, groupe_id)?;
        let h1 = tx.query_row(
            "INSERT INTO historique_etat_groupe (groupe_id, etat, date, ordre) VALUES (?1, 'germé', ?2, ?3)
             RETURNING id, groupe_id, etat, date, ordre",
            params![groupe_id, &date, ob],
            map_hist_groupe,
        )?;
        let h2 = tx.query_row(
            "INSERT INTO historique_etat_groupe (groupe_id, etat, date, ordre) VALUES (?1, 'en croissance', ?2, ?3)
             RETURNING id, groupe_id, etat, date, ordre",
            params![groupe_id, &date, ob + 1],
            map_hist_groupe,
        )?;

        let journal_entry = enregistrer_operation(
            tx,
            &date,
            "germination",
            Some(&format!("Germination du groupe de plants #{groupe_id} ({var_nom})")),
            Some("semé → germé → en croissance"),
            Some(&format!("groupe_plants:{groupe_id}")),
        )?;

        Ok(GerminationGroupeResult {
            groupe: updated,
            historique_entries: vec![h1, h2],
            journal_entry,
        })
    })
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScinderPlantInput {
    pub alveole_destination_ids: Vec<i64>,
    pub date: Option<String>,
    pub consommer_easyplug: Option<bool>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScissionPlantResult {
    pub plant_origine: PlantRecord,
    pub plants_crees: Vec<PlantRecord>,
    pub consommable_easyplug: Option<ConsommableSemisRecord>,
    pub journal_entry: JournalOperationRecord,
}

pub fn scinder_plant(
    conn: &Connection,
    plant_id: i64,
    input: ScinderPlantInput,
) -> AppResult<ScissionPlantResult> {
    if input.alveole_destination_ids.is_empty() {
        return Err(AppError::validation("Au moins une alvéole de destination doit être fournie."));
    }
    let uniq: HashSet<i64> = input.alveole_destination_ids.iter().copied().collect();
    if uniq.len() != input.alveole_destination_ids.len() {
        return Err(AppError::validation("La liste des alvéoles de destination contient des doublons."));
    }
    let date = match input.date {
        Some(d) => {
            validate_iso_date(&d)?;
            d
        }
        None => today_iso(),
    };
    let consommer = input.consommer_easyplug.unwrap_or(true);

    with_savepoint(conn, "sp_scinder", |tx| {
        let source = tx
            .query_row(
                "SELECT id, variete_id, origine, lot_graines_id, date_semis, nombre_graines,
                        fournisseur_id, reference_fournisseur, date_achat, emplacement_id,
                        etat, production_graines, date_cible_germination, date_cible_recolte, date_arrachage
                 FROM plant WHERE id = ?1",
                params![plant_id],
                map_plant,
            )
            .optional()?
            .ok_or_else(|| AppError::not_found(format!("Plant introuvable (id={plant_id}).")))?;

        if source.etat != "semé" && source.etat != "germé" {
            return Err(AppError::invalid_transition(
                format!("Impossible de scinder le plant #{plant_id} : l'état doit être « semé » ou « germé » (état courant : « {} »).", source.etat),
                Some(json!({ "plantId": plant_id, "etatCourant": source.etat })),
            ));
        }

        let emp_src_type: Option<String> = tx
            .query_row("SELECT type FROM emplacement WHERE id = ?1", params![source.emplacement_id], |r| r.get(0))
            .optional()?;
        if emp_src_type.as_deref() != Some("alvéole") {
            return Err(AppError::validation(
                "La scission ne s'applique qu'à un plant issu d'un semis en plateau (alvéole).",
            ));
        }

        for &dest_id in &input.alveole_destination_ids {
            let check = verifier_capacite_emplacement(tx, dest_id, 1, true)?;
            if check.emplacement.emp_type != "alvéole" {
                return Err(AppError::validation(format!(
                    "L'emplacement de destination #{dest_id} n'est pas une alvéole (type : {}).",
                    check.emplacement.emp_type
                )));
            }
            if check.emplacement.plateau_id.is_none() {
                return Err(AppError::validation(format!(
                    "L'alvéole de destination #{dest_id} n'est rattachée à aucun plateau."
                )));
            }
        }

        let hist_src = tx
            .prepare("SELECT id, plant_id, etat, date, ordre FROM historique_etat_plant WHERE plant_id = ?1 ORDER BY ordre ASC, id ASC")?
            .query_map(params![source.id], map_hist_plant)?
            .collect::<Result<Vec<_>, _>>()?;

        let var_nom: String = tx
            .query_row("SELECT nom FROM variete WHERE id = ?1", params![source.variete_id], |r| r.get(0))
            .optional()?
            .unwrap_or_else(|| format!("variété #{}", source.variete_id));

        let mut plants_crees = Vec::new();
        for &dest_id in &input.alveole_destination_ids {
            let np = tx.query_row(
                "INSERT INTO plant
                 (variete_id, origine, lot_graines_id, date_semis, nombre_graines,
                  fournisseur_id, reference_fournisseur, date_achat, emplacement_id,
                  etat, production_graines, date_cible_germination, date_cible_recolte)
                 VALUES (?1, ?2, ?3, ?4, 0, ?5, ?6, ?7, ?8, ?9, 0, ?10, ?11)
                 RETURNING id, variete_id, origine, lot_graines_id, date_semis, nombre_graines,
                           fournisseur_id, reference_fournisseur, date_achat, emplacement_id,
                           etat, production_graines, date_cible_germination, date_cible_recolte, date_arrachage",
                params![
                    source.variete_id,
                    &source.origine,
                    source.lot_graines_id,
                    &source.date_semis,
                    source.fournisseur_id,
                    &source.reference_fournisseur,
                    &source.date_achat,
                    dest_id,
                    &source.etat,
                    &source.date_cible_germination,
                    &source.date_cible_recolte,
                ],
                map_plant,
            )?;

            if !hist_src.is_empty() {
                for h in &hist_src {
                    tx.execute(
                        "INSERT INTO historique_etat_plant (plant_id, etat, date, ordre) VALUES (?1, ?2, ?3, ?4)",
                        params![np.id, &h.etat, &h.date, h.ordre],
                    )?;
                }
            } else {
                tx.execute(
                    "INSERT INTO historique_etat_plant (plant_id, etat, date, ordre) VALUES (?1, ?2, ?3, 1)",
                    params![np.id, &source.etat, &date],
                )?;
            }
            plants_crees.push(np);
        }

        let conso = if consommer {
            decrementer_easyplug(tx, input.alveole_destination_ids.len() as i64)?
        } else {
            None
        };

        let ids_str = plants_crees.iter().map(|p| format!("#{}", p.id)).collect::<Vec<_>>().join(", ");
        let journal_entry = enregistrer_operation(
            tx,
            &date,
            "germination",
            Some(&format!("Scission du plant #{} ({var_nom}) — germination multiple", source.id)),
            Some(&format!("{} nouveau(x) plant(s) créé(s) ({ids_str})", plants_crees.len())),
            Some(&format!("plant:{}", source.id)),
        )?;

        Ok(ScissionPlantResult {
            plant_origine: source,
            plants_crees,
            consommable_easyplug: conso,
            journal_entry,
        })
    })
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EnregistrerRepiquageInput {
    pub emplacement_destination_id: i64,
    pub date: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RepiquageResult {
    pub plant: PlantRecord,
    pub mouvement: MouvementRecord,
    pub historique_entry: Option<HistoriqueEtatPlantRecord>,
    pub plateau_origine_id: Option<i64>,
    pub statut_plateau_origine: Option<String>,
    pub plateau_libere: bool,
    pub journal_entry: JournalOperationRecord,
}

pub fn enregistrer_repiquage(
    conn: &Connection,
    plant_id: i64,
    input: EnregistrerRepiquageInput,
) -> AppResult<RepiquageResult> {
    let date = match input.date {
        Some(d) => {
            validate_iso_date(&d)?;
            d
        }
        None => today_iso(),
    };

    with_savepoint(conn, "sp_repiquage", |tx| {
        let existing = tx
            .query_row(
                "SELECT id, variete_id, origine, lot_graines_id, date_semis, nombre_graines,
                        fournisseur_id, reference_fournisseur, date_achat, emplacement_id,
                        etat, production_graines, date_cible_germination, date_cible_recolte, date_arrachage
                 FROM plant WHERE id = ?1",
                params![plant_id],
                map_plant,
            )
            .optional()?
            .ok_or_else(|| AppError::not_found(format!("Plant introuvable (id={plant_id}).")))?;

        if existing.etat == "arraché" || existing.etat == "semé" {
            return Err(AppError::invalid_transition(
                format!("Impossible de repiquer le plant #{plant_id} à l'état « {} ». Le plant doit au moins être germé.", existing.etat),
                Some(json!({ "plantId": plant_id, "etatCourant": existing.etat })),
            ));
        }

        if existing.emplacement_id == input.emplacement_destination_id {
            return Err(AppError::validation(format!(
                "L'emplacement de destination (#{}) est identique à l'emplacement actuel du plant.",
                input.emplacement_destination_id
            )));
        }

        let emp_orig: (String, Option<i64>) = tx
            .query_row(
                "SELECT type, plateau_id FROM emplacement WHERE id = ?1",
                params![existing.emplacement_id],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .optional()?
            .ok_or_else(|| AppError::not_found(format!("Emplacement d'origine introuvable (id={}).", existing.emplacement_id)))?;

        let check_dest = verifier_capacite_emplacement(tx, input.emplacement_destination_id, 1, false)?;
        if check_dest.emplacement.emp_type == "alvéole" {
            return Err(AppError::validation(
                "Un repiquage ne peut cibler qu'un godet, un seau ou une zone de bac (type reçu : alvéole).",
            ));
        }

        let var_nom: String = tx
            .query_row("SELECT nom FROM variete WHERE id = ?1", params![existing.variete_id], |r| r.get(0))
            .optional()?
            .unwrap_or_else(|| format!("variété #{}", existing.variete_id));

        let next_etat = if existing.etat == "germé" {
            verifier_transition_plant(&existing.etat, "en croissance")?;
            "en croissance".to_string()
        } else {
            existing.etat.clone()
        };

        let mouv = tx.query_row(
            "INSERT INTO mouvement (plant_id, date, emplacement_origine_id, emplacement_destination_id)
             VALUES (?1, ?2, ?3, ?4)
             RETURNING id, plant_id, date, emplacement_origine_id, emplacement_destination_id",
            params![existing.id, &date, existing.emplacement_id, input.emplacement_destination_id],
            map_mouvement,
        )?;

        let updated = tx.query_row(
            "UPDATE plant SET emplacement_id = ?1, etat = ?2 WHERE id = ?3
             RETURNING id, variete_id, origine, lot_graines_id, date_semis, nombre_graines,
                       fournisseur_id, reference_fournisseur, date_achat, emplacement_id,
                       etat, production_graines, date_cible_germination, date_cible_recolte, date_arrachage",
            params![input.emplacement_destination_id, &next_etat, existing.id],
            map_plant,
        )?;

        let hist = if next_etat != existing.etat {
            let ordre = prochain_ordre_hist_plant(tx, existing.id)?;
            Some(tx.query_row(
                "INSERT INTO historique_etat_plant (plant_id, etat, date, ordre) VALUES (?1, ?2, ?3, ?4)
                 RETURNING id, plant_id, etat, date, ordre",
                params![existing.id, &next_etat, &date, ordre],
                map_hist_plant,
            )?)
        } else {
            None
        };

        let mut plateau_origine_id = None;
        let mut statut_plateau_origine = None;
        let mut plateau_libere = false;
        if emp_orig.0 == "alvéole" {
            if let Some(pid) = emp_orig.1 {
                plateau_origine_id = Some(pid);
                let st = calculer_statut_plateau(tx, pid)?;
                plateau_libere = st == "disponible";
                statut_plateau_origine = Some(st);
            }
        }

        let res_txt = if plateau_libere {
            format!("État : {next_etat} ; plateau #{} libéré (disponible)", plateau_origine_id.unwrap())
        } else {
            format!("État : {next_etat}")
        };
        let journal_entry = enregistrer_operation(
            tx,
            &date,
            "repiquage",
            Some(&format!(
                "Repiquage du plant #{} ({var_nom}) : emplacement #{} → #{}",
                existing.id, existing.emplacement_id, input.emplacement_destination_id
            )),
            Some(&res_txt),
            Some(&format!("plant:{}", existing.id)),
        )?;

        Ok(RepiquageResult {
            plant: updated,
            mouvement: mouv,
            historique_entry: hist,
            plateau_origine_id,
            statut_plateau_origine,
            plateau_libere,
            journal_entry,
        })
    })
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DeplacerPlantPlateauInput {
    pub alveole_destination_id: i64,
    pub date: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DeplacementPlateauResult {
    pub plant: PlantRecord,
    pub mouvement: MouvementRecord,
    pub plateau_origine_id: i64,
    pub plateau_destination_id: i64,
    pub statut_plateau_origine: String,
    pub statut_plateau_destination: String,
    pub plateau_origine_libere: bool,
    pub journal_entry: JournalOperationRecord,
}

/// F-PL-11 — Déplacer un plant (avec son Easyplug) d'une alvéole d'un plateau de semis
/// vers une alvéole disponible d'un autre plateau, sans modifier son état ni consommer d'Easyplug.
pub fn deplacer_plant_plateau(
    conn: &Connection,
    plant_id: i64,
    input: DeplacerPlantPlateauInput,
) -> AppResult<DeplacementPlateauResult> {
    let date = match input.date {
        Some(d) => {
            validate_iso_date(&d)?;
            d
        }
        None => today_iso(),
    };

    with_savepoint(conn, "sp_deplacer_plateau", |tx| {
        let existing = tx
            .query_row(
                "SELECT id, variete_id, origine, lot_graines_id, date_semis, nombre_graines,
                        fournisseur_id, reference_fournisseur, date_achat, emplacement_id,
                        etat, production_graines, date_cible_germination, date_cible_recolte, date_arrachage
                 FROM plant WHERE id = ?1",
                params![plant_id],
                map_plant,
            )
            .optional()?
            .ok_or_else(|| AppError::not_found(format!("Plant introuvable (id={plant_id}).")))?;

        if existing.etat != "semé" && existing.etat != "germé" {
            return Err(AppError::invalid_transition(
                format!(
                    "Impossible de déplacer le plant #{plant_id} d'un plateau à un autre : l'état doit être « semé » ou « germé » (état courant : « {} »).",
                    existing.etat
                ),
                Some(json!({ "plantId": plant_id, "etatCourant": existing.etat })),
            ));
        }

        if existing.emplacement_id == input.alveole_destination_id {
            return Err(AppError::validation(format!(
                "L'alvéole de destination (#{}) est identique à l'emplacement actuel du plant.",
                input.alveole_destination_id
            )));
        }

        let emp_orig: (String, Option<i64>) = tx
            .query_row(
                "SELECT type, plateau_id FROM emplacement WHERE id = ?1",
                params![existing.emplacement_id],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .optional()?
            .ok_or_else(|| {
                AppError::not_found(format!(
                    "Emplacement d'origine introuvable (id={}).",
                    existing.emplacement_id
                ))
            })?;

        if emp_orig.0 != "alvéole" {
            return Err(AppError::validation(
                "Le déplacement entre plateaux ne s'applique qu'à un plant actuellement situé dans une alvéole de plateau de semis.",
            ));
        }
        let plateau_origine_id = emp_orig.1.ok_or_else(|| {
            AppError::validation("L'alvéole d'origine n'est rattachée à aucun plateau de semis.")
        })?;

        let check_dest =
            verifier_capacite_emplacement(tx, input.alveole_destination_id, 1, true)?;
        if check_dest.emplacement.emp_type != "alvéole" {
            return Err(AppError::validation(format!(
                "L'emplacement de destination #{} n'est pas une alvéole de plateau (type reçu : {}).",
                input.alveole_destination_id, check_dest.emplacement.emp_type
            )));
        }
        let plateau_destination_id = check_dest.emplacement.plateau_id.ok_or_else(|| {
            AppError::validation(format!(
                "L'alvéole de destination #{} n'est rattachée à aucun plateau de semis.",
                input.alveole_destination_id
            ))
        })?;

        let var_nom: String = tx
            .query_row(
                "SELECT nom FROM variete WHERE id = ?1",
                params![existing.variete_id],
                |r| r.get(0),
            )
            .optional()?
            .unwrap_or_else(|| format!("variété #{}", existing.variete_id));

        let emp_map = construire_emplacements_map(
            tx,
            Some(&[existing.emplacement_id, input.alveole_destination_id]),
        )?;
        let orig_libelle = emp_map
            .get(&existing.emplacement_id)
            .map(|e| e.libelle.clone())
            .unwrap_or_else(|| format!("#{}", existing.emplacement_id));
        let dest_libelle = emp_map
            .get(&input.alveole_destination_id)
            .map(|e| e.libelle.clone())
            .unwrap_or_else(|| format!("#{}", input.alveole_destination_id));

        let mouv = tx.query_row(
            "INSERT INTO mouvement (plant_id, date, emplacement_origine_id, emplacement_destination_id)
             VALUES (?1, ?2, ?3, ?4)
             RETURNING id, plant_id, date, emplacement_origine_id, emplacement_destination_id",
            params![
                existing.id,
                &date,
                existing.emplacement_id,
                input.alveole_destination_id
            ],
            map_mouvement,
        )?;

        let updated = tx.query_row(
            "UPDATE plant SET emplacement_id = ?1 WHERE id = ?2
             RETURNING id, variete_id, origine, lot_graines_id, date_semis, nombre_graines,
                       fournisseur_id, reference_fournisseur, date_achat, emplacement_id,
                       etat, production_graines, date_cible_germination, date_cible_recolte, date_arrachage",
            params![input.alveole_destination_id, existing.id],
            map_plant,
        )?;

        let statut_plateau_origine = calculer_statut_plateau(tx, plateau_origine_id)?;
        let statut_plateau_destination = calculer_statut_plateau(tx, plateau_destination_id)?;
        let plateau_origine_libere = statut_plateau_origine == "disponible";

        let res_txt = if plateau_origine_libere {
            format!(
                "État inchangé : {} ; plateau #{} libéré (disponible)",
                updated.etat, plateau_origine_id
            )
        } else {
            format!("État inchangé : {}", updated.etat)
        };

        let journal_entry = enregistrer_operation(
            tx,
            &date,
            "déplacement",
            Some(&format!(
                "Déplacement du plant #{} ({var_nom}) : {orig_libelle} → {dest_libelle}",
                existing.id
            )),
            Some(&res_txt),
            Some(&format!("plant:{}", existing.id)),
        )?;

        Ok(DeplacementPlateauResult {
            plant: updated,
            mouvement: mouv,
            plateau_origine_id,
            plateau_destination_id,
            statut_plateau_origine,
            statut_plateau_destination,
            plateau_origine_libere,
            journal_entry,
        })
    })
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChangerEtatInput {
    pub nouvel_etat: String,
    pub date: Option<String>,
    pub details: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChangerEtatPlantResult {
    pub plant: PlantRecord,
    pub historique_entry: HistoriqueEtatPlantRecord,
    pub journal_entry: JournalOperationRecord,
}

pub fn changer_etat_plant(
    conn: &Connection,
    plant_id: i64,
    input: ChangerEtatInput,
) -> AppResult<ChangerEtatPlantResult> {
    validate_enum(&input.nouvel_etat, ETATS_PLANT, "Nouvel état")?;
    let date = match input.date {
        Some(d) => {
            validate_iso_date(&d)?;
            d
        }
        None => today_iso(),
    };

    with_savepoint(conn, "sp_etat_plant", |tx| {
        let existing = tx
            .query_row(
                "SELECT id, variete_id, origine, lot_graines_id, date_semis, nombre_graines,
                        fournisseur_id, reference_fournisseur, date_achat, emplacement_id,
                        etat, production_graines, date_cible_germination, date_cible_recolte, date_arrachage
                 FROM plant WHERE id = ?1",
                params![plant_id],
                map_plant,
            )
            .optional()?
            .ok_or_else(|| AppError::not_found(format!("Plant introuvable (id={plant_id}).")))?;

        verifier_transition_plant(&existing.etat, &input.nouvel_etat)?;

        let var_nom: String = tx
            .query_row("SELECT nom FROM variete WHERE id = ?1", params![existing.variete_id], |r| r.get(0))
            .optional()?
            .unwrap_or_else(|| format!("variété #{}", existing.variete_id));

        let next_date_arr = if input.nouvel_etat == "arraché" {
            Some(date.clone())
        } else {
            existing.date_arrachage
        };
        let next_prod = existing.production_graines || input.nouvel_etat == "en production de graines";

        let updated = tx.query_row(
            "UPDATE plant SET etat = ?1, date_arrachage = ?2, production_graines = ?3 WHERE id = ?4
             RETURNING id, variete_id, origine, lot_graines_id, date_semis, nombre_graines,
                       fournisseur_id, reference_fournisseur, date_achat, emplacement_id,
                       etat, production_graines, date_cible_germination, date_cible_recolte, date_arrachage",
            params![&input.nouvel_etat, next_date_arr, next_prod, plant_id],
            map_plant,
        )?;

        let ordre = prochain_ordre_hist_plant(tx, plant_id)?;
        let hist = tx.query_row(
            "INSERT INTO historique_etat_plant (plant_id, etat, date, ordre) VALUES (?1, ?2, ?3, ?4)
             RETURNING id, plant_id, etat, date, ordre",
            params![plant_id, &input.nouvel_etat, &date, ordre],
            map_hist_plant,
        )?;

        let details = input
            .details
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(String::from)
            .unwrap_or_else(|| format!("Changement d'état du plant #{plant_id} ({var_nom})"));

        let journal_entry = enregistrer_operation(
            tx,
            &date,
            type_operation_pour_transition(&input.nouvel_etat),
            Some(&details),
            Some(&format!("{} → {}", existing.etat, input.nouvel_etat)),
            Some(&format!("plant:{plant_id}")),
        )?;

        Ok(ChangerEtatPlantResult {
            plant: updated,
            historique_entry: hist,
            journal_entry,
        })
    })
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChangerEtatGroupeResult {
    pub groupe: GroupePlantsRecord,
    pub historique_entry: HistoriqueEtatGroupeRecord,
    pub journal_entry: JournalOperationRecord,
}

pub fn changer_etat_groupe(
    conn: &Connection,
    groupe_id: i64,
    input: ChangerEtatInput,
) -> AppResult<ChangerEtatGroupeResult> {
    validate_enum(&input.nouvel_etat, ETATS_PLANT, "Nouvel état")?;
    let date = match input.date {
        Some(d) => {
            validate_iso_date(&d)?;
            d
        }
        None => today_iso(),
    };

    with_savepoint(conn, "sp_etat_groupe", |tx| {
        let existing = tx
            .query_row(
                "SELECT id, variete_id, emplacement_id, lot_graines_id, nombre_graines,
                        date_semis, etat, date_cible_germination, date_cible_recolte, date_arrachage
                 FROM groupe_plants WHERE id = ?1",
                params![groupe_id],
                map_groupe,
            )
            .optional()?
            .ok_or_else(|| AppError::not_found(format!("Groupe de plants introuvable (id={groupe_id}).")))?;

        verifier_transition_groupe(&existing.etat, &input.nouvel_etat)?;

        let var_nom: String = tx
            .query_row("SELECT nom FROM variete WHERE id = ?1", params![existing.variete_id], |r| r.get(0))
            .optional()?
            .unwrap_or_else(|| format!("variété #{}", existing.variete_id));

        let next_date_arr = if input.nouvel_etat == "arraché" {
            Some(date.clone())
        } else {
            existing.date_arrachage
        };

        let updated = tx.query_row(
            "UPDATE groupe_plants SET etat = ?1, date_arrachage = ?2 WHERE id = ?3
             RETURNING id, variete_id, emplacement_id, lot_graines_id, nombre_graines,
                       date_semis, etat, date_cible_germination, date_cible_recolte, date_arrachage",
            params![&input.nouvel_etat, next_date_arr, groupe_id],
            map_groupe,
        )?;

        let ordre = prochain_ordre_hist_groupe(tx, groupe_id)?;
        let hist = tx.query_row(
            "INSERT INTO historique_etat_groupe (groupe_id, etat, date, ordre) VALUES (?1, ?2, ?3, ?4)
             RETURNING id, groupe_id, etat, date, ordre",
            params![groupe_id, &input.nouvel_etat, &date, ordre],
            map_hist_groupe,
        )?;

        let details = input
            .details
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .map(String::from)
            .unwrap_or_else(|| format!("Changement d'état du groupe #{groupe_id} ({var_nom})"));

        let journal_entry = enregistrer_operation(
            tx,
            &date,
            type_operation_pour_transition(&input.nouvel_etat),
            Some(&details),
            Some(&format!("{} → {}", existing.etat, input.nouvel_etat)),
            Some(&format!("groupe_plants:{groupe_id}")),
        )?;

        Ok(ChangerEtatGroupeResult {
            groupe: updated,
            historique_entry: hist,
            journal_entry,
        })
    })
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SelectionnerProductionGrainesInput {
    pub date: Option<String>,
    pub nouvelle_date_fin: Option<String>,
    pub affectation_id: Option<i64>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AffectationSimpleRecord {
    pub id: i64,
    pub plan_occupation_id: i64,
    pub variete_id: i64,
    pub emplacement_id: i64,
    pub date_debut: String,
    pub date_fin: String,
    pub justification: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SelectionProductionGrainesResult {
    pub plant: PlantRecord,
    pub historique_entry: HistoriqueEtatPlantRecord,
    pub affectation_prolongee: Option<AffectationSimpleRecord>,
    pub journal_entry: JournalOperationRecord,
}

pub fn selectionner_production_graines(
    conn: &Connection,
    plant_id: i64,
    input: SelectionnerProductionGrainesInput,
) -> AppResult<SelectionProductionGrainesResult> {
    let date = match input.date {
        Some(d) => {
            validate_iso_date(&d)?;
            d
        }
        None => today_iso(),
    };
    if let Some(ref ndf) = input.nouvelle_date_fin {
        validate_iso_date(ndf)?;
    }

    with_savepoint(conn, "sp_prod_graines", |tx| {
        let existing = tx
            .query_row(
                "SELECT id, variete_id, origine, lot_graines_id, date_semis, nombre_graines,
                        fournisseur_id, reference_fournisseur, date_achat, emplacement_id,
                        etat, production_graines, date_cible_germination, date_cible_recolte, date_arrachage
                 FROM plant WHERE id = ?1",
                params![plant_id],
                map_plant,
            )
            .optional()?
            .ok_or_else(|| AppError::not_found(format!("Plant introuvable (id={plant_id}).")))?;

        verifier_transition_plant(&existing.etat, "en production de graines")?;

        let var_nom: String = tx
            .query_row("SELECT nom FROM variete WHERE id = ?1", params![existing.variete_id], |r| r.get(0))
            .optional()?
            .unwrap_or_else(|| format!("variété #{}", existing.variete_id));

        let updated = tx.query_row(
            "UPDATE plant SET production_graines = 1, etat = 'en production de graines' WHERE id = ?1
             RETURNING id, variete_id, origine, lot_graines_id, date_semis, nombre_graines,
                       fournisseur_id, reference_fournisseur, date_achat, emplacement_id,
                       etat, production_graines, date_cible_germination, date_cible_recolte, date_arrachage",
            params![plant_id],
            map_plant,
        )?;

        let ordre = prochain_ordre_hist_plant(tx, plant_id)?;
        let hist = tx.query_row(
            "INSERT INTO historique_etat_plant (plant_id, etat, date, ordre)
             VALUES (?1, 'en production de graines', ?2, ?3)
             RETURNING id, plant_id, etat, date, ordre",
            params![plant_id, &date, ordre],
            map_hist_plant,
        )?;

        let mut affectation_prolongee = None;
        if let Some(ref ndf) = input.nouvelle_date_fin {
            let cible_aff: Option<AffectationSimpleRecord> = if let Some(aid) = input.affectation_id {
                Some(
                    tx.query_row(
                        "SELECT id, plan_occupation_id, variete_id, emplacement_id, date_debut, date_fin, justification
                         FROM affectation_occupation WHERE id = ?1",
                        params![aid],
                        |r| Ok(AffectationSimpleRecord {
                            id: r.get(0)?, plan_occupation_id: r.get(1)?, variete_id: r.get(2)?,
                            emplacement_id: r.get(3)?, date_debut: r.get(4)?, date_fin: r.get(5)?, justification: r.get(6)?,
                        }),
                    )
                    .optional()?
                    .ok_or_else(|| AppError::not_found(format!("Affectation d'occupation introuvable (id={aid}).")))?,
                )
            } else {
                let dernier_plan: Option<i64> = tx
                    .query_row(
                        "SELECT id FROM plan_occupation WHERE statut_validation = 'validé' ORDER BY date_validation DESC, id DESC LIMIT 1",
                        [],
                        |r| r.get(0),
                    )
                    .optional()?;
                if let Some(dp_id) = dernier_plan {
                    tx.query_row(
                        "SELECT id, plan_occupation_id, variete_id, emplacement_id, date_debut, date_fin, justification
                         FROM affectation_occupation
                         WHERE plan_occupation_id = ?1 AND emplacement_id = ?2 AND variete_id = ?3
                         ORDER BY date_fin DESC, id DESC LIMIT 1",
                        params![dp_id, existing.emplacement_id, existing.variete_id],
                        |r| Ok(AffectationSimpleRecord {
                            id: r.get(0)?, plan_occupation_id: r.get(1)?, variete_id: r.get(2)?,
                            emplacement_id: r.get(3)?, date_debut: r.get(4)?, date_fin: r.get(5)?, justification: r.get(6)?,
                        }),
                    )
                    .optional()?
                } else {
                    None
                }
            };

            if let Some(aff) = cible_aff {
                if ndf.as_str() < aff.date_debut.as_str() {
                    return Err(AppError::validation(format!(
                        "La nouvelle date de fin ({ndf}) ne peut pas être antérieure à la date de début de l'affectation ({}).",
                        aff.date_debut
                    )));
                }
                let upd_aff = tx.query_row(
                    "UPDATE affectation_occupation SET date_fin = ?1 WHERE id = ?2
                     RETURNING id, plan_occupation_id, variete_id, emplacement_id, date_debut, date_fin, justification",
                    params![ndf, aff.id],
                    |r| Ok(AffectationSimpleRecord {
                        id: r.get(0)?, plan_occupation_id: r.get(1)?, variete_id: r.get(2)?,
                        emplacement_id: r.get(3)?, date_debut: r.get(4)?, date_fin: r.get(5)?, justification: r.get(6)?,
                    }),
                )?;
                affectation_prolongee = Some(upd_aff);
            }
        }

        let res_txt = match &affectation_prolongee {
            Some(a) => format!("{} → en production de graines (occupation prolongée jusqu'au {})", existing.etat, a.date_fin),
            None => format!("{} → en production de graines", existing.etat),
        };
        let journal_entry = enregistrer_operation(
            tx,
            &date,
            "production de graines",
            Some(&format!("Sélection du plant #{plant_id} ({var_nom}) pour la production de graines")),
            Some(&res_txt),
            Some(&format!("plant:{plant_id}")),
        )?;

        Ok(SelectionProductionGrainesResult {
            plant: updated,
            historique_entry: hist,
            affectation_prolongee,
            journal_entry,
        })
    })
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EnregistrerArrachageInput {
    pub date: Option<String>,
    pub motif: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ArrachagePlantResult {
    pub plant: PlantRecord,
    pub historique_entry: HistoriqueEtatPlantRecord,
    pub plateau_origine_id: Option<i64>,
    pub statut_plateau_origine: Option<String>,
    pub plateau_libere: bool,
    pub journal_entry: JournalOperationRecord,
}

pub fn enregistrer_arrachage_plant(
    conn: &Connection,
    plant_id: i64,
    input: EnregistrerArrachageInput,
) -> AppResult<ArrachagePlantResult> {
    let date = match input.date {
        Some(d) => {
            validate_iso_date(&d)?;
            d
        }
        None => today_iso(),
    };

    with_savepoint(conn, "sp_arrach_plant", |tx| {
        let existing = tx
            .query_row(
                "SELECT id, variete_id, origine, lot_graines_id, date_semis, nombre_graines,
                        fournisseur_id, reference_fournisseur, date_achat, emplacement_id,
                        etat, production_graines, date_cible_germination, date_cible_recolte, date_arrachage
                 FROM plant WHERE id = ?1",
                params![plant_id],
                map_plant,
            )
            .optional()?
            .ok_or_else(|| AppError::not_found(format!("Plant introuvable (id={plant_id}).")))?;

        verifier_transition_plant(&existing.etat, "arraché")?;

        let var_nom: String = tx
            .query_row("SELECT nom FROM variete WHERE id = ?1", params![existing.variete_id], |r| r.get(0))
            .optional()?
            .unwrap_or_else(|| format!("variété #{}", existing.variete_id));

        let emp_info: Option<(String, Option<i64>)> = tx
            .query_row(
                "SELECT type, plateau_id FROM emplacement WHERE id = ?1",
                params![existing.emplacement_id],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .optional()?;

        let updated = tx.query_row(
            "UPDATE plant SET etat = 'arraché', date_arrachage = ?1 WHERE id = ?2
             RETURNING id, variete_id, origine, lot_graines_id, date_semis, nombre_graines,
                       fournisseur_id, reference_fournisseur, date_achat, emplacement_id,
                       etat, production_graines, date_cible_germination, date_cible_recolte, date_arrachage",
            params![&date, plant_id],
            map_plant,
        )?;

        let ordre = prochain_ordre_hist_plant(tx, plant_id)?;
        let hist = tx.query_row(
            "INSERT INTO historique_etat_plant (plant_id, etat, date, ordre) VALUES (?1, 'arraché', ?2, ?3)
             RETURNING id, plant_id, etat, date, ordre",
            params![plant_id, &date, ordre],
            map_hist_plant,
        )?;

        let mut plateau_origine_id = None;
        let mut statut_plateau_origine = None;
        let mut plateau_libere = false;
        if let Some((etype, Some(pid))) = emp_info {
            if etype == "alvéole" {
                plateau_origine_id = Some(pid);
                let st = calculer_statut_plateau(tx, pid)?;
                plateau_libere = st == "disponible";
                statut_plateau_origine = Some(st);
            }
        }

        let details = match input.motif.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
            Some(m) => format!("Arrachage du plant #{plant_id} ({var_nom}) — {m}"),
            None => format!("Arrachage du plant #{plant_id} ({var_nom})"),
        };
        let journal_entry = enregistrer_operation(
            tx,
            &date,
            "arrachage",
            Some(&details),
            Some(&format!("{} → arraché (emplacement #{} libéré)", existing.etat, existing.emplacement_id)),
            Some(&format!("plant:{plant_id}")),
        )?;

        Ok(ArrachagePlantResult {
            plant: updated,
            historique_entry: hist,
            plateau_origine_id,
            statut_plateau_origine,
            plateau_libere,
            journal_entry,
        })
    })
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ArrachageGroupeResult {
    pub groupe: GroupePlantsRecord,
    pub historique_entry: HistoriqueEtatGroupeRecord,
    pub journal_entry: JournalOperationRecord,
}

pub fn enregistrer_arrachage_groupe(
    conn: &Connection,
    groupe_id: i64,
    input: EnregistrerArrachageInput,
) -> AppResult<ArrachageGroupeResult> {
    let date = match input.date {
        Some(d) => {
            validate_iso_date(&d)?;
            d
        }
        None => today_iso(),
    };

    with_savepoint(conn, "sp_arrach_groupe", |tx| {
        let existing = tx
            .query_row(
                "SELECT id, variete_id, emplacement_id, lot_graines_id, nombre_graines,
                        date_semis, etat, date_cible_germination, date_cible_recolte, date_arrachage
                 FROM groupe_plants WHERE id = ?1",
                params![groupe_id],
                map_groupe,
            )
            .optional()?
            .ok_or_else(|| AppError::not_found(format!("Groupe de plants introuvable (id={groupe_id}).")))?;

        verifier_transition_groupe(&existing.etat, "arraché")?;

        let var_nom: String = tx
            .query_row("SELECT nom FROM variete WHERE id = ?1", params![existing.variete_id], |r| r.get(0))
            .optional()?
            .unwrap_or_else(|| format!("variété #{}", existing.variete_id));

        let updated = tx.query_row(
            "UPDATE groupe_plants SET etat = 'arraché', date_arrachage = ?1 WHERE id = ?2
             RETURNING id, variete_id, emplacement_id, lot_graines_id, nombre_graines,
                       date_semis, etat, date_cible_germination, date_cible_recolte, date_arrachage",
            params![&date, groupe_id],
            map_groupe,
        )?;

        let ordre = prochain_ordre_hist_groupe(tx, groupe_id)?;
        let hist = tx.query_row(
            "INSERT INTO historique_etat_groupe (groupe_id, etat, date, ordre) VALUES (?1, 'arraché', ?2, ?3)
             RETURNING id, groupe_id, etat, date, ordre",
            params![groupe_id, &date, ordre],
            map_hist_groupe,
        )?;

        let details = match input.motif.as_deref().map(str::trim).filter(|s| !s.is_empty()) {
            Some(m) => format!("Arrachage du groupe #{groupe_id} ({var_nom}) — {m}"),
            None => format!("Arrachage du groupe #{groupe_id} ({var_nom})"),
        };
        let journal_entry = enregistrer_operation(
            tx,
            &date,
            "arrachage",
            Some(&details),
            Some(&format!("{} → arraché (emplacement #{} libéré)", existing.etat, existing.emplacement_id)),
            Some(&format!("groupe_plants:{groupe_id}")),
        )?;

        Ok(ArrachageGroupeResult {
            groupe: updated,
            historique_entry: hist,
            journal_entry,
        })
    })
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EnregistrerAchatPlantsInput {
    pub variete_id: i64,
    pub fournisseur_id: i64,
    pub reference_fournisseur: Option<String>,
    pub date_achat: Option<String>,
    pub emplacement_ids: Vec<i64>,
    pub date_cible_recolte: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AchatPlantsResult {
    pub plants: Vec<PlantRecord>,
    pub journal_entry: JournalOperationRecord,
}

pub fn enregistrer_achat_plants(
    conn: &Connection,
    input: EnregistrerAchatPlantsInput,
) -> AppResult<AchatPlantsResult> {
    if input.emplacement_ids.is_empty() {
        return Err(AppError::validation(
            "Au moins un emplacement doit être choisi pour les plants achetés.",
        ));
    }
    let date_achat = match input.date_achat {
        Some(d) => {
            validate_iso_date(&d)?;
            d
        }
        None => today_iso(),
    };
    if let Some(ref d) = input.date_cible_recolte {
        validate_iso_date(d)?;
    }

    with_savepoint(conn, "sp_achat_plants", |tx| {
        let var_nom: String = tx
            .query_row("SELECT nom FROM variete WHERE id = ?1", params![input.variete_id], |r| r.get(0))
            .optional()?
            .ok_or_else(|| AppError::not_found(format!("Variété introuvable (id={}).", input.variete_id)))?;

        let fourn_nom: String = tx
            .query_row("SELECT nom FROM fournisseur WHERE id = ?1", params![input.fournisseur_id], |r| r.get(0))
            .optional()?
            .ok_or_else(|| AppError::not_found(format!("Fournisseur introuvable (id={}).", input.fournisseur_id)))?;

        let ref_f = input.reference_fournisseur.as_deref().map(str::trim).filter(|s| !s.is_empty());
        let mut created_plants = Vec::new();

        for &emp_id in &input.emplacement_ids {
            let check = verifier_capacite_emplacement(tx, emp_id, 1, false)?;
            if check.emplacement.emp_type == "alvéole" {
                return Err(AppError::validation(format!(
                    "Un plant acheté ne peut pas être installé dans une alvéole de plateau (emplacement #{emp_id})."
                )));
            }

            let created = tx.query_row(
                "INSERT INTO plant
                 (variete_id, origine, fournisseur_id, reference_fournisseur, date_achat,
                  emplacement_id, etat, production_graines, date_cible_recolte)
                 VALUES (?1, 'achat', ?2, ?3, ?4, ?5, 'en croissance', 0, ?6)
                 RETURNING id, variete_id, origine, lot_graines_id, date_semis, nombre_graines,
                           fournisseur_id, reference_fournisseur, date_achat, emplacement_id,
                           etat, production_graines, date_cible_germination, date_cible_recolte, date_arrachage",
                params![input.variete_id, input.fournisseur_id, ref_f, &date_achat, emp_id, &input.date_cible_recolte],
                map_plant,
            )?;

            tx.execute(
                "INSERT INTO historique_etat_plant (plant_id, etat, date, ordre) VALUES (?1, 'en croissance', ?2, 1)",
                params![created.id, &date_achat],
            )?;
            created_plants.push(created);
        }

        let details = format!(
            "Achat de {} plant(s) de {var_nom} chez {fourn_nom}{}",
            created_plants.len(),
            ref_f.map(|r| format!(" (réf. {r})")).unwrap_or_default()
        );
        let journal_entry = enregistrer_operation(
            tx,
            &date_achat,
            "achat",
            Some(&details),
            Some(&format!("{} plant(s) créés directement à l'état « en croissance »", created_plants.len())),
            Some(&format!("plant:{}", created_plants[0].id)),
        )?;

        Ok(AchatPlantsResult {
            plants: created_plants,
            journal_entry,
        })
    })
}
