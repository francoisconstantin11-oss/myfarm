use std::collections::HashMap;
use chrono::Datelike;
use regex::Regex;
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};

use crate::db::with_savepoint;
use crate::error::{is_fk_violation, is_unique_violation, AppError, AppResult};
use crate::modules::tracabilite::enregistrer_operation;
use crate::shared::constants::{
    SELS_BASSE_SAISON_SEMAINES, SELS_HAUTE_SAISON_DEBUT_MOIS, SELS_HAUTE_SAISON_FIN_MOIS,
    SELS_HAUTE_SAISON_SEMAINES,
};
use crate::shared::dates::{
    ajouter_annees_iso, ajouter_jours_iso, ajouter_mois_iso, normaliser_texte, parse_iso_date,
    today_iso, validate_iso_date,
};
use crate::shared::enums::{
    validate_enum, CIBLES_TACHE, PARAMETRES_EAU, STATUTS_TACHE, TYPES_TEST_EAU,
};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TypeTacheRecord {
    pub id: i64,
    pub nom: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TacheRecord {
    pub id: i64,
    pub type_id: i64,
    pub cible: String,
    pub cible_plant_id: Option<i64>,
    pub cible_groupe_id: Option<i64>,
    pub date_prevue: String,
    pub statut: String,
    pub date_realisation: Option<String>,
    pub observations: Option<String>,
    pub recurrente: bool,
    pub frequence: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TacheEnrichie {
    #[serde(flatten)]
    pub tache: TacheRecord,
    pub type_nom: String,
    pub prochaine_echeance: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RappelItem {
    pub tache: TacheEnrichie,
    pub echeance: String,
    pub en_retard: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ReglageDistributeurRecord {
    pub id: i64,
    pub date: String,
    pub valeur: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DistributionAlimentationRecord {
    pub id: i64,
    pub date: String,
    pub quantite_chargee: f64,
    pub quantite_distribuee: Option<f64>,
    pub reglage_id: Option<i64>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DistributionAlimentationEnrichie {
    #[serde(flatten)]
    pub distribution: DistributionAlimentationRecord,
    pub reglage: Option<ReglageDistributeurRecord>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ApportSelsMinerauxRecord {
    pub id: i64,
    pub date: String,
    pub quantite_k: f64,
    pub quantite_mg: f64,
    pub quantite_fe: f64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MesureEauRecord {
    pub id: i64,
    pub date: String,
    pub parametre: String,
    pub valeur: f64,
    pub type_test: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ValeurCibleEauRecord {
    pub id: i64,
    pub parametre: String,
    pub valeur_min: Option<f64>,
    pub valeur_max: Option<f64>,
    pub unite: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MesureEauEnrichie {
    #[serde(flatten)]
    pub mesure: MesureEauRecord,
    pub cible: Option<ValeurCibleEauRecord>,
    pub conformite: Option<String>,
    pub hors_cible: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MaintenanceSynthese {
    pub mesures_eau: Vec<MesureEauEnrichie>,
    pub derniers_releves_par_parametre: HashMap<String, Option<MesureEauEnrichie>>,
    pub cibles_eau: Vec<ValeurCibleEauRecord>,
    pub distributions: Vec<DistributionAlimentationEnrichie>,
    pub reglages: Vec<ReglageDistributeurRecord>,
    pub reglage_courant: Option<ReglageDistributeurRecord>,
    pub apports_sels: Vec<ApportSelsMinerauxRecord>,
}

// ============================================================================
// Récurrence & conformité
// ============================================================================

pub fn calculer_prochaine_echeance(date_reference: &str, frequence: &str) -> AppResult<String> {
    let dt = parse_iso_date(date_reference)?;
    let month = dt.month();
    let norm = normaliser_texte(frequence);

    // 1. Saisonnière / sels minéraux
    if Regex::new(r"\bsaisonnier(?:e)?\b").unwrap().is_match(&norm)
        || Regex::new(r"\bsels?\b").unwrap().is_match(&norm)
    {
        let haute = (SELS_HAUTE_SAISON_DEBUT_MOIS..=SELS_HAUTE_SAISON_FIN_MOIS).contains(&month);
        let jours = if haute {
            SELS_HAUTE_SAISON_SEMAINES * 7
        } else {
            SELS_BASSE_SAISON_SEMAINES * 7
        };
        return ajouter_jours_iso(date_reference, jours);
    }

    // 2. Motifs numériques explicites
    if let Some(cap) = Regex::new(r"\b(\d+)\s*(?:jours?|j)\b").unwrap().captures(&norm) {
        if let Ok(n) = cap[1].parse::<i64>() {
            if n > 0 {
                return ajouter_jours_iso(date_reference, n);
            }
        }
    }
    if let Some(cap) = Regex::new(r"\b(\d+)\s*(?:semaines?|sem\.?)\b").unwrap().captures(&norm) {
        if let Ok(n) = cap[1].parse::<i64>() {
            if n > 0 {
                return ajouter_jours_iso(date_reference, n * 7);
            }
        }
    }
    if let Some(cap) = Regex::new(r"\b(\d+)\s*mois\b").unwrap().captures(&norm) {
        if let Ok(n) = cap[1].parse::<i32>() {
            if n > 0 {
                return ajouter_mois_iso(date_reference, n);
            }
        }
    }
    if let Some(cap) = Regex::new(r"\b(\d+)\s*(?:ans?|annees?)\b").unwrap().captures(&norm) {
        if let Ok(n) = cap[1].parse::<i32>() {
            if n > 0 {
                return ajouter_annees_iso(date_reference, n);
            }
        }
    }

    // 3. Motifs textuels français courants
    if Regex::new(r"\bquotidien(?:ne)?\b").unwrap().is_match(&norm)
        || Regex::new(r"\bjournalier(?:e)?\b").unwrap().is_match(&norm)
        || norm.contains("tous les jours")
        || norm.contains("chaque jour")
    {
        return ajouter_jours_iso(date_reference, 1);
    }
    if Regex::new(r"\bregulier(?:ement|e)?\b").unwrap().is_match(&norm) {
        return ajouter_jours_iso(date_reference, 3);
    }
    if Regex::new(r"\bbimensuel(?:le)?\b").unwrap().is_match(&norm)
        || Regex::new(r"\bquinzaine\b").unwrap().is_match(&norm)
    {
        return ajouter_jours_iso(date_reference, 14);
    }
    if Regex::new(r"\bhebdomadaire\b").unwrap().is_match(&norm)
        || norm.contains("toutes les semaines")
        || norm.contains("chaque semaine")
        || Regex::new(r"\bsemaine\b").unwrap().is_match(&norm)
    {
        return ajouter_jours_iso(date_reference, 7);
    }
    if Regex::new(r"\bmensuel(?:le)?\b").unwrap().is_match(&norm)
        || norm.contains("tous les mois")
        || norm.contains("chaque mois")
        || Regex::new(r"\bmois\b").unwrap().is_match(&norm)
    {
        return ajouter_mois_iso(date_reference, 1);
    }
    if Regex::new(r"\bannuel(?:le)?\b").unwrap().is_match(&norm)
        || norm.contains("tous les ans")
        || norm.contains("chaque an")
        || Regex::new(r"\bannee\b").unwrap().is_match(&norm)
        || Regex::new(r"\ban\b").unwrap().is_match(&norm)
    {
        return ajouter_annees_iso(date_reference, 1);
    }

    ajouter_jours_iso(date_reference, 7)
}

pub fn evaluer_conformite_mesure(valeur: f64, cible: &ValeurCibleEauRecord) -> &'static str {
    if let Some(mn) = cible.valeur_min {
        if valeur < mn {
            return "hors_cible_bas";
        }
    }
    if let Some(mx) = cible.valeur_max {
        if valeur > mx {
            return "hors_cible_haut";
        }
    }
    "conforme"
}

fn enrichir_tache(row: TacheRecord, type_nom: String) -> TacheEnrichie {
    let prochaine_echeance = if row.recurrente {
        row.frequence.as_deref().and_then(|freq| {
            let base = row.date_realisation.as_deref().unwrap_or(&row.date_prevue);
            calculer_prochaine_echeance(base, freq).ok()
        })
    } else {
        None
    };
    TacheEnrichie {
        tache: row,
        type_nom,
        prochaine_echeance,
    }
}

fn enrichir_mesure_eau(row: MesureEauRecord, cible: Option<ValeurCibleEauRecord>) -> MesureEauEnrichie {
    let conformite = cible.as_ref().map(|c| evaluer_conformite_mesure(row.valeur, c).to_string());
    let hors_cible = conformite.as_deref().is_some_and(|c| c != "conforme");
    MesureEauEnrichie {
        mesure: row,
        cible,
        conformite,
        hors_cible,
    }
}

fn map_tache(r: &rusqlite::Row<'_>) -> rusqlite::Result<TacheRecord> {
    Ok(TacheRecord {
        id: r.get("id")?,
        type_id: r.get("type_id")?,
        cible: r.get("cible")?,
        cible_plant_id: r.get("cible_plant_id")?,
        cible_groupe_id: r.get("cible_groupe_id")?,
        date_prevue: r.get("date_prevue")?,
        statut: r.get("statut")?,
        date_realisation: r.get("date_realisation")?,
        observations: r.get("observations")?,
        recurrente: r.get("recurrente")?,
        frequence: r.get("frequence")?,
    })
}

// ============================================================================
// F-TA-01 — Types de tâches
// ============================================================================

pub fn lister_types_taches(conn: &Connection) -> AppResult<Vec<TypeTacheRecord>> {
    Ok(conn
        .prepare("SELECT id, nom FROM type_tache ORDER BY nom ASC")?
        .query_map([], |r| Ok(TypeTacheRecord { id: r.get(0)?, nom: r.get(1)? }))?
        .collect::<Result<Vec<_>, _>>()?)
}

pub fn obtenir_type_tache(conn: &Connection, id: i64) -> AppResult<TypeTacheRecord> {
    conn.query_row("SELECT id, nom FROM type_tache WHERE id = ?1", params![id], |r| {
        Ok(TypeTacheRecord { id: r.get(0)?, nom: r.get(1)? })
    })
    .optional()?
    .ok_or_else(|| AppError::not_found(format!("Type de tâche introuvable (id={id}).")))
}

pub fn creer_type_tache(conn: &Connection, nom: &str) -> AppResult<TypeTacheRecord> {
    let n = nom.trim();
    if n.is_empty() {
        return Err(AppError::validation("Le nom du type de tâche est obligatoire."));
    }
    conn.query_row(
        "INSERT INTO type_tache (nom) VALUES (?1) RETURNING id, nom",
        params![n],
        |r| Ok(TypeTacheRecord { id: r.get(0)?, nom: r.get(1)? }),
    )
    .map_err(|e| {
        if is_unique_violation(&e) {
            AppError::conflict(format!("Un type de tâche nommé « {n} » existe déjà."))
        } else {
            AppError::from(e)
        }
    })
}

pub fn modifier_type_tache(conn: &Connection, id: i64, nom: &str) -> AppResult<TypeTacheRecord> {
    let n = nom.trim();
    if n.is_empty() {
        return Err(AppError::validation("Le nom du type de tâche ne peut pas être vide."));
    }
    obtenir_type_tache(conn, id)?;
    conn.query_row(
        "UPDATE type_tache SET nom = ?1 WHERE id = ?2 RETURNING id, nom",
        params![n, id],
        |r| Ok(TypeTacheRecord { id: r.get(0)?, nom: r.get(1)? }),
    )
    .map_err(|e| {
        if is_unique_violation(&e) {
            AppError::conflict(format!("Un type de tâche nommé « {n} » existe déjà."))
        } else {
            AppError::from(e)
        }
    })
}

pub fn supprimer_type_tache(conn: &Connection, id: i64) -> AppResult<TypeTacheRecord> {
    let ex = obtenir_type_tache(conn, id)?;
    conn.execute("DELETE FROM type_tache WHERE id = ?1", params![id])
        .map_err(|e| {
            if is_fk_violation(&e) {
                AppError::conflict(format!(
                    "Impossible de supprimer le type de tâche « {} » car il est référencé par au moins une tâche.",
                    ex.nom
                ))
            } else {
                AppError::from(e)
            }
        })?;
    Ok(ex)
}

// ============================================================================
// F-TA-02 / F-TA-03 / F-TA-04 — Tâches & Rappels
// ============================================================================

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FiltresTachesInput {
    pub statut: Option<String>,
    pub cible: Option<String>,
    pub type_id: Option<i64>,
    pub cible_plant_id: Option<i64>,
    pub cible_groupe_id: Option<i64>,
    pub recurrente: Option<bool>,
    pub date_debut: Option<String>,
    pub date_fin: Option<String>,
}

pub fn lister_taches(conn: &Connection, filtres: FiltresTachesInput) -> AppResult<Vec<TacheEnrichie>> {
    if let Some(ref d) = filtres.date_debut { validate_iso_date(d)?; }
    if let Some(ref d) = filtres.date_fin { validate_iso_date(d)?; }
    if let (Some(a), Some(b)) = (&filtres.date_debut, &filtres.date_fin) {
        if a > b { return Err(AppError::validation("dateDebut doit être antérieure ou égale à dateFin.")); }
    }
    let mut clauses = Vec::new();
    let mut values: Vec<rusqlite::types::Value> = Vec::new();
    if let Some(ref s) = filtres.statut {
        validate_enum(s, STATUTS_TACHE, "Statut de tâche")?;
        clauses.push("t.statut = ?".to_string());
        values.push(s.clone().into());
    }
    if let Some(ref c) = filtres.cible {
        validate_enum(c, CIBLES_TACHE, "Cible de tâche")?;
        clauses.push("t.cible = ?".to_string());
        values.push(c.clone().into());
    }
    if let Some(tid) = filtres.type_id { clauses.push("t.type_id = ?".to_string()); values.push(tid.into()); }
    if let Some(pid) = filtres.cible_plant_id { clauses.push("t.cible_plant_id = ?".to_string()); values.push(pid.into()); }
    if let Some(gid) = filtres.cible_groupe_id { clauses.push("t.cible_groupe_id = ?".to_string()); values.push(gid.into()); }
    if let Some(rec) = filtres.recurrente {
        clauses.push("t.recurrente = ?".to_string());
        values.push((if rec { 1i64 } else { 0i64 }).into());
    }
    if let Some(ref d) = filtres.date_debut { clauses.push("t.date_prevue >= ?".to_string()); values.push(d.clone().into()); }
    if let Some(ref d) = filtres.date_fin { clauses.push("t.date_prevue <= ?".to_string()); values.push(d.clone().into()); }

    let where_sql = if clauses.is_empty() { String::new() } else { format!("WHERE {}", clauses.join(" AND ")) };
    let sql = format!(
        "SELECT t.id, t.type_id, t.cible, t.cible_plant_id, t.cible_groupe_id, t.date_prevue,
                t.statut, t.date_realisation, t.observations, t.recurrente, t.frequence,
                tt.nom AS type_nom
         FROM tache t
         INNER JOIN type_tache tt ON t.type_id = tt.id
         {where_sql}
         ORDER BY t.date_prevue ASC, t.id ASC"
    );
    let mut stmt = conn.prepare(&sql)?;
    Ok(stmt
        .query_map(rusqlite::params_from_iter(values.iter()), |r| {
            Ok((map_tache(r)?, r.get::<_, String>("type_nom")?))
        })?
        .collect::<Result<Vec<_>, _>>()?
        .into_iter()
        .map(|(t, tnom)| enrichir_tache(t, tnom))
        .collect())
}

pub fn obtenir_tache(conn: &Connection, id: i64) -> AppResult<TacheEnrichie> {
    let (t, tnom) = conn
        .query_row(
            "SELECT t.id, t.type_id, t.cible, t.cible_plant_id, t.cible_groupe_id, t.date_prevue,
                    t.statut, t.date_realisation, t.observations, t.recurrente, t.frequence,
                    tt.nom AS type_nom
             FROM tache t
             INNER JOIN type_tache tt ON t.type_id = tt.id
             WHERE t.id = ?1",
            params![id],
            |r| Ok((map_tache(r)?, r.get::<_, String>("type_nom")?)),
        )
        .optional()?
        .ok_or_else(|| AppError::not_found(format!("Tâche introuvable (id={id}).")))?;
    Ok(enrichir_tache(t, tnom))
}

pub fn consulter_rappels(
    conn: &Connection,
    date_ref: Option<&str>,
    inclure_a_venir_jours: Option<i64>,
) -> AppResult<(String, Vec<RappelItem>)> {
    let dref = match date_ref {
        Some(d) => { validate_iso_date(d)?; d.to_string() }
        None => today_iso(),
    };
    let jours = inclure_a_venir_jours.unwrap_or(0);
    if !(0..=365).contains(&jours) {
        return Err(AppError::validation("inclureAVenirJours doit être compris entre 0 et 365."));
    }
    let date_limite = if jours > 0 {
        ajouter_jours_iso(&dref, jours)?
    } else {
        dref.clone()
    };

    let rows = conn
        .prepare(
            "SELECT t.id, t.type_id, t.cible, t.cible_plant_id, t.cible_groupe_id, t.date_prevue,
                    t.statut, t.date_realisation, t.observations, t.recurrente, t.frequence,
                    tt.nom AS type_nom
             FROM tache t
             INNER JOIN type_tache tt ON t.type_id = tt.id
             WHERE t.statut = 'à faire' AND t.date_prevue <= ?1
             ORDER BY t.date_prevue ASC, t.id ASC",
        )?
        .query_map(params![date_limite], |r| Ok((map_tache(r)?, r.get::<_, String>("type_nom")?)))?
        .collect::<Result<Vec<_>, _>>()?;

    let items = rows
        .into_iter()
        .map(|(t, tnom)| {
            let enrichie = enrichir_tache(t, tnom);
            let echeance = enrichie.tache.date_prevue.clone();
            let en_retard = echeance < dref;
            RappelItem {
                tache: enrichie,
                echeance,
                en_retard,
            }
        })
        .collect();
    Ok((dref, items))
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlanifierTacheInput {
    pub type_id: i64,
    pub cible: String,
    pub cible_plant_id: Option<i64>,
    pub cible_groupe_id: Option<i64>,
    pub date_prevue: String,
    pub observations: Option<String>,
    #[serde(default)]
    pub recurrente: bool,
    pub frequence: Option<String>,
}

fn valider_coherence_et_refs_tache(
    conn: &Connection,
    type_id: i64,
    cible: &str,
    cible_plant_id: Option<i64>,
    cible_groupe_id: Option<i64>,
    date_prevue: &str,
    recurrente: bool,
    frequence: Option<&str>,
) -> AppResult<TypeTacheRecord> {
    if type_id <= 0 {
        return Err(AppError::validation("typeId doit être un entier positif."));
    }
    validate_enum(cible, CIBLES_TACHE, "Cible")?;
    validate_iso_date(date_prevue)?;

    match cible {
        "plant" => {
            if cible_plant_id.is_none() {
                return Err(AppError::validation("ciblePlantId est obligatoire lorsque cible = 'plant'."));
            }
            if cible_groupe_id.is_some() {
                return Err(AppError::validation("cibleGroupeId doit être null lorsque cible = 'plant'."));
            }
        }
        "groupe" => {
            if cible_groupe_id.is_none() {
                return Err(AppError::validation("cibleGroupeId est obligatoire lorsque cible = 'groupe'."));
            }
            if cible_plant_id.is_some() {
                return Err(AppError::validation("ciblePlantId doit être null lorsque cible = 'groupe'."));
            }
        }
        _ => {
            if cible_plant_id.is_some() {
                return Err(AppError::validation("ciblePlantId doit être null lorsque cible = 'système'."));
            }
            if cible_groupe_id.is_some() {
                return Err(AppError::validation("cibleGroupeId doit être null lorsque cible = 'système'."));
            }
        }
    }

    if recurrente && frequence.map(str::trim).unwrap_or("").is_empty() {
        return Err(AppError::validation(
            "La fréquence est obligatoire pour une tâche récurrente.",
        ));
    }

    let type_row = obtenir_type_tache(conn, type_id)?;
    if let Some(pid) = cible_plant_id {
        if conn.query_row("SELECT id FROM plant WHERE id = ?1", params![pid], |r| r.get::<_, i64>(0)).optional()?.is_none() {
            return Err(AppError::not_found(format!("Plant cible introuvable (id={pid}).")));
        }
    }
    if let Some(gid) = cible_groupe_id {
        if conn.query_row("SELECT id FROM groupe_plants WHERE id = ?1", params![gid], |r| r.get::<_, i64>(0)).optional()?.is_none() {
            return Err(AppError::not_found(format!("Groupe de plants cible introuvable (id={gid}).")));
        }
    }
    Ok(type_row)
}

pub fn planifier_tache(conn: &Connection, input: PlanifierTacheInput) -> AppResult<TacheEnrichie> {
    let type_row = valider_coherence_et_refs_tache(
        conn,
        input.type_id,
        &input.cible,
        input.cible_plant_id,
        input.cible_groupe_id,
        &input.date_prevue,
        input.recurrente,
        input.frequence.as_deref(),
    )?;

    let obs = input.observations.as_deref().map(str::trim).filter(|s| !s.is_empty());
    let freq = if input.recurrente {
        input.frequence.as_deref().map(str::trim).filter(|s| !s.is_empty())
    } else {
        None
    };

    let created = conn.query_row(
        "INSERT INTO tache
         (type_id, cible, cible_plant_id, cible_groupe_id, date_prevue, statut, date_realisation,
          observations, recurrente, frequence)
         VALUES (?1, ?2, ?3, ?4, ?5, 'à faire', NULL, ?6, ?7, ?8)
         RETURNING id, type_id, cible, cible_plant_id, cible_groupe_id, date_prevue,
                   statut, date_realisation, observations, recurrente, frequence",
        params![
            input.type_id,
            &input.cible,
            input.cible_plant_id,
            input.cible_groupe_id,
            &input.date_prevue,
            obs,
            input.recurrente,
            freq,
        ],
        map_tache,
    )?;

    Ok(enrichir_tache(created, type_row.nom))
}

pub fn modifier_tache(
    conn: &Connection,
    id: i64,
    body: &serde_json::Value,
) -> AppResult<TacheEnrichie> {
    let obj = body.as_object().ok_or_else(|| AppError::validation("Objet JSON attendu."))?;
    if obj.is_empty() {
        return Err(AppError::validation("Au moins un champ doit être fourni pour modifier la tâche."));
    }

    let existante = conn
        .query_row(
            "SELECT id, type_id, cible, cible_plant_id, cible_groupe_id, date_prevue,
                    statut, date_realisation, observations, recurrente, frequence
             FROM tache WHERE id = ?1",
            params![id],
            map_tache,
        )
        .optional()?
        .ok_or_else(|| AppError::not_found(format!("Tâche introuvable (id={id}).")))?;

    if existante.statut != "à faire" {
        return Err(AppError::invalid_transition(
            format!("Impossible de modifier la tâche #{id} : statut actuel « {} ».", existante.statut),
            None,
        ));
    }

    let type_id = obj.get("typeId").and_then(|v| v.as_i64()).unwrap_or(existante.type_id);
    let cible = obj.get("cible").and_then(|v| v.as_str()).map(String::from).unwrap_or(existante.cible);
    let cible_plant_id = match obj.get("ciblePlantId") {
        Some(v) if v.is_null() => None,
        Some(v) => v.as_i64(),
        None => existante.cible_plant_id,
    };
    let cible_groupe_id = match obj.get("cibleGroupeId") {
        Some(v) if v.is_null() => None,
        Some(v) => v.as_i64(),
        None => existante.cible_groupe_id,
    };
    let date_prevue = obj.get("datePrevue").and_then(|v| v.as_str()).map(String::from).unwrap_or(existante.date_prevue);
    let observations = match obj.get("observations") {
        Some(v) if v.is_null() => None,
        Some(v) => v.as_str().map(|s| s.trim().to_string()).filter(|s| !s.is_empty()),
        None => existante.observations,
    };
    let recurrente = obj.get("recurrente").and_then(|v| v.as_bool()).unwrap_or(existante.recurrente);
    let frequence = match obj.get("frequence") {
        Some(v) if v.is_null() => None,
        Some(v) => v.as_str().map(|s| s.trim().to_string()).filter(|s| !s.is_empty()),
        None => existante.frequence,
    };

    let type_row = valider_coherence_et_refs_tache(
        conn,
        type_id,
        &cible,
        cible_plant_id,
        cible_groupe_id,
        &date_prevue,
        recurrente,
        frequence.as_deref(),
    )?;

    let final_freq = if recurrente { frequence } else { None };
    let updated = conn.query_row(
        "UPDATE tache
         SET type_id=?1, cible=?2, cible_plant_id=?3, cible_groupe_id=?4,
             date_prevue=?5, observations=?6, recurrente=?7, frequence=?8
         WHERE id=?9
         RETURNING id, type_id, cible, cible_plant_id, cible_groupe_id, date_prevue,
                   statut, date_realisation, observations, recurrente, frequence",
        params![type_id, cible, cible_plant_id, cible_groupe_id, date_prevue, observations, recurrente, final_freq, id],
        map_tache,
    )?;

    Ok(enrichir_tache(updated, type_row.nom))
}

pub fn supprimer_tache(conn: &Connection, id: i64) -> AppResult<TacheRecord> {
    let ex = conn
        .query_row(
            "SELECT id, type_id, cible, cible_plant_id, cible_groupe_id, date_prevue,
                    statut, date_realisation, observations, recurrente, frequence
             FROM tache WHERE id = ?1",
            params![id],
            map_tache,
        )
        .optional()?
        .ok_or_else(|| AppError::not_found(format!("Tâche introuvable (id={id}).")))?;
    conn.execute("DELETE FROM tache WHERE id = ?1", params![id])?;
    Ok(ex)
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RealiserTacheResult {
    pub tache: TacheEnrichie,
    pub prochaine_occurrence: Option<TacheEnrichie>,
    pub journal_id: i64,
}

pub fn realiser_tache(
    conn: &Connection,
    id: i64,
    date_realisation: &str,
    observations: Option<Option<String>>,
) -> AppResult<RealiserTacheResult> {
    validate_iso_date(date_realisation)?;

    with_savepoint(conn, "sp_realiser_tache", |tx| {
        let (row, type_nom) = tx
            .query_row(
                "SELECT t.id, t.type_id, t.cible, t.cible_plant_id, t.cible_groupe_id, t.date_prevue,
                        t.statut, t.date_realisation, t.observations, t.recurrente, t.frequence,
                        tt.nom AS type_nom
                 FROM tache t INNER JOIN type_tache tt ON t.type_id = tt.id
                 WHERE t.id = ?1",
                params![id],
                |r| Ok((map_tache(r)?, r.get::<_, String>("type_nom")?)),
            )
            .optional()?
            .ok_or_else(|| AppError::not_found(format!("Tâche introuvable (id={id}).")))?;

        if row.statut != "à faire" {
            return Err(AppError::invalid_transition(
                format!("Impossible de réaliser la tâche #{id} : statut actuel « {} ».", row.statut),
                None,
            ));
        }

        let next_obs = match observations {
            Some(opt) => opt.map(|s| s.trim().to_string()).filter(|s| !s.is_empty()),
            None => row.observations.clone(),
        };

        let updated = tx.query_row(
            "UPDATE tache SET statut = 'faite', date_realisation = ?1, observations = ?2 WHERE id = ?3
             RETURNING id, type_id, cible, cible_plant_id, cible_groupe_id, date_prevue,
                       statut, date_realisation, observations, recurrente, frequence",
            params![date_realisation, &next_obs, id],
            map_tache,
        )?;

        let mut prochaine_occurrence = None;
        if row.recurrente {
            if let Some(ref freq) = row.frequence {
                let prochaine_date = calculer_prochaine_echeance(date_realisation, freq)?;
                let next_row = tx.query_row(
                    "INSERT INTO tache
                     (type_id, cible, cible_plant_id, cible_groupe_id, date_prevue, statut,
                      date_realisation, observations, recurrente, frequence)
                     VALUES (?1, ?2, ?3, ?4, ?5, 'à faire', NULL, NULL, 1, ?6)
                     RETURNING id, type_id, cible, cible_plant_id, cible_groupe_id, date_prevue,
                               statut, date_realisation, observations, recurrente, frequence",
                    params![row.type_id, &row.cible, row.cible_plant_id, row.cible_groupe_id, &prochaine_date, freq],
                    map_tache,
                )?;
                prochaine_occurrence = Some(enrichir_tache(next_row, type_nom.clone()));
            }
        }

        let mut details = format!("Tâche réalisée : {type_nom} (cible : {})", row.cible);
        if let Some(ref o) = next_obs {
            details.push_str(&format!(" — {o}"));
        }
        let res_txt = match &prochaine_occurrence {
            Some(po) => format!("Faite ; prochaine échéance le {}", po.tache.date_prevue),
            None => "Faite".to_string(),
        };

        let journal = enregistrer_operation(
            tx,
            date_realisation,
            "maintenance",
            Some(&details),
            Some(&res_txt),
            Some(&format!("tache:{id}")),
        )?;

        Ok(RealiserTacheResult {
            tache: enrichir_tache(updated, type_nom),
            prochaine_occurrence,
            journal_id: journal.id,
        })
    })
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AnnulerTacheResult {
    pub tache: TacheEnrichie,
    pub journal_id: i64,
}

pub fn annuler_tache(
    conn: &Connection,
    id: i64,
    date: Option<&str>,
    observations: Option<Option<String>>,
) -> AppResult<AnnulerTacheResult> {
    let dt = match date {
        Some(d) => { validate_iso_date(d)?; d.to_string() }
        None => today_iso(),
    };

    with_savepoint(conn, "sp_annuler_tache", |tx| {
        let (row, type_nom) = tx
            .query_row(
                "SELECT t.id, t.type_id, t.cible, t.cible_plant_id, t.cible_groupe_id, t.date_prevue,
                        t.statut, t.date_realisation, t.observations, t.recurrente, t.frequence,
                        tt.nom AS type_nom
                 FROM tache t INNER JOIN type_tache tt ON t.type_id = tt.id
                 WHERE t.id = ?1",
                params![id],
                |r| Ok((map_tache(r)?, r.get::<_, String>("type_nom")?)),
            )
            .optional()?
            .ok_or_else(|| AppError::not_found(format!("Tâche introuvable (id={id}).")))?;

        if row.statut != "à faire" {
            return Err(AppError::invalid_transition(
                format!("Impossible d'annuler la tâche #{id} : statut actuel « {} ».", row.statut),
                None,
            ));
        }

        let next_obs = match observations {
            Some(opt) => opt.map(|s| s.trim().to_string()).filter(|s| !s.is_empty()),
            None => row.observations.clone(),
        };

        let updated = tx.query_row(
            "UPDATE tache SET statut = 'annulée', date_realisation = NULL, observations = ?1 WHERE id = ?2
             RETURNING id, type_id, cible, cible_plant_id, cible_groupe_id, date_prevue,
                       statut, date_realisation, observations, recurrente, frequence",
            params![&next_obs, id],
            map_tache,
        )?;

        let mut details = format!("Tâche annulée : {type_nom} (cible : {})", row.cible);
        if let Some(ref o) = next_obs {
            details.push_str(&format!(" — {o}"));
        }

        let journal = enregistrer_operation(
            tx,
            &dt,
            "maintenance",
            Some(&details),
            Some("Annulée"),
            Some(&format!("tache:{id}")),
        )?;

        Ok(AnnulerTacheResult {
            tache: enrichir_tache(updated, type_nom),
            journal_id: journal.id,
        })
    })
}

// ============================================================================
// F-TA-05..10 — Maintenance aquaponique
// ============================================================================

pub fn lister_cibles_eau(conn: &Connection) -> AppResult<Vec<ValeurCibleEauRecord>> {
    let mut rows: Vec<ValeurCibleEauRecord> = conn
        .prepare("SELECT id, parametre, valeur_min, valeur_max, unite FROM valeur_cible_eau")?
        .query_map([], |r| {
            Ok(ValeurCibleEauRecord {
                id: r.get(0)?,
                parametre: r.get(1)?,
                valeur_min: r.get(2)?,
                valeur_max: r.get(3)?,
                unite: r.get(4)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    rows.sort_by_key(|c| {
        PARAMETRES_EAU
            .iter()
            .position(|&p| p == c.parametre)
            .unwrap_or(99)
    });
    Ok(rows)
}

pub fn obtenir_cible_eau_par_parametre(
    conn: &Connection,
    parametre: &str,
) -> AppResult<Option<ValeurCibleEauRecord>> {
    Ok(conn
        .query_row(
            "SELECT id, parametre, valeur_min, valeur_max, unite FROM valeur_cible_eau WHERE parametre = ?1",
            params![parametre],
            |r| {
                Ok(ValeurCibleEauRecord {
                    id: r.get(0)?,
                    parametre: r.get(1)?,
                    valeur_min: r.get(2)?,
                    valeur_max: r.get(3)?,
                    unite: r.get(4)?,
                })
            },
        )
        .optional()?)
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpsertCibleEauInput {
    pub parametre: String,
    pub valeur_min: Option<f64>,
    pub valeur_max: Option<f64>,
    pub unite: Option<String>,
}

pub fn upsert_cible_eau(conn: &Connection, input: UpsertCibleEauInput) -> AppResult<ValeurCibleEauRecord> {
    validate_enum(&input.parametre, PARAMETRES_EAU, "Paramètre d'eau")?;
    if input.valeur_min.is_none() && input.valeur_max.is_none() {
        return Err(AppError::validation(
            "Au moins une borne (valeurMin ou valeurMax) doit être définie.",
        ));
    }
    if let (Some(mn), Some(mx)) = (input.valeur_min, input.valeur_max) {
        if mn > mx {
            return Err(AppError::validation(
                "valeurMin doit être inférieure ou égale à valeurMax.",
            ));
        }
    }

    let existante = obtenir_cible_eau_par_parametre(conn, &input.parametre)?;
    let unite_clean = input.unite.as_deref().map(str::trim).filter(|s| !s.is_empty()).map(String::from);

    if let Some(ex) = existante {
        let next_unite = if input.unite.is_some() { unite_clean } else { ex.unite };
        Ok(conn.query_row(
            "UPDATE valeur_cible_eau SET valeur_min = ?1, valeur_max = ?2, unite = ?3 WHERE id = ?4
             RETURNING id, parametre, valeur_min, valeur_max, unite",
            params![input.valeur_min, input.valeur_max, next_unite, ex.id],
            |r| Ok(ValeurCibleEauRecord { id: r.get(0)?, parametre: r.get(1)?, valeur_min: r.get(2)?, valeur_max: r.get(3)?, unite: r.get(4)? }),
        )?)
    } else {
        Ok(conn.query_row(
            "INSERT INTO valeur_cible_eau (parametre, valeur_min, valeur_max, unite)
             VALUES (?1, ?2, ?3, ?4)
             RETURNING id, parametre, valeur_min, valeur_max, unite",
            params![&input.parametre, input.valeur_min, input.valeur_max, unite_clean],
            |r| Ok(ValeurCibleEauRecord { id: r.get(0)?, parametre: r.get(1)?, valeur_min: r.get(2)?, valeur_max: r.get(3)?, unite: r.get(4)? }),
        )?)
    }
}

pub fn supprimer_cible_eau_par_id(conn: &Connection, id: i64) -> AppResult<ValeurCibleEauRecord> {
    let ex = conn
        .query_row(
            "SELECT id, parametre, valeur_min, valeur_max, unite FROM valeur_cible_eau WHERE id = ?1",
            params![id],
            |r| Ok(ValeurCibleEauRecord { id: r.get(0)?, parametre: r.get(1)?, valeur_min: r.get(2)?, valeur_max: r.get(3)?, unite: r.get(4)? }),
        )
        .optional()?
        .ok_or_else(|| AppError::not_found(format!("Valeur cible d'eau introuvable ({id}).")))?;
    conn.execute("DELETE FROM valeur_cible_eau WHERE id = ?1", params![ex.id])?;
    Ok(ex)
}

pub fn supprimer_cible_eau_par_parametre(conn: &Connection, parametre: &str) -> AppResult<ValeurCibleEauRecord> {
    validate_enum(parametre, PARAMETRES_EAU, "Paramètre d'eau")?;
    let ex = obtenir_cible_eau_par_parametre(conn, parametre)?
        .ok_or_else(|| AppError::not_found(format!("Valeur cible d'eau introuvable ({parametre}).")))?;
    conn.execute("DELETE FROM valeur_cible_eau WHERE id = ?1", params![ex.id])?;
    Ok(ex)
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FiltresMaintenanceInput {
    pub date_debut: Option<String>,
    pub date_fin: Option<String>,
    pub parametre: Option<String>,
    pub limit: Option<i64>,
}

fn valider_filtres_maintenance(f: &FiltresMaintenanceInput) -> AppResult<()> {
    if let Some(ref d) = f.date_debut { validate_iso_date(d)?; }
    if let Some(ref d) = f.date_fin { validate_iso_date(d)?; }
    if let (Some(a), Some(b)) = (&f.date_debut, &f.date_fin) {
        if a > b { return Err(AppError::validation("dateDebut doit être antérieure ou égale à dateFin.")); }
    }
    if let Some(ref p) = f.parametre {
        validate_enum(p, PARAMETRES_EAU, "Paramètre d'eau")?;
    }
    if let Some(lim) = f.limit {
        if !(1..=500).contains(&lim) {
            return Err(AppError::validation("limit doit être compris entre 1 et 500."));
        }
    }
    Ok(())
}

pub fn obtenir_reglage_courant(conn: &Connection) -> AppResult<Option<ReglageDistributeurRecord>> {
    Ok(conn
        .query_row(
            "SELECT id, date, valeur FROM reglage_distributeur ORDER BY date DESC, id DESC LIMIT 1",
            [],
            |r| Ok(ReglageDistributeurRecord { id: r.get(0)?, date: r.get(1)?, valeur: r.get(2)? }),
        )
        .optional()?)
}

pub fn lister_reglages_distributeur(
    conn: &Connection,
    f: &FiltresMaintenanceInput,
) -> AppResult<Vec<ReglageDistributeurRecord>> {
    valider_filtres_maintenance(f)?;
    let mut clauses = Vec::new();
    let mut vals: Vec<rusqlite::types::Value> = Vec::new();
    if let Some(ref d) = f.date_debut { clauses.push("date >= ?".to_string()); vals.push(d.clone().into()); }
    if let Some(ref d) = f.date_fin { clauses.push("date <= ?".to_string()); vals.push(d.clone().into()); }
    let where_sql = if clauses.is_empty() { String::new() } else { format!("WHERE {}", clauses.join(" AND ")) };
    let limit_sql = f.limit.map(|l| format!("LIMIT {l}")).unwrap_or_default();
    let sql = format!("SELECT id, date, valeur FROM reglage_distributeur {where_sql} ORDER BY date DESC, id DESC {limit_sql}");
    Ok(conn
        .prepare(&sql)?
        .query_map(rusqlite::params_from_iter(vals.iter()), |r| {
            Ok(ReglageDistributeurRecord { id: r.get(0)?, date: r.get(1)?, valeur: r.get(2)? })
        })?
        .collect::<Result<Vec<_>, _>>()?)
}

pub fn lister_distributions_alimentation(
    conn: &Connection,
    f: &FiltresMaintenanceInput,
) -> AppResult<Vec<DistributionAlimentationEnrichie>> {
    valider_filtres_maintenance(f)?;
    let mut clauses = Vec::new();
    let mut vals: Vec<rusqlite::types::Value> = Vec::new();
    if let Some(ref d) = f.date_debut { clauses.push("date >= ?".to_string()); vals.push(d.clone().into()); }
    if let Some(ref d) = f.date_fin { clauses.push("date <= ?".to_string()); vals.push(d.clone().into()); }
    let where_sql = if clauses.is_empty() { String::new() } else { format!("WHERE {}", clauses.join(" AND ")) };
    let limit_sql = f.limit.map(|l| format!("LIMIT {l}")).unwrap_or_default();
    let sql = format!(
        "SELECT id, date, quantite_chargee, quantite_distribuee, reglage_id
         FROM distribution_alimentation {where_sql} ORDER BY date DESC, id DESC {limit_sql}"
    );
    let dists = conn
        .prepare(&sql)?
        .query_map(rusqlite::params_from_iter(vals.iter()), |r| {
            Ok(DistributionAlimentationRecord {
                id: r.get(0)?,
                date: r.get(1)?,
                quantite_chargee: r.get(2)?,
                quantite_distribuee: r.get(3)?,
                reglage_id: r.get(4)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    let reg_map: HashMap<i64, ReglageDistributeurRecord> = conn
        .prepare("SELECT id, date, valeur FROM reglage_distributeur")?
        .query_map([], |r| Ok((r.get::<_, i64>(0)?, ReglageDistributeurRecord { id: r.get(0)?, date: r.get(1)?, valeur: r.get(2)? })))?
        .collect::<Result<_, _>>()?;

    Ok(dists
        .into_iter()
        .map(|d| {
            let reg = d.reglage_id.and_then(|rid| reg_map.get(&rid).cloned());
            DistributionAlimentationEnrichie {
                distribution: d,
                reglage: reg,
            }
        })
        .collect())
}

pub fn lister_apports_sels(
    conn: &Connection,
    f: &FiltresMaintenanceInput,
) -> AppResult<Vec<ApportSelsMinerauxRecord>> {
    valider_filtres_maintenance(f)?;
    let mut clauses = Vec::new();
    let mut vals: Vec<rusqlite::types::Value> = Vec::new();
    if let Some(ref d) = f.date_debut { clauses.push("date >= ?".to_string()); vals.push(d.clone().into()); }
    if let Some(ref d) = f.date_fin { clauses.push("date <= ?".to_string()); vals.push(d.clone().into()); }
    let where_sql = if clauses.is_empty() { String::new() } else { format!("WHERE {}", clauses.join(" AND ")) };
    let limit_sql = f.limit.map(|l| format!("LIMIT {l}")).unwrap_or_default();
    let sql = format!(
        "SELECT id, date, quantite_k, quantite_mg, quantite_fe
         FROM apport_sels_mineraux {where_sql} ORDER BY date DESC, id DESC {limit_sql}"
    );
    Ok(conn
        .prepare(&sql)?
        .query_map(rusqlite::params_from_iter(vals.iter()), |r| {
            Ok(ApportSelsMinerauxRecord {
                id: r.get(0)?,
                date: r.get(1)?,
                quantite_k: r.get(2)?,
                quantite_mg: r.get(3)?,
                quantite_fe: r.get(4)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?)
}

pub fn lister_mesures_eau(
    conn: &Connection,
    f: &FiltresMaintenanceInput,
) -> AppResult<Vec<MesureEauEnrichie>> {
    valider_filtres_maintenance(f)?;
    let mut clauses = Vec::new();
    let mut vals: Vec<rusqlite::types::Value> = Vec::new();
    if let Some(ref d) = f.date_debut { clauses.push("date >= ?".to_string()); vals.push(d.clone().into()); }
    if let Some(ref d) = f.date_fin { clauses.push("date <= ?".to_string()); vals.push(d.clone().into()); }
    if let Some(ref p) = f.parametre { clauses.push("parametre = ?".to_string()); vals.push(p.clone().into()); }
    let where_sql = if clauses.is_empty() { String::new() } else { format!("WHERE {}", clauses.join(" AND ")) };
    let limit_sql = f.limit.map(|l| format!("LIMIT {l}")).unwrap_or_default();
    let sql = format!(
        "SELECT id, date, parametre, valeur, type_test
         FROM mesure_eau {where_sql} ORDER BY date DESC, id DESC {limit_sql}"
    );
    let mesures = conn
        .prepare(&sql)?
        .query_map(rusqlite::params_from_iter(vals.iter()), |r| {
            Ok(MesureEauRecord {
                id: r.get(0)?,
                date: r.get(1)?,
                parametre: r.get(2)?,
                valeur: r.get(3)?,
                type_test: r.get(4)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    let cibles = lister_cibles_eau(conn)?;
    let cible_map: HashMap<String, ValeurCibleEauRecord> =
        cibles.into_iter().map(|c| (c.parametre.clone(), c)).collect();

    Ok(mesures
        .into_iter()
        .map(|m| {
            let c = cible_map.get(&m.parametre).cloned();
            enrichir_mesure_eau(m, c)
        })
        .collect())
}

pub fn consulter_maintenance(
    conn: &Connection,
    f: &FiltresMaintenanceInput,
) -> AppResult<MaintenanceSynthese> {
    valider_filtres_maintenance(f)?;
    let cibles_eau = lister_cibles_eau(conn)?;
    let cible_map: HashMap<String, ValeurCibleEauRecord> =
        cibles_eau.iter().map(|c| (c.parametre.clone(), c.clone())).collect();

    let mesures_eau = lister_mesures_eau(conn, f)?;
    let distributions = lister_distributions_alimentation(conn, f)?;
    let reglages = lister_reglages_distributeur(conn, f)?;
    let reglage_courant = obtenir_reglage_courant(conn)?;
    let apports_sels = lister_apports_sels(conn, f)?;

    let mut derniers = HashMap::new();
    for &param in PARAMETRES_EAU {
        let mut clauses = vec!["parametre = ?".to_string()];
        let mut vals: Vec<rusqlite::types::Value> = vec![param.to_string().into()];
        if let Some(ref d) = f.date_debut { clauses.push("date >= ?".to_string()); vals.push(d.clone().into()); }
        if let Some(ref d) = f.date_fin { clauses.push("date <= ?".to_string()); vals.push(d.clone().into()); }
        let sql = format!(
            "SELECT id, date, parametre, valeur, type_test FROM mesure_eau
             WHERE {} ORDER BY date DESC, id DESC LIMIT 1",
            clauses.join(" AND ")
        );
        let latest = conn
            .query_row(&sql, rusqlite::params_from_iter(vals.iter()), |r| {
                Ok(MesureEauRecord {
                    id: r.get(0)?,
                    date: r.get(1)?,
                    parametre: r.get(2)?,
                    valeur: r.get(3)?,
                    type_test: r.get(4)?,
                })
            })
            .optional()?;
        derniers.insert(
            param.to_string(),
            latest.map(|m| enrichir_mesure_eau(m, cible_map.get(param).cloned())),
        );
    }

    Ok(MaintenanceSynthese {
        mesures_eau,
        derniers_releves_par_parametre: derniers,
        cibles_eau,
        distributions,
        reglages,
        reglage_courant,
        apports_sels,
    })
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EnregistrerDistributionInput {
    pub date: String,
    pub quantite_chargee: f64,
    pub quantite_distribuee: Option<f64>,
    #[serde(default, deserialize_with = "crate::shared::double_option")]
    pub reglage_id: Option<Option<i64>>,
}

pub fn enregistrer_distribution_alimentation(
    conn: &Connection,
    input: EnregistrerDistributionInput,
) -> AppResult<DistributionAlimentationEnrichie> {
    validate_iso_date(&input.date)?;
    if !(input.quantite_chargee >= 0.0 && input.quantite_chargee.is_finite()) {
        return Err(AppError::validation("La quantité chargée doit être positive ou nulle."));
    }
    if let Some(qd) = input.quantite_distribuee {
        if !(qd >= 0.0 && qd.is_finite()) {
            return Err(AppError::validation("La quantité distribuée doit être positive ou nulle."));
        }
    }

    with_savepoint(conn, "sp_dist_alim", |tx| {
        let reglage_associe: Option<ReglageDistributeurRecord> = match input.reglage_id {
            Some(Some(rid)) => {
                let found = tx
                    .query_row("SELECT id, date, valeur FROM reglage_distributeur WHERE id = ?1", params![rid], |r| {
                        Ok(ReglageDistributeurRecord { id: r.get(0)?, date: r.get(1)?, valeur: r.get(2)? })
                    })
                    .optional()?
                    .ok_or_else(|| AppError::not_found(format!("Réglage du distributeur introuvable (id={rid}).")))?;
                Some(found)
            }
            Some(None) => None,
            None => obtenir_reglage_courant(tx)?,
        };

        let created = tx.query_row(
            "INSERT INTO distribution_alimentation (date, quantite_chargee, quantite_distribuee, reglage_id)
             VALUES (?1, ?2, ?3, ?4)
             RETURNING id, date, quantite_chargee, quantite_distribuee, reglage_id",
            params![
                &input.date,
                input.quantite_chargee,
                input.quantite_distribuee,
                reglage_associe.as_ref().map(|r| r.id),
            ],
            |r| Ok(DistributionAlimentationRecord {
                id: r.get(0)?, date: r.get(1)?, quantite_chargee: r.get(2)?,
                quantite_distribuee: r.get(3)?, reglage_id: r.get(4)?,
            }),
        )?;

        let mut parts = vec![format!("Chargé : {} g", input.quantite_chargee)];
        if let Some(qd) = input.quantite_distribuee {
            parts.push(format!("Distribué : {qd} g"));
        }
        if let Some(ref reg) = reglage_associe {
            parts.push(format!("Réglage : {} g", reg.valeur));
        }
        let resultat = match input.quantite_distribuee {
            Some(qd) => format!("{qd} g distribués"),
            None => format!("{} g chargés", input.quantite_chargee),
        };
        enregistrer_operation(
            tx,
            &input.date,
            "distribution d'alimentation",
            Some(&format!("Distribution d'alimentation — {}", parts.join(", "))),
            Some(&resultat),
            Some(&format!("distribution:{}", created.id)),
        )?;

        Ok(DistributionAlimentationEnrichie {
            distribution: created,
            reglage: reglage_associe,
        })
    })
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EnregistrerReglageInput {
    pub date: String,
    pub valeur: f64,
}

pub fn enregistrer_reglage_distributeur(
    conn: &Connection,
    input: EnregistrerReglageInput,
) -> AppResult<ReglageDistributeurRecord> {
    validate_iso_date(&input.date)?;
    if !(input.valeur >= 0.0 && input.valeur.is_finite()) {
        return Err(AppError::validation("La valeur du réglage doit être positive ou nulle."));
    }
    with_savepoint(conn, "sp_reglage", |tx| {
        let created = tx.query_row(
            "INSERT INTO reglage_distributeur (date, valeur) VALUES (?1, ?2) RETURNING id, date, valeur",
            params![&input.date, input.valeur],
            |r| Ok(ReglageDistributeurRecord { id: r.get(0)?, date: r.get(1)?, valeur: r.get(2)? }),
        )?;
        enregistrer_operation(
            tx,
            &input.date,
            "maintenance",
            Some(&format!("Nouveau réglage du distributeur automatique : {} g", input.valeur)),
            Some(&format!("{} g", input.valeur)),
            Some(&format!("reglage:{}", created.id)),
        )?;
        Ok(created)
    })
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EnregistrerApportSelsInput {
    pub date: String,
    pub quantite_k: f64,
    pub quantite_mg: f64,
    pub quantite_fe: f64,
}

pub fn enregistrer_apport_sels(
    conn: &Connection,
    input: EnregistrerApportSelsInput,
) -> AppResult<ApportSelsMinerauxRecord> {
    validate_iso_date(&input.date)?;
    if !(input.quantite_k >= 0.0 && input.quantite_k.is_finite()
        && input.quantite_mg >= 0.0 && input.quantite_mg.is_finite()
        && input.quantite_fe >= 0.0 && input.quantite_fe.is_finite())
    {
        return Err(AppError::validation("Les quantités de sels minéraux doivent être positives ou nulles."));
    }
    with_savepoint(conn, "sp_sels", |tx| {
        let created = tx.query_row(
            "INSERT INTO apport_sels_mineraux (date, quantite_k, quantite_mg, quantite_fe)
             VALUES (?1, ?2, ?3, ?4)
             RETURNING id, date, quantite_k, quantite_mg, quantite_fe",
            params![&input.date, input.quantite_k, input.quantite_mg, input.quantite_fe],
            |r| Ok(ApportSelsMinerauxRecord {
                id: r.get(0)?, date: r.get(1)?, quantite_k: r.get(2)?,
                quantite_mg: r.get(3)?, quantite_fe: r.get(4)?,
            }),
        )?;
        enregistrer_operation(
            tx,
            &input.date,
            "apport de sels minéraux",
            Some(&format!(
                "Apport de sels minéraux (K={} g, Mg={} g, Fe={} g)",
                input.quantite_k, input.quantite_mg, input.quantite_fe
            )),
            Some(&format!(
                "K {} g / Mg {} g / Fe {} g",
                input.quantite_k, input.quantite_mg, input.quantite_fe
            )),
            Some(&format!("apport_sels:{}", created.id)),
        )?;
        Ok(created)
    })
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EnregistrerMesureEauInput {
    pub date: String,
    pub parametre: String,
    pub valeur: f64,
    pub type_test: String,
}

pub fn enregistrer_mesure_eau(
    conn: &Connection,
    input: EnregistrerMesureEauInput,
) -> AppResult<MesureEauEnrichie> {
    validate_iso_date(&input.date)?;
    validate_enum(&input.parametre, PARAMETRES_EAU, "Paramètre d'eau")?;
    validate_enum(&input.type_test, TYPES_TEST_EAU, "Type de test")?;
    if !input.valeur.is_finite() {
        return Err(AppError::validation("La valeur mesurée doit être un nombre fini."));
    }

    with_savepoint(conn, "sp_mesure_eau", |tx| {
        let created = tx.query_row(
            "INSERT INTO mesure_eau (date, parametre, valeur, type_test)
             VALUES (?1, ?2, ?3, ?4)
             RETURNING id, date, parametre, valeur, type_test",
            params![&input.date, &input.parametre, input.valeur, &input.type_test],
            |r| Ok(MesureEauRecord {
                id: r.get(0)?, date: r.get(1)?, parametre: r.get(2)?,
                valeur: r.get(3)?, type_test: r.get(4)?,
            }),
        )?;

        let cible = obtenir_cible_eau_par_parametre(tx, &input.parametre)?;
        let enrichie = enrichir_mesure_eau(created, cible);
        let unite = enrichie
            .cible
            .as_ref()
            .and_then(|c| c.unite.as_deref())
            .map(|u| format!(" {u}"))
            .unwrap_or_default();
        let conf = enrichie
            .conformite
            .as_deref()
            .map(|c| format!(" ({c})"))
            .unwrap_or_default();

        enregistrer_operation(
            tx,
            &input.date,
            "mesure d'eau",
            Some(&format!("Mesure {} ({})", input.parametre, input.type_test)),
            Some(&format!("{}{unite}{conf}", input.valeur)),
            Some(&format!("mesure_eau:{}", enrichie.mesure.id)),
        )?;

        Ok(enrichie)
    })
}
