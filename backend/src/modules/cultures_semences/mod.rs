use std::collections::{HashMap, HashSet};
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};

use crate::error::{is_fk_violation, is_unique_violation, AppError, AppResult};
use crate::modules::tracabilite::enregistrer_operation;
use crate::shared::ai::{url_extractor::extraire_texte_depuis_url, AIProvider};
use crate::shared::dates::{normaliser_cle, validate_iso_date};
use crate::shared::enums::{
    validate_enum, PlageDeMois, ORIGINES_LOT, TYPES_CONSOMMABLE, TYPES_EMPLACEMENT_ADAPTE,
    TYPES_SEMENCE, UNITES_QUANTITE_GRAINES, UNITES_RECOLTE,
};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CultureRecord {
    pub id: i64,
    pub nom: String,
    pub unite_recolte: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EmplacementAdapteRecord {
    pub id: i64,
    pub culture_id: i64,
    pub type_emplacement: String,
    pub preference: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VarieteRecord {
    pub id: i64,
    pub nom: String,
    pub culture_id: i64,
    pub periode_semis: Option<Vec<PlageDeMois>>,
    pub periode_recolte: Option<Vec<PlageDeMois>>,
    pub temperature_germination_min: Option<f64>,
    pub temperature_germination_max: Option<f64>,
    pub eclairage_germination: Option<bool>,
    pub duree_germination_min: Option<i64>,
    pub duree_germination_max: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AssociationSymbiotiqueRecord {
    pub id: i64,
    pub culture_a_id: i64,
    pub culture_b_id: i64,
    pub benefice: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FournisseurRecord {
    pub id: i64,
    pub nom: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LotGrainesRecord {
    pub id: i64,
    pub variete_id: i64,
    pub type_semence: String,
    pub origine: String,
    pub fournisseur_id: Option<i64>,
    pub reference_fournisseur: Option<String>,
    pub date_achat: Option<String>,
    pub plant_production_id: Option<i64>,
    pub date_recolte_graines: Option<String>,
    pub quantite_initiale: f64,
    pub unite: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConsommableSemisRecord {
    pub id: i64,
    #[serde(rename = "type")]
    pub type_conso: String,
    pub stock: i64,
    pub seuil_alerte: i64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CultureAvecEmplacements {
    #[serde(flatten)]
    pub culture: CultureRecord,
    pub emplacements_adaptes: Vec<EmplacementAdapteRecord>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AssociationSymbiotiqueEnrichie {
    #[serde(flatten)]
    pub assoc: AssociationSymbiotiqueRecord,
    pub culture_a_nom: String,
    pub culture_b_nom: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CultureDetail {
    #[serde(flatten)]
    pub culture: CultureRecord,
    pub emplacements_adaptes: Vec<EmplacementAdapteRecord>,
    pub varietes: Vec<VarieteRecord>,
    pub associations_symbiotiques: Vec<AssociationSymbiotiqueEnrichie>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VarieteEnrichie {
    #[serde(flatten)]
    pub variete: VarieteRecord,
    pub culture_nom: String,
    pub unite_recolte: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LotGrainesStock {
    #[serde(flatten)]
    pub lot: LotGrainesRecord,
    pub variete_nom: String,
    pub culture_id: i64,
    pub culture_nom: String,
    pub fournisseur_nom: Option<String>,
    pub total_graines_semees: i64,
    pub stock_restant: f64,
    pub taux_germination: Option<f64>,
    pub indicatif: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ConsommableStock {
    pub id: i64,
    #[serde(rename = "type")]
    pub type_conso: String,
    pub stock: i64,
    pub seuil_alerte: i64,
    pub reapprovisionnement: bool,
    pub derive: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StocksSynthese {
    pub lots_graines: Vec<LotGrainesStock>,
    pub consommables: Vec<ConsommableStock>,
}

// ============================================================================
// Row mappers
// ============================================================================

fn map_culture(r: &rusqlite::Row<'_>) -> rusqlite::Result<CultureRecord> {
    Ok(CultureRecord {
        id: r.get("id")?,
        nom: r.get("nom")?,
        unite_recolte: r.get("unite_recolte")?,
    })
}

fn map_emp_adapte(r: &rusqlite::Row<'_>) -> rusqlite::Result<EmplacementAdapteRecord> {
    Ok(EmplacementAdapteRecord {
        id: r.get("id")?,
        culture_id: r.get("culture_id")?,
        type_emplacement: r.get("type_emplacement")?,
        preference: r.get("preference")?,
    })
}

fn map_variete(r: &rusqlite::Row<'_>) -> rusqlite::Result<VarieteRecord> {
    let ps_str: Option<String> = r.get("periode_semis")?;
    let pr_str: Option<String> = r.get("periode_recolte")?;
    Ok(VarieteRecord {
        id: r.get("id")?,
        nom: r.get("nom")?,
        culture_id: r.get("culture_id")?,
        periode_semis: ps_str.and_then(|s| serde_json::from_str(&s).ok()),
        periode_recolte: pr_str.and_then(|s| serde_json::from_str(&s).ok()),
        temperature_germination_min: r.get("temperature_germination_min")?,
        temperature_germination_max: r.get("temperature_germination_max")?,
        eclairage_germination: r.get("eclairage_germination")?,
        duree_germination_min: r.get("duree_germination_min")?,
        duree_germination_max: r.get("duree_germination_max")?,
    })
}

fn map_assoc(r: &rusqlite::Row<'_>) -> rusqlite::Result<AssociationSymbiotiqueRecord> {
    Ok(AssociationSymbiotiqueRecord {
        id: r.get("id")?,
        culture_a_id: r.get("culture_a_id")?,
        culture_b_id: r.get("culture_b_id")?,
        benefice: r.get("benefice")?,
    })
}

fn map_fournisseur(r: &rusqlite::Row<'_>) -> rusqlite::Result<FournisseurRecord> {
    Ok(FournisseurRecord {
        id: r.get("id")?,
        nom: r.get("nom")?,
    })
}

fn map_lot(r: &rusqlite::Row<'_>) -> rusqlite::Result<LotGrainesRecord> {
    Ok(LotGrainesRecord {
        id: r.get("id")?,
        variete_id: r.get("variete_id")?,
        type_semence: r.get("type_semence")?,
        origine: r.get("origine")?,
        fournisseur_id: r.get("fournisseur_id")?,
        reference_fournisseur: r.get("reference_fournisseur")?,
        date_achat: r.get("date_achat")?,
        plant_production_id: r.get("plant_production_id")?,
        date_recolte_graines: r.get("date_recolte_graines")?,
        quantite_initiale: r.get("quantite_initiale")?,
        unite: r.get("unite")?,
    })
}

fn map_consommable(r: &rusqlite::Row<'_>) -> rusqlite::Result<ConsommableSemisRecord> {
    Ok(ConsommableSemisRecord {
        id: r.get("id")?,
        type_conso: r.get("type")?,
        stock: r.get("stock")?,
        seuil_alerte: r.get("seuil_alerte")?,
    })
}

fn round3(v: f64) -> f64 {
    (v * 1000.0).round() / 1000.0
}

fn round2(v: f64) -> f64 {
    (v * 100.0).round() / 100.0
}

fn is_etat_germe(etat: &str) -> bool {
    matches!(
        etat,
        "germé" | "en croissance" | "récoltable" | "en production de graines"
    )
}

pub fn compter_plateaux_disponibles(conn: &Connection) -> AppResult<i64> {
    let total: i64 = conn.query_row("SELECT COUNT(*) FROM plateau_semis", [], |r| r.get(0))?;
    if total == 0 {
        return Ok(0);
    }
    let occupes: i64 = conn.query_row(
        "SELECT COUNT(DISTINCT e.plateau_id)
         FROM plant p
         INNER JOIN emplacement e ON p.emplacement_id = e.id
         WHERE e.type = 'alvéole' AND p.etat != 'arraché' AND e.plateau_id IS NOT NULL",
        [],
        |r| r.get(0),
    )?;
    Ok((total - occupes).max(0))
}

// ============================================================================
// F-CS-01 — Cultures
// ============================================================================

pub fn lister_cultures(conn: &Connection, recherche: Option<&str>) -> AppResult<Vec<CultureAvecEmplacements>> {
    let cultures = if let Some(r) = recherche.map(str::trim).filter(|s| !s.is_empty()) {
        let motif = format!("%{}%", r.to_lowercase());
        let mut stmt = conn.prepare(
            "SELECT id, nom, unite_recolte FROM culture WHERE LOWER(nom) LIKE ?1 ORDER BY nom ASC",
        )?;
        stmt.query_map(params![motif], map_culture)?
            .collect::<Result<Vec<_>, _>>()?
    } else {
        let mut stmt = conn.prepare("SELECT id, nom, unite_recolte FROM culture ORDER BY nom ASC")?;
        stmt.query_map([], map_culture)?
            .collect::<Result<Vec<_>, _>>()?
    };

    let mut stmt_emp = conn.prepare(
        "SELECT id, culture_id, type_emplacement, preference
         FROM emplacement_adapte ORDER BY preference ASC, id ASC",
    )?;
    let all_emps = stmt_emp
        .query_map([], map_emp_adapte)?
        .collect::<Result<Vec<_>, _>>()?;

    let mut by_cult: HashMap<i64, Vec<EmplacementAdapteRecord>> = HashMap::new();
    for e in all_emps {
        by_cult.entry(e.culture_id).or_default().push(e);
    }

    Ok(cultures
        .into_iter()
        .map(|c| {
            let emps = by_cult.remove(&c.id).unwrap_or_default();
            CultureAvecEmplacements {
                culture: c,
                emplacements_adaptes: emps,
            }
        })
        .collect())
}

pub fn obtenir_culture(conn: &Connection, id: i64) -> AppResult<CultureDetail> {
    let cult = conn
        .query_row(
            "SELECT id, nom, unite_recolte FROM culture WHERE id = ?1",
            params![id],
            map_culture,
        )
        .optional()?
        .ok_or_else(|| AppError::not_found(format!("Culture introuvable (id={id}).")))?;

    let emplacements_adaptes = lister_emplacements_adaptes(conn, id)?;
    let mut stmt_v = conn.prepare(
        "SELECT id, nom, culture_id, periode_semis, periode_recolte,
                temperature_germination_min, temperature_germination_max,
                eclairage_germination, duree_germination_min, duree_germination_max
         FROM variete WHERE culture_id = ?1 ORDER BY nom ASC",
    )?;
    let varietes = stmt_v
        .query_map(params![id], map_variete)?
        .collect::<Result<Vec<_>, _>>()?;

    let associations_symbiotiques = lister_associations_symbiotiques(conn, Some(id))?;

    Ok(CultureDetail {
        culture: cult,
        emplacements_adaptes,
        varietes,
        associations_symbiotiques,
    })
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreerCultureInput {
    pub nom: String,
    pub unite_recolte: String,
}

pub fn creer_culture(conn: &Connection, input: CreerCultureInput) -> AppResult<CultureRecord> {
    let nom = input.nom.trim();
    if nom.is_empty() {
        return Err(AppError::validation("Le nom de la culture est obligatoire."));
    }
    validate_enum(&input.unite_recolte, UNITES_RECOLTE, "Unité de récolte")?;
    conn.query_row(
        "INSERT INTO culture (nom, unite_recolte) VALUES (?1, ?2) RETURNING id, nom, unite_recolte",
        params![nom, input.unite_recolte],
        map_culture,
    )
    .map_err(|e| {
        if is_unique_violation(&e) {
            AppError::conflict(format!("Une culture nommée « {nom} » existe déjà."))
        } else {
            AppError::from(e)
        }
    })
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ModifierCultureInput {
    pub nom: Option<String>,
    pub unite_recolte: Option<String>,
}

pub fn modifier_culture(
    conn: &Connection,
    id: i64,
    input: ModifierCultureInput,
) -> AppResult<CultureRecord> {
    if input.nom.is_none() && input.unite_recolte.is_none() {
        return Err(AppError::validation(
            "Au moins un champ doit être fourni pour modifier la culture.",
        ));
    }
    let existante = conn
        .query_row("SELECT id, nom, unite_recolte FROM culture WHERE id = ?1", params![id], map_culture)
        .optional()?
        .ok_or_else(|| AppError::not_found(format!("Culture introuvable (id={id}).")))?;

    let next_nom = match input.nom {
        Some(n) => {
            let t = n.trim().to_string();
            if t.is_empty() {
                return Err(AppError::validation("Le nom de la culture ne peut pas être vide."));
            }
            t
        }
        None => existante.nom,
    };
    let next_unite = match input.unite_recolte {
        Some(u) => {
            validate_enum(&u, UNITES_RECOLTE, "Unité de récolte")?;
            u
        }
        None => existante.unite_recolte,
    };

    conn.query_row(
        "UPDATE culture SET nom = ?1, unite_recolte = ?2 WHERE id = ?3 RETURNING id, nom, unite_recolte",
        params![next_nom, next_unite, id],
        map_culture,
    )
    .map_err(|e| {
        if is_unique_violation(&e) {
            AppError::conflict(format!("Une culture nommée « {next_nom} » existe déjà."))
        } else {
            AppError::from(e)
        }
    })
}

pub fn supprimer_culture(conn: &Connection, id: i64) -> AppResult<CultureRecord> {
    let existante = conn
        .query_row("SELECT id, nom, unite_recolte FROM culture WHERE id = ?1", params![id], map_culture)
        .optional()?
        .ok_or_else(|| AppError::not_found(format!("Culture introuvable (id={id}).")))?;

    conn.execute("DELETE FROM culture WHERE id = ?1", params![id])
        .map_err(|e| {
            if is_fk_violation(&e) {
                AppError::conflict(format!(
                    "Impossible de supprimer la culture « {} » car elle est encore référencée par au moins une variété.",
                    existante.nom
                ))
            } else {
                AppError::from(e)
            }
        })?;
    Ok(existante)
}

// ============================================================================
// F-CS-02 — Emplacements adaptés
// ============================================================================

pub fn lister_emplacements_adaptes(
    conn: &Connection,
    culture_id: i64,
) -> AppResult<Vec<EmplacementAdapteRecord>> {
    let exists: Option<i64> = conn
        .query_row("SELECT id FROM culture WHERE id = ?1", params![culture_id], |r| r.get(0))
        .optional()?;
    if exists.is_none() {
        return Err(AppError::not_found(format!("Culture introuvable (id={culture_id}).")));
    }

    let mut stmt = conn.prepare(
        "SELECT id, culture_id, type_emplacement, preference
         FROM emplacement_adapte WHERE culture_id = ?1 ORDER BY preference ASC, id ASC",
    )?;
    Ok(stmt
        .query_map(params![culture_id], map_emp_adapte)?
        .collect::<Result<Vec<_>, _>>()?)
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreerEmplacementAdapteInput {
    pub culture_id: Option<i64>,
    pub type_emplacement: String,
    pub preference: i64,
}

pub fn creer_emplacement_adapte(
    conn: &Connection,
    culture_id: i64,
    type_emplacement: &str,
    preference: i64,
) -> AppResult<EmplacementAdapteRecord> {
    if !TYPES_EMPLACEMENT_ADAPTE.contains(&type_emplacement) {
        return Err(AppError::validation(
            "Type d'emplacement adapté invalide : seuls « godet », « seau » et « zone de bac » sont autorisés (alvéole interdite).",
        ));
    }
    if preference < 1 {
        return Err(AppError::validation(
            "La préférence doit être un entier supérieur ou égal à 1.",
        ));
    }
    let exists: Option<i64> = conn
        .query_row("SELECT id FROM culture WHERE id = ?1", params![culture_id], |r| r.get(0))
        .optional()?;
    if exists.is_none() {
        return Err(AppError::not_found(format!("Culture introuvable (id={culture_id}).")));
    }

    conn.query_row(
        "INSERT INTO emplacement_adapte (culture_id, type_emplacement, preference)
         VALUES (?1, ?2, ?3) RETURNING id, culture_id, type_emplacement, preference",
        params![culture_id, type_emplacement, preference],
        map_emp_adapte,
    )
    .map_err(|e| {
        if is_unique_violation(&e) {
            AppError::conflict(
                "Un emplacement adapté avec ce type ou cet ordre de préférence existe déjà pour cette culture.",
            )
        } else {
            AppError::from(e)
        }
    })
}

pub fn modifier_emplacement_adapte(
    conn: &Connection,
    id: i64,
    type_emplacement: Option<String>,
    preference: Option<i64>,
) -> AppResult<EmplacementAdapteRecord> {
    if type_emplacement.is_none() && preference.is_none() {
        return Err(AppError::validation(
            "Au moins un champ doit être fourni pour modifier l'emplacement adapté.",
        ));
    }
    let existant = conn
        .query_row(
            "SELECT id, culture_id, type_emplacement, preference FROM emplacement_adapte WHERE id = ?1",
            params![id],
            map_emp_adapte,
        )
        .optional()?
        .ok_or_else(|| AppError::not_found(format!("Emplacement adapté introuvable (id={id}).")))?;

    let next_type = match type_emplacement {
        Some(t) => {
            if !TYPES_EMPLACEMENT_ADAPTE.contains(&t.as_str()) {
                return Err(AppError::validation(
                    "Type d'emplacement adapté invalide : seuls « godet », « seau » et « zone de bac » sont autorisés (alvéole interdite).",
                ));
            }
            t
        }
        None => existant.type_emplacement,
    };
    let next_pref = match preference {
        Some(p) => {
            if p < 1 {
                return Err(AppError::validation(
                    "La préférence doit être un entier supérieur ou égal à 1.",
                ));
            }
            p
        }
        None => existant.preference,
    };

    conn.query_row(
        "UPDATE emplacement_adapte SET type_emplacement = ?1, preference = ?2 WHERE id = ?3
         RETURNING id, culture_id, type_emplacement, preference",
        params![next_type, next_pref, id],
        map_emp_adapte,
    )
    .map_err(|e| {
        if is_unique_violation(&e) {
            AppError::conflict(
                "Un emplacement adapté avec ce type ou cet ordre de préférence existe déjà pour cette culture.",
            )
        } else {
            AppError::from(e)
        }
    })
}

pub fn supprimer_emplacement_adapte(conn: &Connection, id: i64) -> AppResult<EmplacementAdapteRecord> {
    let existant = conn
        .query_row(
            "SELECT id, culture_id, type_emplacement, preference FROM emplacement_adapte WHERE id = ?1",
            params![id],
            map_emp_adapte,
        )
        .optional()?
        .ok_or_else(|| AppError::not_found(format!("Emplacement adapté introuvable (id={id}).")))?;

    conn.execute("DELETE FROM emplacement_adapte WHERE id = ?1", params![id])?;
    Ok(existant)
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EmplacementAdapteItemInput {
    pub type_emplacement: String,
    pub preference: i64,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RemplacerEmplacementsAdaptesInput {
    pub emplacements: Vec<EmplacementAdapteItemInput>,
}

pub fn remplacer_emplacements_adaptes(
    conn: &mut Connection,
    culture_id: i64,
    input: RemplacerEmplacementsAdaptesInput,
) -> AppResult<Vec<EmplacementAdapteRecord>> {
    let mut types = HashSet::new();
    let mut prefs = HashSet::new();
    for item in &input.emplacements {
        if !TYPES_EMPLACEMENT_ADAPTE.contains(&item.type_emplacement.as_str()) {
            return Err(AppError::validation(
                "Type d'emplacement adapté invalide : seuls « godet », « seau » et « zone de bac » sont autorisés (alvéole interdite).",
            ));
        }
        if item.preference < 1 {
            return Err(AppError::validation(
                "La préférence doit être un entier supérieur ou égal à 1.",
            ));
        }
        if !types.insert(item.type_emplacement.as_str()) {
            return Err(AppError::validation(format!(
                "Type d'emplacement en doublon : {}.",
                item.type_emplacement
            )));
        }
        if !prefs.insert(item.preference) {
            return Err(AppError::validation(format!(
                "Ordre de préférence en doublon : {}.",
                item.preference
            )));
        }
    }

    let tx = conn.transaction()?;
    let exists: Option<i64> = tx
        .query_row("SELECT id FROM culture WHERE id = ?1", params![culture_id], |r| r.get(0))
        .optional()?;
    if exists.is_none() {
        return Err(AppError::not_found(format!("Culture introuvable (id={culture_id}).")));
    }

    tx.execute("DELETE FROM emplacement_adapte WHERE culture_id = ?1", params![culture_id])?;
    let mut created = Vec::new();
    for item in &input.emplacements {
        let row = tx.query_row(
            "INSERT INTO emplacement_adapte (culture_id, type_emplacement, preference)
             VALUES (?1, ?2, ?3) RETURNING id, culture_id, type_emplacement, preference",
            params![culture_id, item.type_emplacement, item.preference],
            map_emp_adapte,
        )?;
        created.push(row);
    }
    tx.commit()?;
    created.sort_by_key(|a| a.preference);
    Ok(created)
}

// ============================================================================
// F-CS-03 — Variétés
// ============================================================================

pub fn lister_varietes(
    conn: &Connection,
    culture_id: Option<i64>,
    recherche: Option<&str>,
) -> AppResult<Vec<VarieteEnrichie>> {
    let mut clauses = Vec::new();
    let mut values: Vec<rusqlite::types::Value> = Vec::new();

    if let Some(cid) = culture_id {
        clauses.push("v.culture_id = ?".to_string());
        values.push(cid.into());
    }
    if let Some(r) = recherche.map(str::trim).filter(|s| !s.is_empty()) {
        let motif = format!("%{}%", r.to_lowercase());
        clauses.push("(LOWER(v.nom) LIKE ? OR LOWER(c.nom) LIKE ?)".to_string());
        values.push(motif.clone().into());
        values.push(motif.into());
    }

    let where_sql = if clauses.is_empty() {
        String::new()
    } else {
        format!("WHERE {}", clauses.join(" AND "))
    };
    let sql = format!(
        "SELECT v.id, v.nom, v.culture_id, v.periode_semis, v.periode_recolte,
                v.temperature_germination_min, v.temperature_germination_max,
                v.eclairage_germination, v.duree_germination_min, v.duree_germination_max,
                c.nom AS culture_nom, c.unite_recolte
         FROM variete v
         INNER JOIN culture c ON v.culture_id = c.id
         {where_sql}
         ORDER BY c.nom ASC, v.nom ASC"
    );
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt
        .query_map(rusqlite::params_from_iter(values.iter()), |r| {
            Ok(VarieteEnrichie {
                variete: map_variete(r)?,
                culture_nom: r.get("culture_nom")?,
                unite_recolte: r.get("unite_recolte")?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

pub fn obtenir_variete(conn: &Connection, id: i64) -> AppResult<VarieteEnrichie> {
    conn.query_row(
        "SELECT v.id, v.nom, v.culture_id, v.periode_semis, v.periode_recolte,
                v.temperature_germination_min, v.temperature_germination_max,
                v.eclairage_germination, v.duree_germination_min, v.duree_germination_max,
                c.nom AS culture_nom, c.unite_recolte
         FROM variete v
         INNER JOIN culture c ON v.culture_id = c.id
         WHERE v.id = ?1",
        params![id],
        |r| {
            Ok(VarieteEnrichie {
                variete: map_variete(r)?,
                culture_nom: r.get("culture_nom")?,
                unite_recolte: r.get("unite_recolte")?,
            })
        },
    )
    .optional()?
    .ok_or_else(|| AppError::not_found(format!("Variété introuvable (id={id}).")))
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreerVarieteInput {
    pub nom: String,
    pub culture_id: i64,
    pub periode_semis: Option<Vec<PlageDeMois>>,
    pub periode_recolte: Option<Vec<PlageDeMois>>,
    pub temperature_germination_min: Option<f64>,
    pub temperature_germination_max: Option<f64>,
    pub eclairage_germination: Option<bool>,
    pub duree_germination_min: Option<i64>,
    pub duree_germination_max: Option<i64>,
}

fn valider_bornes_variete(
    t_min: Option<f64>,
    t_max: Option<f64>,
    d_min: Option<i64>,
    d_max: Option<i64>,
    ps: &Option<Vec<PlageDeMois>>,
    pr: &Option<Vec<PlageDeMois>>,
) -> AppResult<()> {
    if let Some(list) = ps {
        for p in list {
            p.validate()?;
        }
    }
    if let Some(list) = pr {
        for p in list {
            p.validate()?;
        }
    }
    if let Some(t) = t_min {
        if !(-20.0..=60.0).contains(&t) {
            return Err(AppError::validation("temperatureGerminationMin doit être comprise entre -20 et 60."));
        }
    }
    if let Some(t) = t_max {
        if !(-20.0..=60.0).contains(&t) {
            return Err(AppError::validation("temperatureGerminationMax doit être comprise entre -20 et 60."));
        }
    }
    if let (Some(a), Some(b)) = (t_min, t_max) {
        if a > b {
            return Err(AppError::validation(
                "temperatureGerminationMin doit être inférieure ou égale à temperatureGerminationMax.",
            ));
        }
    }
    if let Some(d) = d_min {
        if d < 0 {
            return Err(AppError::validation("dureeGerminationMin doit être positive ou nulle."));
        }
    }
    if let Some(d) = d_max {
        if d < 0 {
            return Err(AppError::validation("dureeGerminationMax doit être positive ou nulle."));
        }
    }
    if let (Some(a), Some(b)) = (d_min, d_max) {
        if a > b {
            return Err(AppError::validation(
                "dureeGerminationMin doit être inférieure ou égale à dureeGerminationMax.",
            ));
        }
    }
    Ok(())
}

pub fn creer_variete(conn: &Connection, input: CreerVarieteInput) -> AppResult<VarieteRecord> {
    let nom = input.nom.trim();
    if nom.is_empty() {
        return Err(AppError::validation("Le nom de la variété est obligatoire."));
    }
    if input.culture_id <= 0 {
        return Err(AppError::validation("cultureId doit être un entier positif."));
    }
    valider_bornes_variete(
        input.temperature_germination_min,
        input.temperature_germination_max,
        input.duree_germination_min,
        input.duree_germination_max,
        &input.periode_semis,
        &input.periode_recolte,
    )?;

    let exists: Option<i64> = conn
        .query_row("SELECT id FROM culture WHERE id = ?1", params![input.culture_id], |r| r.get(0))
        .optional()?;
    if exists.is_none() {
        return Err(AppError::not_found(format!("Culture introuvable (id={}).", input.culture_id)));
    }

    let ps_json = input.periode_semis.as_ref().map(|v| serde_json::to_string(v).unwrap());
    let pr_json = input.periode_recolte.as_ref().map(|v| serde_json::to_string(v).unwrap());

    conn.query_row(
        "INSERT INTO variete
         (nom, culture_id, periode_semis, periode_recolte, temperature_germination_min,
          temperature_germination_max, eclairage_germination, duree_germination_min, duree_germination_max)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
         RETURNING id, nom, culture_id, periode_semis, periode_recolte,
                   temperature_germination_min, temperature_germination_max,
                   eclairage_germination, duree_germination_min, duree_germination_max",
        params![
            nom,
            input.culture_id,
            ps_json,
            pr_json,
            input.temperature_germination_min,
            input.temperature_germination_max,
            input.eclairage_germination,
            input.duree_germination_min,
            input.duree_germination_max,
        ],
        map_variete,
    )
    .map_err(|e| {
        if is_unique_violation(&e) {
            AppError::conflict(format!("La variété « {nom} » existe déjà pour cette culture."))
        } else {
            AppError::from(e)
        }
    })
}

pub fn modifier_variete(
    conn: &Connection,
    id: i64,
    body: &serde_json::Value,
) -> AppResult<VarieteRecord> {
    let obj = body
        .as_object()
        .ok_or_else(|| AppError::validation("Objet JSON attendu."))?;
    if obj.is_empty() {
        return Err(AppError::validation(
            "Au moins un champ doit être fourni pour modifier la variété.",
        ));
    }

    let existante = conn
        .query_row(
            "SELECT id, nom, culture_id, periode_semis, periode_recolte,
                    temperature_germination_min, temperature_germination_max,
                    eclairage_germination, duree_germination_min, duree_germination_max
             FROM variete WHERE id = ?1",
            params![id],
            map_variete,
        )
        .optional()?
        .ok_or_else(|| AppError::not_found(format!("Variété introuvable (id={id}).")))?;

    let next_nom = if let Some(v) = obj.get("nom") {
        let s = v.as_str().ok_or_else(|| AppError::validation("nom doit être une chaîne."))?.trim();
        if s.is_empty() {
            return Err(AppError::validation("Le nom de la variété ne peut pas être vide."));
        }
        s.to_string()
    } else {
        existante.nom
    };

    let next_culture_id = if let Some(v) = obj.get("cultureId") {
        let cid = v.as_i64().ok_or_else(|| AppError::validation("cultureId invalide."))?;
        if cid <= 0 {
            return Err(AppError::validation("cultureId doit être positif."));
        }
        if cid != existante.culture_id {
            let exists: Option<i64> = conn
                .query_row("SELECT id FROM culture WHERE id = ?1", params![cid], |r| r.get(0))
                .optional()?;
            if exists.is_none() {
                return Err(AppError::not_found(format!("Culture introuvable (id={cid}).")));
            }
        }
        cid
    } else {
        existante.culture_id
    };

    let next_ps: Option<Vec<PlageDeMois>> = if let Some(v) = obj.get("periodeSemis") {
        if v.is_null() { None } else { Some(serde_json::from_value(v.clone())?) }
    } else {
        existante.periode_semis
    };
    let next_pr: Option<Vec<PlageDeMois>> = if let Some(v) = obj.get("periodeRecolte") {
        if v.is_null() { None } else { Some(serde_json::from_value(v.clone())?) }
    } else {
        existante.periode_recolte
    };
    let next_tmin = if let Some(v) = obj.get("temperatureGerminationMin") {
        if v.is_null() { None } else { Some(v.as_f64().ok_or_else(|| AppError::validation("temperatureGerminationMin invalide."))?) }
    } else {
        existante.temperature_germination_min
    };
    let next_tmax = if let Some(v) = obj.get("temperatureGerminationMax") {
        if v.is_null() { None } else { Some(v.as_f64().ok_or_else(|| AppError::validation("temperatureGerminationMax invalide."))?) }
    } else {
        existante.temperature_germination_max
    };
    let next_ecl = if let Some(v) = obj.get("eclairageGermination") {
        if v.is_null() { None } else { Some(v.as_bool().ok_or_else(|| AppError::validation("eclairageGermination invalide."))?) }
    } else {
        existante.eclairage_germination
    };
    let next_dmin = if let Some(v) = obj.get("dureeGerminationMin") {
        if v.is_null() { None } else { Some(v.as_i64().ok_or_else(|| AppError::validation("dureeGerminationMin invalide."))?) }
    } else {
        existante.duree_germination_min
    };
    let next_dmax = if let Some(v) = obj.get("dureeGerminationMax") {
        if v.is_null() { None } else { Some(v.as_i64().ok_or_else(|| AppError::validation("dureeGerminationMax invalide."))?) }
    } else {
        existante.duree_germination_max
    };

    valider_bornes_variete(next_tmin, next_tmax, next_dmin, next_dmax, &next_ps, &next_pr)?;

    let ps_json = next_ps.as_ref().map(|v| serde_json::to_string(v).unwrap());
    let pr_json = next_pr.as_ref().map(|v| serde_json::to_string(v).unwrap());

    conn.query_row(
        "UPDATE variete
         SET nom = ?1, culture_id = ?2, periode_semis = ?3, periode_recolte = ?4,
             temperature_germination_min = ?5, temperature_germination_max = ?6,
             eclairage_germination = ?7, duree_germination_min = ?8, duree_germination_max = ?9
         WHERE id = ?10
         RETURNING id, nom, culture_id, periode_semis, periode_recolte,
                   temperature_germination_min, temperature_germination_max,
                   eclairage_germination, duree_germination_min, duree_germination_max",
        params![next_nom, next_culture_id, ps_json, pr_json, next_tmin, next_tmax, next_ecl, next_dmin, next_dmax, id],
        map_variete,
    )
    .map_err(|e| {
        if is_unique_violation(&e) {
            AppError::conflict(format!("La variété « {next_nom} » existe déjà pour cette culture."))
        } else {
            AppError::from(e)
        }
    })
}

pub fn supprimer_variete(conn: &Connection, id: i64) -> AppResult<VarieteRecord> {
    let existante = conn
        .query_row(
            "SELECT id, nom, culture_id, periode_semis, periode_recolte,
                    temperature_germination_min, temperature_germination_max,
                    eclairage_germination, duree_germination_min, duree_germination_max
             FROM variete WHERE id = ?1",
            params![id],
            map_variete,
        )
        .optional()?
        .ok_or_else(|| AppError::not_found(format!("Variété introuvable (id={id}).")))?;

    conn.execute("DELETE FROM variete WHERE id = ?1", params![id])
        .map_err(|e| {
            if is_fk_violation(&e) {
                AppError::conflict(format!(
                    "Impossible de supprimer la variété « {} » car elle est encore utilisée (lots, plants, plans ou gaspillages).",
                    existante.nom
                ))
            } else {
                AppError::from(e)
            }
        })?;
    Ok(existante)
}

// ============================================================================
// F-CS-04 — Associations symbiotiques
// ============================================================================

pub fn lister_associations_symbiotiques(
    conn: &Connection,
    culture_id: Option<i64>,
) -> AppResult<Vec<AssociationSymbiotiqueEnrichie>> {
    let assocs = if let Some(cid) = culture_id {
        let mut stmt = conn.prepare(
            "SELECT id, culture_a_id, culture_b_id, benefice
             FROM association_symbiotique
             WHERE culture_a_id = ?1 OR culture_b_id = ?1
             ORDER BY id ASC",
        )?;
        stmt.query_map(params![cid], map_assoc)?
            .collect::<Result<Vec<_>, _>>()?
    } else {
        let mut stmt = conn.prepare(
            "SELECT id, culture_a_id, culture_b_id, benefice
             FROM association_symbiotique ORDER BY id ASC",
        )?;
        stmt.query_map([], map_assoc)?
            .collect::<Result<Vec<_>, _>>()?
    };

    let mut stmt_c = conn.prepare("SELECT id, nom FROM culture")?;
    let nom_par_culture: HashMap<i64, String> = stmt_c
        .query_map([], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, String>(1)?)))?
        .collect::<Result<HashMap<_, _>, _>>()?;

    Ok(assocs
        .into_iter()
        .map(|a| {
            let ca = nom_par_culture.get(&a.culture_a_id).cloned().unwrap_or_default();
            let cb = nom_par_culture.get(&a.culture_b_id).cloned().unwrap_or_default();
            AssociationSymbiotiqueEnrichie {
                assoc: a,
                culture_a_nom: ca,
                culture_b_nom: cb,
            }
        })
        .collect())
}

pub fn obtenir_association_symbiotique(
    conn: &Connection,
    id: i64,
) -> AppResult<AssociationSymbiotiqueEnrichie> {
    let a = conn
        .query_row(
            "SELECT id, culture_a_id, culture_b_id, benefice FROM association_symbiotique WHERE id = ?1",
            params![id],
            map_assoc,
        )
        .optional()?
        .ok_or_else(|| AppError::not_found(format!("Association symbiotique introuvable (id={id}).")))?;

    let ca: String = conn
        .query_row("SELECT nom FROM culture WHERE id = ?1", params![a.culture_a_id], |r| r.get(0))
        .optional()?
        .unwrap_or_default();
    let cb: String = conn
        .query_row("SELECT nom FROM culture WHERE id = ?1", params![a.culture_b_id], |r| r.get(0))
        .optional()?
        .unwrap_or_default();

    Ok(AssociationSymbiotiqueEnrichie {
        assoc: a,
        culture_a_nom: ca,
        culture_b_nom: cb,
    })
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreerAssociationInput {
    pub culture_a_id: i64,
    pub culture_b_id: i64,
    pub benefice: Option<String>,
}

pub fn creer_association_symbiotique(
    conn: &Connection,
    input: CreerAssociationInput,
) -> AppResult<AssociationSymbiotiqueRecord> {
    if input.culture_a_id <= 0 || input.culture_b_id <= 0 {
        return Err(AppError::validation("cultureAId et cultureBId doivent être des entiers positifs."));
    }
    if input.culture_a_id == input.culture_b_id {
        return Err(AppError::validation(
            "Une association symbiotique doit relier deux cultures différentes (cultureAId !== cultureBId).",
        ));
    }
    if conn
        .query_row("SELECT id FROM culture WHERE id = ?1", params![input.culture_a_id], |r| r.get::<_, i64>(0))
        .optional()?
        .is_none()
    {
        return Err(AppError::not_found(format!("Culture A introuvable (id={}).", input.culture_a_id)));
    }
    if conn
        .query_row("SELECT id FROM culture WHERE id = ?1", params![input.culture_b_id], |r| r.get::<_, i64>(0))
        .optional()?
        .is_none()
    {
        return Err(AppError::not_found(format!("Culture B introuvable (id={}).", input.culture_b_id)));
    }

    let benefice = input.benefice.as_deref().map(str::trim).filter(|s| !s.is_empty());
    conn.query_row(
        "INSERT INTO association_symbiotique (culture_a_id, culture_b_id, benefice)
         VALUES (?1, ?2, ?3) RETURNING id, culture_a_id, culture_b_id, benefice",
        params![input.culture_a_id, input.culture_b_id, benefice],
        map_assoc,
    )
    .map_err(|e| {
        if is_unique_violation(&e) {
            AppError::conflict("Cette association symbiotique entre ces deux cultures existe déjà.")
        } else {
            AppError::from(e)
        }
    })
}

pub fn modifier_association_symbiotique(
    conn: &Connection,
    id: i64,
    body: &serde_json::Value,
) -> AppResult<AssociationSymbiotiqueRecord> {
    let obj = body.as_object().ok_or_else(|| AppError::validation("Objet JSON attendu."))?;
    if !obj.contains_key("cultureAId") && !obj.contains_key("cultureBId") && !obj.contains_key("benefice") {
        return Err(AppError::validation(
            "Au moins un champ doit être fourni pour modifier l'association symbiotique.",
        ));
    }
    let existante = conn
        .query_row(
            "SELECT id, culture_a_id, culture_b_id, benefice FROM association_symbiotique WHERE id = ?1",
            params![id],
            map_assoc,
        )
        .optional()?
        .ok_or_else(|| AppError::not_found(format!("Association symbiotique introuvable (id={id}).")))?;

    let next_a = if let Some(v) = obj.get("cultureAId") {
        let ca = v.as_i64().ok_or_else(|| AppError::validation("cultureAId invalide."))?;
        if conn.query_row("SELECT id FROM culture WHERE id = ?1", params![ca], |r| r.get::<_, i64>(0)).optional()?.is_none() {
            return Err(AppError::not_found(format!("Culture A introuvable (id={ca}).")));
        }
        ca
    } else {
        existante.culture_a_id
    };
    let next_b = if let Some(v) = obj.get("cultureBId") {
        let cb = v.as_i64().ok_or_else(|| AppError::validation("cultureBId invalide."))?;
        if conn.query_row("SELECT id FROM culture WHERE id = ?1", params![cb], |r| r.get::<_, i64>(0)).optional()?.is_none() {
            return Err(AppError::not_found(format!("Culture B introuvable (id={cb}).")));
        }
        cb
    } else {
        existante.culture_b_id
    };
    if next_a == next_b {
        return Err(AppError::validation(
            "Une association symbiotique doit relier deux cultures différentes (cultureAId !== cultureBId).",
        ));
    }
    let next_benefice = if let Some(v) = obj.get("benefice") {
        if v.is_null() {
            None
        } else {
            v.as_str().map(|s| s.trim().to_string()).filter(|s| !s.is_empty())
        }
    } else {
        existante.benefice
    };

    conn.query_row(
        "UPDATE association_symbiotique SET culture_a_id = ?1, culture_b_id = ?2, benefice = ?3
         WHERE id = ?4 RETURNING id, culture_a_id, culture_b_id, benefice",
        params![next_a, next_b, next_benefice, id],
        map_assoc,
    )
    .map_err(|e| {
        if is_unique_violation(&e) {
            AppError::conflict("Cette association symbiotique entre ces deux cultures existe déjà.")
        } else {
            AppError::from(e)
        }
    })
}

pub fn supprimer_association_symbiotique(
    conn: &Connection,
    id: i64,
) -> AppResult<AssociationSymbiotiqueRecord> {
    let existante = conn
        .query_row(
            "SELECT id, culture_a_id, culture_b_id, benefice FROM association_symbiotique WHERE id = ?1",
            params![id],
            map_assoc,
        )
        .optional()?
        .ok_or_else(|| AppError::not_found(format!("Association symbiotique introuvable (id={id}).")))?;

    conn.execute("DELETE FROM association_symbiotique WHERE id = ?1", params![id])?;
    Ok(existante)
}

// ============================================================================
// F-CS-05 — Fournisseurs
// ============================================================================

pub fn lister_fournisseurs(conn: &Connection, recherche: Option<&str>) -> AppResult<Vec<FournisseurRecord>> {
    if let Some(r) = recherche.map(str::trim).filter(|s| !s.is_empty()) {
        let motif = format!("%{}%", r.to_lowercase());
        let mut stmt = conn.prepare("SELECT id, nom FROM fournisseur WHERE LOWER(nom) LIKE ?1 ORDER BY nom ASC")?;
        Ok(stmt.query_map(params![motif], map_fournisseur)?.collect::<Result<Vec<_>, _>>()?)
    } else {
        let mut stmt = conn.prepare("SELECT id, nom FROM fournisseur ORDER BY nom ASC")?;
        Ok(stmt.query_map([], map_fournisseur)?.collect::<Result<Vec<_>, _>>()?)
    }
}

pub fn obtenir_fournisseur(conn: &Connection, id: i64) -> AppResult<FournisseurRecord> {
    conn.query_row("SELECT id, nom FROM fournisseur WHERE id = ?1", params![id], map_fournisseur)
        .optional()?
        .ok_or_else(|| AppError::not_found(format!("Fournisseur introuvable (id={id}).")))
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NomInput {
    pub nom: String,
}

pub fn creer_fournisseur(conn: &Connection, input: NomInput) -> AppResult<FournisseurRecord> {
    let nom = input.nom.trim();
    if nom.is_empty() {
        return Err(AppError::validation("Le nom du fournisseur est obligatoire."));
    }
    conn.query_row(
        "INSERT INTO fournisseur (nom) VALUES (?1) RETURNING id, nom",
        params![nom],
        map_fournisseur,
    )
    .map_err(|e| {
        if is_unique_violation(&e) {
            AppError::conflict(format!("Un fournisseur nommé « {nom} » existe déjà."))
        } else {
            AppError::from(e)
        }
    })
}

pub fn modifier_fournisseur(conn: &Connection, id: i64, input: NomInput) -> AppResult<FournisseurRecord> {
    let nom = input.nom.trim();
    if nom.is_empty() {
        return Err(AppError::validation("Le nom du fournisseur est obligatoire."));
    }
    obtenir_fournisseur(conn, id)?;
    conn.query_row(
        "UPDATE fournisseur SET nom = ?1 WHERE id = ?2 RETURNING id, nom",
        params![nom, id],
        map_fournisseur,
    )
    .map_err(|e| {
        if is_unique_violation(&e) {
            AppError::conflict(format!("Un fournisseur nommé « {nom} » existe déjà."))
        } else {
            AppError::from(e)
        }
    })
}

pub fn supprimer_fournisseur(conn: &Connection, id: i64) -> AppResult<FournisseurRecord> {
    let existant = obtenir_fournisseur(conn, id)?;
    conn.execute("DELETE FROM fournisseur WHERE id = ?1", params![id])
        .map_err(|e| {
            if is_fk_violation(&e) {
                AppError::conflict(format!(
                    "Impossible de supprimer le fournisseur « {} » car il est encore référencé par des lots, plants ou achats.",
                    existant.nom
                ))
            } else {
                AppError::from(e)
            }
        })?;
    Ok(existant)
}

// ============================================================================
// F-CS-07 / F-CS-08 / F-CS-10 — Lots de graines & Stocks
// ============================================================================

struct LotRowJoined {
    lot: LotGrainesRecord,
    variete_nom: String,
    culture_id: i64,
    culture_nom: String,
    fournisseur_nom: Option<String>,
}

fn enrichir_lots_graines(conn: &Connection, rows: Vec<LotRowJoined>) -> AppResult<Vec<LotGrainesStock>> {
    if rows.is_empty() {
        return Ok(Vec::new());
    }

    let mut stmt_hp = conn.prepare("SELECT plant_id, etat FROM historique_etat_plant")?;
    let mut plant_germe_hist = HashSet::new();
    for r in stmt_hp.query_map([], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, String>(1)?)))? {
        let (pid, etat) = r?;
        if is_etat_germe(&etat) {
            plant_germe_hist.insert(pid);
        }
    }

    let mut stmt_hg = conn.prepare("SELECT groupe_id, etat FROM historique_etat_groupe")?;
    let mut groupe_germe_hist = HashSet::new();
    for r in stmt_hg.query_map([], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, String>(1)?)))? {
        let (gid, etat) = r?;
        if is_etat_germe(&etat) {
            groupe_germe_hist.insert(gid);
        }
    }

    #[derive(Default)]
    struct StatsLot {
        graines_semees: i64,
        graines_levees: i64,
        a_semis_direct: bool,
    }
    let mut stats_par_lot: HashMap<i64, StatsLot> = HashMap::new();

    let mut stmt_p = conn.prepare(
        "SELECT id, lot_graines_id, nombre_graines, etat FROM plant WHERE lot_graines_id IS NOT NULL",
    )?;
    for r in stmt_p.query_map([], |r| {
        Ok((
            r.get::<_, i64>(0)?,
            r.get::<_, i64>(1)?,
            r.get::<_, Option<i64>>(2)?,
            r.get::<_, String>(3)?,
        ))
    })? {
        let (pid, lot_id, nb, etat) = r?;
        let s = stats_par_lot.entry(lot_id).or_default();
        s.graines_semees += nb.unwrap_or(0);
        if is_etat_germe(&etat) || plant_germe_hist.contains(&pid) {
            s.graines_levees += 1;
        }
    }

    let mut stmt_g = conn.prepare("SELECT id, lot_graines_id, nombre_graines, etat FROM groupe_plants")?;
    for r in stmt_g.query_map([], |r| {
        Ok((
            r.get::<_, i64>(0)?,
            r.get::<_, i64>(1)?,
            r.get::<_, i64>(2)?,
            r.get::<_, String>(3)?,
        ))
    })? {
        let (gid, lot_id, nb, etat) = r?;
        let s = stats_par_lot.entry(lot_id).or_default();
        s.graines_semees += nb;
        s.a_semis_direct = true;
        if is_etat_germe(&etat) || groupe_germe_hist.contains(&gid) {
            s.graines_levees += nb;
        }
    }

    Ok(rows
        .into_iter()
        .map(|row| {
            let stats = stats_par_lot.get(&row.lot.id);
            let semees = stats.map(|s| s.graines_semees).unwrap_or(0);
            let levees = stats.map(|s| s.graines_levees).unwrap_or(0);
            let direct = stats.map(|s| s.a_semis_direct).unwrap_or(false);

            let stock_restant = round3((row.lot.quantite_initiale - semees as f64).max(0.0));
            let taux_germination = if semees > 0 {
                Some(round2(((levees as f64 / semees as f64) * 100.0).min(100.0)))
            } else {
                None
            };

            LotGrainesStock {
                lot: row.lot,
                variete_nom: row.variete_nom,
                culture_id: row.culture_id,
                culture_nom: row.culture_nom,
                fournisseur_nom: row.fournisseur_nom,
                total_graines_semees: semees,
                stock_restant,
                taux_germination,
                indicatif: semees > 0 && direct,
            }
        })
        .collect())
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FiltresLotsInput {
    pub variete_id: Option<i64>,
    pub origine: Option<String>,
    pub type_semence: Option<String>,
    pub fournisseur_id: Option<i64>,
}

pub fn lister_lots_graines(conn: &Connection, filtres: FiltresLotsInput) -> AppResult<Vec<LotGrainesStock>> {
    let mut clauses = Vec::new();
    let mut values: Vec<rusqlite::types::Value> = Vec::new();

    if let Some(vid) = filtres.variete_id {
        clauses.push("l.variete_id = ?".to_string());
        values.push(vid.into());
    }
    if let Some(ref o) = filtres.origine {
        validate_enum(o, ORIGINES_LOT, "Origine du lot")?;
        clauses.push("l.origine = ?".to_string());
        values.push(o.clone().into());
    }
    if let Some(ref ts) = filtres.type_semence {
        validate_enum(ts, TYPES_SEMENCE, "Type de semence")?;
        clauses.push("l.type_semence = ?".to_string());
        values.push(ts.clone().into());
    }
    if let Some(fid) = filtres.fournisseur_id {
        clauses.push("l.fournisseur_id = ?".to_string());
        values.push(fid.into());
    }

    let where_sql = if clauses.is_empty() {
        String::new()
    } else {
        format!("WHERE {}", clauses.join(" AND "))
    };

    let sql = format!(
        "SELECT l.id, l.variete_id, l.type_semence, l.origine, l.fournisseur_id,
                l.reference_fournisseur, l.date_achat, l.plant_production_id,
                l.date_recolte_graines, l.quantite_initiale, l.unite,
                v.nom AS variete_nom, c.id AS culture_id, c.nom AS culture_nom,
                f.nom AS fournisseur_nom
         FROM lot_graines l
         INNER JOIN variete v ON l.variete_id = v.id
         INNER JOIN culture c ON v.culture_id = c.id
         LEFT JOIN fournisseur f ON l.fournisseur_id = f.id
         {where_sql}
         ORDER BY l.id DESC"
    );
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt
        .query_map(rusqlite::params_from_iter(values.iter()), |r| {
            Ok(LotRowJoined {
                lot: map_lot(r)?,
                variete_nom: r.get("variete_nom")?,
                culture_id: r.get("culture_id")?,
                culture_nom: r.get("culture_nom")?,
                fournisseur_nom: r.get("fournisseur_nom")?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;

    enrichir_lots_graines(conn, rows)
}

pub fn obtenir_lot_graines(conn: &Connection, id: i64) -> AppResult<LotGrainesStock> {
    let row = conn
        .query_row(
            "SELECT l.id, l.variete_id, l.type_semence, l.origine, l.fournisseur_id,
                    l.reference_fournisseur, l.date_achat, l.plant_production_id,
                    l.date_recolte_graines, l.quantite_initiale, l.unite,
                    v.nom AS variete_nom, c.id AS culture_id, c.nom AS culture_nom,
                    f.nom AS fournisseur_nom
             FROM lot_graines l
             INNER JOIN variete v ON l.variete_id = v.id
             INNER JOIN culture c ON v.culture_id = c.id
             LEFT JOIN fournisseur f ON l.fournisseur_id = f.id
             WHERE l.id = ?1",
            params![id],
            |r| {
                Ok(LotRowJoined {
                    lot: map_lot(r)?,
                    variete_nom: r.get("variete_nom")?,
                    culture_id: r.get("culture_id")?,
                    culture_nom: r.get("culture_nom")?,
                    fournisseur_nom: r.get("fournisseur_nom")?,
                })
            },
        )
        .optional()?
        .ok_or_else(|| AppError::not_found(format!("Lot de graines introuvable (id={id}).")))?;

    let mut list = enrichir_lots_graines(conn, vec![row])?;
    Ok(list.remove(0))
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreerLotGrainesInput {
    pub variete_id: i64,
    pub type_semence: String,
    pub origine: String,
    pub fournisseur_id: Option<i64>,
    pub reference_fournisseur: Option<String>,
    pub date_achat: Option<String>,
    pub plant_production_id: Option<i64>,
    pub date_recolte_graines: Option<String>,
    pub quantite_initiale: f64,
    pub unite: String,
}

fn valider_lot_graines(conn: &Connection, input: &CreerLotGrainesInput) -> AppResult<()> {
    if input.variete_id <= 0 {
        return Err(AppError::validation("varieteId doit être un entier positif."));
    }
    validate_enum(&input.type_semence, TYPES_SEMENCE, "Type de semence")?;
    validate_enum(&input.origine, ORIGINES_LOT, "Origine du lot")?;
    validate_enum(&input.unite, UNITES_QUANTITE_GRAINES, "Unité de quantité")?;
    if !(input.quantite_initiale > 0.0 && input.quantite_initiale.is_finite()) {
        return Err(AppError::validation("La quantité initiale doit être strictement positive."));
    }
    if let Some(ref d) = input.date_achat {
        validate_iso_date(d)?;
    }
    if let Some(ref d) = input.date_recolte_graines {
        validate_iso_date(d)?;
    }

    if input.origine == "achat" {
        if input.fournisseur_id.is_none() {
            return Err(AppError::validation("fournisseurId est obligatoire pour un lot d'origine « achat »."));
        }
        if input.date_achat.is_none() {
            return Err(AppError::validation("dateAchat est obligatoire pour un lot d'origine « achat »."));
        }
        if input.plant_production_id.is_some() {
            return Err(AppError::validation("plantProductionId ne doit pas être renseigné pour un lot d'origine « achat »."));
        }
        if input.date_recolte_graines.is_some() {
            return Err(AppError::validation("dateRecolteGraines ne doit pas être renseignée pour un lot d'origine « achat »."));
        }
    } else if input.origine == "production interne" {
        if input.plant_production_id.is_none() {
            return Err(AppError::validation("plantProductionId est obligatoire pour un lot d'origine « production interne »."));
        }
        if input.date_recolte_graines.is_none() {
            return Err(AppError::validation("dateRecolteGraines est obligatoire pour un lot d'origine « production interne »."));
        }
        if input.fournisseur_id.is_some() {
            return Err(AppError::validation("fournisseurId ne doit pas être renseigné pour un lot d'origine « production interne »."));
        }
        if input.date_achat.is_some() {
            return Err(AppError::validation("dateAchat ne doit pas être renseignée pour un lot d'origine « production interne »."));
        }
    }

    if conn.query_row("SELECT id FROM variete WHERE id = ?1", params![input.variete_id], |r| r.get::<_, i64>(0)).optional()?.is_none() {
        return Err(AppError::not_found(format!("Variété introuvable (id={}).", input.variete_id)));
    }
    if let Some(fid) = input.fournisseur_id {
        if conn.query_row("SELECT id FROM fournisseur WHERE id = ?1", params![fid], |r| r.get::<_, i64>(0)).optional()?.is_none() {
            return Err(AppError::not_found(format!("Fournisseur introuvable (id={fid}).")));
        }
    }
    if let Some(pid) = input.plant_production_id {
        if conn.query_row("SELECT id FROM plant WHERE id = ?1", params![pid], |r| r.get::<_, i64>(0)).optional()?.is_none() {
            return Err(AppError::not_found(format!("Plant de production introuvable (id={pid}).")));
        }
    }
    Ok(())
}

pub fn creer_lot_graines(conn: &Connection, input: CreerLotGrainesInput) -> AppResult<LotGrainesRecord> {
    valider_lot_graines(conn, &input)?;
    let ref_f = input.reference_fournisseur.as_deref().map(str::trim).filter(|s| !s.is_empty());
    Ok(conn.query_row(
        "INSERT INTO lot_graines
         (variete_id, type_semence, origine, fournisseur_id, reference_fournisseur, date_achat,
          plant_production_id, date_recolte_graines, quantite_initiale, unite)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)
         RETURNING id, variete_id, type_semence, origine, fournisseur_id, reference_fournisseur,
                   date_achat, plant_production_id, date_recolte_graines, quantite_initiale, unite",
        params![
            input.variete_id,
            input.type_semence,
            input.origine,
            input.fournisseur_id,
            ref_f,
            input.date_achat,
            input.plant_production_id,
            input.date_recolte_graines,
            input.quantite_initiale,
            input.unite,
        ],
        map_lot,
    )?)
}

pub fn modifier_lot_graines(
    conn: &Connection,
    id: i64,
    body: &serde_json::Value,
) -> AppResult<LotGrainesRecord> {
    let obj = body.as_object().ok_or_else(|| AppError::validation("Objet JSON attendu."))?;
    if obj.is_empty() {
        return Err(AppError::validation(
            "Au moins un champ doit être fourni pour modifier le lot de graines.",
        ));
    }
    let existant = conn
        .query_row(
            "SELECT id, variete_id, type_semence, origine, fournisseur_id, reference_fournisseur,
                    date_achat, plant_production_id, date_recolte_graines, quantite_initiale, unite
             FROM lot_graines WHERE id = ?1",
            params![id],
            map_lot,
        )
        .optional()?
        .ok_or_else(|| AppError::not_found(format!("Lot de graines introuvable (id={id}).")))?;

    let merged = CreerLotGrainesInput {
        variete_id: obj.get("varieteId").and_then(|v| v.as_i64()).unwrap_or(existant.variete_id),
        type_semence: obj.get("typeSemence").and_then(|v| v.as_str()).map(String::from).unwrap_or(existant.type_semence),
        origine: obj.get("origine").and_then(|v| v.as_str()).map(String::from).unwrap_or(existant.origine),
        fournisseur_id: match obj.get("fournisseurId") {
            Some(v) if v.is_null() => None,
            Some(v) => v.as_i64(),
            None => existant.fournisseur_id,
        },
        reference_fournisseur: match obj.get("referenceFournisseur") {
            Some(v) if v.is_null() => None,
            Some(v) => v.as_str().map(|s| s.trim().to_string()).filter(|s| !s.is_empty()),
            None => existant.reference_fournisseur,
        },
        date_achat: match obj.get("dateAchat") {
            Some(v) if v.is_null() => None,
            Some(v) => v.as_str().map(String::from),
            None => existant.date_achat,
        },
        plant_production_id: match obj.get("plantProductionId") {
            Some(v) if v.is_null() => None,
            Some(v) => v.as_i64(),
            None => existant.plant_production_id,
        },
        date_recolte_graines: match obj.get("dateRecolteGraines") {
            Some(v) if v.is_null() => None,
            Some(v) => v.as_str().map(String::from),
            None => existant.date_recolte_graines,
        },
        quantite_initiale: obj.get("quantiteInitiale").and_then(|v| v.as_f64()).unwrap_or(existant.quantite_initiale),
        unite: obj.get("unite").and_then(|v| v.as_str()).map(String::from).unwrap_or(existant.unite),
    };

    valider_lot_graines(conn, &merged)?;

    Ok(conn.query_row(
        "UPDATE lot_graines
         SET variete_id=?1, type_semence=?2, origine=?3, fournisseur_id=?4, reference_fournisseur=?5,
             date_achat=?6, plant_production_id=?7, date_recolte_graines=?8, quantite_initiale=?9, unite=?10
         WHERE id=?11
         RETURNING id, variete_id, type_semence, origine, fournisseur_id, reference_fournisseur,
                   date_achat, plant_production_id, date_recolte_graines, quantite_initiale, unite",
        params![
            merged.variete_id,
            merged.type_semence,
            merged.origine,
            merged.fournisseur_id,
            merged.reference_fournisseur,
            merged.date_achat,
            merged.plant_production_id,
            merged.date_recolte_graines,
            merged.quantite_initiale,
            merged.unite,
            id,
        ],
        map_lot,
    )?)
}

pub fn supprimer_lot_graines(conn: &Connection, id: i64) -> AppResult<LotGrainesRecord> {
    let existant = conn
        .query_row(
            "SELECT id, variete_id, type_semence, origine, fournisseur_id, reference_fournisseur,
                    date_achat, plant_production_id, date_recolte_graines, quantite_initiale, unite
             FROM lot_graines WHERE id = ?1",
            params![id],
            map_lot,
        )
        .optional()?
        .ok_or_else(|| AppError::not_found(format!("Lot de graines introuvable (id={id}).")))?;

    conn.execute("DELETE FROM lot_graines WHERE id = ?1", params![id])
        .map_err(|e| {
            if is_fk_violation(&e) {
                AppError::conflict(format!(
                    "Impossible de supprimer le lot de graines (id={id}) car il est déjà utilisé par des semis (plants ou groupes)."
                ))
            } else {
                AppError::from(e)
            }
        })?;
    Ok(existant)
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreerLotProductionInterneInput {
    pub plant_id: i64,
    pub quantite_initiale: f64,
    pub unite: String,
    pub date_recolte_graines: String,
    pub type_semence: Option<String>,
}

pub fn creer_lot_production_interne(
    conn: &mut Connection,
    input: CreerLotProductionInterneInput,
) -> AppResult<LotGrainesRecord> {
    if input.plant_id <= 0 {
        return Err(AppError::validation("plantId doit être un entier positif."));
    }
    if !(input.quantite_initiale > 0.0 && input.quantite_initiale.is_finite()) {
        return Err(AppError::validation("La quantité initiale doit être strictement positive."));
    }
    validate_enum(&input.unite, UNITES_QUANTITE_GRAINES, "Unité de quantité")?;
    validate_iso_date(&input.date_recolte_graines)?;
    let type_semence = input.type_semence.unwrap_or_else(|| "fertile".to_string());
    validate_enum(&type_semence, TYPES_SEMENCE, "Type de semence")?;

    let tx = conn.transaction()?;
    let (variete_id, prod_graines): (i64, bool) = tx
        .query_row(
            "SELECT variete_id, production_graines FROM plant WHERE id = ?1",
            params![input.plant_id],
            |r| Ok((r.get(0)?, r.get(1)?)),
        )
        .optional()?
        .ok_or_else(|| AppError::not_found(format!("Plant de production introuvable (id={}).", input.plant_id)))?;

    if !prod_graines {
        return Err(AppError::validation(format!(
            "Le plant #{} n'est pas marqué en production de graines (productionGraines = true requis).",
            input.plant_id
        )));
    }

    let var_nom: String = tx
        .query_row("SELECT nom FROM variete WHERE id = ?1", params![variete_id], |r| r.get(0))
        .optional()?
        .unwrap_or_else(|| format!("variété #{variete_id}"));

    let created = tx.query_row(
        "INSERT INTO lot_graines
         (variete_id, type_semence, origine, fournisseur_id, reference_fournisseur, date_achat,
          plant_production_id, date_recolte_graines, quantite_initiale, unite)
         VALUES (?1, ?2, 'production interne', NULL, NULL, NULL, ?3, ?4, ?5, ?6)
         RETURNING id, variete_id, type_semence, origine, fournisseur_id, reference_fournisseur,
                   date_achat, plant_production_id, date_recolte_graines, quantite_initiale, unite",
        params![
            variete_id,
            &type_semence,
            input.plant_id,
            &input.date_recolte_graines,
            input.quantite_initiale,
            &input.unite,
        ],
        map_lot,
    )?;

    enregistrer_operation(
        &tx,
        &input.date_recolte_graines,
        "production de graines",
        Some(&format!(
            "Récolte de graines sur le plant #{} ({var_nom}) — création du lot #{}",
            input.plant_id, created.id
        )),
        Some(&format!("{} {} ({type_semence})", input.quantite_initiale, input.unite)),
        Some(&format!("lot_graines:{}", created.id)),
    )?;

    tx.commit()?;
    Ok(created)
}

// ============================================================================
// F-CS-09 & F-CS-10 — Consommables & Stocks
// ============================================================================

pub fn lister_consommables(conn: &Connection) -> AppResult<Vec<ConsommableStock>> {
    let mut stmt = conn.prepare(
        "SELECT id, type, stock, seuil_alerte FROM consommable_semis ORDER BY type ASC",
    )?;
    let rows = stmt.query_map([], map_consommable)?.collect::<Result<Vec<_>, _>>()?;
    let plateaux_dispo = compter_plateaux_disponibles(conn)?;

    Ok(rows
        .into_iter()
        .map(|c| {
            let derive = c.type_conso == "plateau";
            let stock = if derive { plateaux_dispo } else { c.stock };
            ConsommableStock {
                id: c.id,
                type_conso: c.type_conso,
                stock,
                seuil_alerte: c.seuil_alerte,
                reapprovisionnement: stock < c.seuil_alerte,
                derive,
            }
        })
        .collect())
}

pub fn obtenir_consommable(conn: &Connection, id: i64) -> AppResult<ConsommableStock> {
    let c = conn
        .query_row(
            "SELECT id, type, stock, seuil_alerte FROM consommable_semis WHERE id = ?1",
            params![id],
            map_consommable,
        )
        .optional()?
        .ok_or_else(|| AppError::not_found(format!("Consommable de semis introuvable (id={id}).")))?;

    let derive = c.type_conso == "plateau";
    let stock = if derive { compter_plateaux_disponibles(conn)? } else { c.stock };
    Ok(ConsommableStock {
        id: c.id,
        type_conso: c.type_conso,
        stock,
        seuil_alerte: c.seuil_alerte,
        reapprovisionnement: stock < c.seuil_alerte,
        derive,
    })
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreerConsommableInput {
    #[serde(rename = "type")]
    pub type_conso: String,
    pub stock: Option<i64>,
    pub seuil_alerte: Option<i64>,
}

pub fn creer_consommable(conn: &Connection, input: CreerConsommableInput) -> AppResult<ConsommableSemisRecord> {
    validate_enum(&input.type_conso, TYPES_CONSOMMABLE, "Type de consommable")?;
    let stock = input.stock.unwrap_or(0);
    let seuil = input.seuil_alerte.unwrap_or(0);
    if stock < 0 || seuil < 0 {
        return Err(AppError::validation("stock et seuilAlerte doivent être positifs ou nuls."));
    }
    conn.query_row(
        "INSERT INTO consommable_semis (type, stock, seuil_alerte) VALUES (?1, ?2, ?3)
         RETURNING id, type, stock, seuil_alerte",
        params![input.type_conso, stock, seuil],
        map_consommable,
    )
    .map_err(|e| {
        if is_unique_violation(&e) {
            AppError::conflict(format!("Un consommable de type « {} » existe déjà.", input.type_conso))
        } else {
            AppError::from(e)
        }
    })
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ModifierConsommableInput {
    pub stock: Option<i64>,
    pub seuil_alerte: Option<i64>,
}

pub fn modifier_consommable(
    conn: &Connection,
    id: i64,
    input: ModifierConsommableInput,
) -> AppResult<ConsommableSemisRecord> {
    if input.stock.is_none() && input.seuil_alerte.is_none() {
        return Err(AppError::validation(
            "Au moins un champ (stock ou seuilAlerte) doit être fourni pour modifier le consommable.",
        ));
    }
    let existant = conn
        .query_row(
            "SELECT id, type, stock, seuil_alerte FROM consommable_semis WHERE id = ?1",
            params![id],
            map_consommable,
        )
        .optional()?
        .ok_or_else(|| AppError::not_found(format!("Consommable de semis introuvable (id={id}).")))?;

    let next_stock = input.stock.unwrap_or(existant.stock);
    let next_seuil = input.seuil_alerte.unwrap_or(existant.seuil_alerte);
    if next_stock < 0 || next_seuil < 0 {
        return Err(AppError::validation("stock et seuilAlerte doivent être positifs ou nuls."));
    }
    Ok(conn.query_row(
        "UPDATE consommable_semis SET stock = ?1, seuil_alerte = ?2 WHERE id = ?3
         RETURNING id, type, stock, seuil_alerte",
        params![next_stock, next_seuil, id],
        map_consommable,
    )?)
}

pub fn supprimer_consommable(conn: &Connection, id: i64) -> AppResult<ConsommableSemisRecord> {
    let existant = conn
        .query_row(
            "SELECT id, type, stock, seuil_alerte FROM consommable_semis WHERE id = ?1",
            params![id],
            map_consommable,
        )
        .optional()?
        .ok_or_else(|| AppError::not_found(format!("Consommable de semis introuvable (id={id}).")))?;

    conn.execute("DELETE FROM consommable_semis WHERE id = ?1", params![id])?;
    Ok(existant)
}

pub fn consulter_stocks(conn: &Connection) -> AppResult<StocksSynthese> {
    Ok(StocksSynthese {
        lots_graines: lister_lots_graines(conn, FiltresLotsInput::default())?,
        consommables: lister_consommables(conn)?,
    })
}

// ============================================================================
// F-CS-06 — Import de données de référence IA (analyser + confirmer)
// ============================================================================

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AnalyserFicheInput {
    pub url: Option<String>,
    pub texte: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportCultureDraft {
    pub nom: String,
    pub unite_recolte: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportVarieteDraft {
    pub nom: String,
    #[serde(default)]
    pub periode_semis: Vec<PlageDeMois>,
    #[serde(default)]
    pub periode_recolte: Vec<PlageDeMois>,
    pub temperature_germination_min: Option<f64>,
    pub temperature_germination_max: Option<f64>,
    pub eclairage_germination: Option<bool>,
    pub duree_germination_min: Option<i64>,
    pub duree_germination_max: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportEmpAdapteDraft {
    pub type_emplacement: String,
    pub preference: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportAssocDraft {
    pub culture_associee: String,
    pub benefice: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportReferenceDraft {
    pub culture: ImportCultureDraft,
    pub variete: ImportVarieteDraft,
    #[serde(default)]
    pub emplacements_adaptes: Vec<ImportEmpAdapteDraft>,
    #[serde(default)]
    pub associations_symbiotiques: Vec<ImportAssocDraft>,
    pub resume_extraction: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SourceAnalyseFiche {
    #[serde(rename = "type")]
    pub source_type: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub titre: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ResultatAnalyseFiche {
    pub brouillon: ImportReferenceDraft,
    pub provider_used: String,
    pub source: SourceAnalyseFiche,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ResultatConfirmationImport {
    pub culture: CultureRecord,
    pub culture_creee: bool,
    pub variete: VarieteRecord,
    pub variete_creee: bool,
    pub emplacements_adaptes: Vec<EmplacementAdapteRecord>,
    pub associations_symbiotiques: Vec<AssociationSymbiotiqueRecord>,
    pub cultures_associees_creees: Vec<CultureRecord>,
}

const IMPORT_REFERENCE_SYSTEM_PROMPT: &str = r#"Tu es un assistant agronome spécialisé en culture sous serre aquaponique familiale non chauffée (tours à godets, seaux hollandais, bacs à billes d'argile).
À partir du texte d'une fiche fournisseur, extrais les données de référence strictement au format JSON demandé :
- culture: { nom (string), uniteRecolte ("g" | "kg" | "pièce") }
- variete: { nom (string), periodeSemis: [{ debut_mois: 1..12, fin_mois: 1..12 }], periodeRecolte: [{ debut_mois: 1..12, fin_mois: 1..12 }], temperatureGerminationMin (number|null), temperatureGerminationMax (number|null), eclairageGermination (boolean|null), dureeGerminationMin (integer jours|null), dureeGerminationMax (integer jours|null) }
- emplacementsAdaptes: [{ typeEmplacement ("godet" | "seau" | "zone de bac"), preference (entier >= 1, unique) }] — n'inclus JAMAIS "alvéole".
- associationsSymbiotiques: [{ cultureAssociee (string), benefice (string|null) }]
- resumeExtraction: court résumé en français des informations extraites et points à vérifier.
Réponds uniquement avec un objet JSON valide, sans texte hors JSON."#;

pub fn valider_import_draft(draft: &ImportReferenceDraft) -> AppResult<()> {
    if draft.culture.nom.trim().is_empty() {
        return Err(AppError::validation("Le nom de la culture est obligatoire."));
    }
    validate_enum(&draft.culture.unite_recolte, UNITES_RECOLTE, "Unité de récolte")?;
    if draft.variete.nom.trim().is_empty() {
        return Err(AppError::validation("Le nom de la variété est obligatoire."));
    }
    if draft.resume_extraction.trim().is_empty() {
        return Err(AppError::validation("Le résumé d'extraction est obligatoire."));
    }
    valider_bornes_variete(
        draft.variete.temperature_germination_min,
        draft.variete.temperature_germination_max,
        draft.variete.duree_germination_min,
        draft.variete.duree_germination_max,
        &Some(draft.variete.periode_semis.clone()),
        &Some(draft.variete.periode_recolte.clone()),
    )?;

    let mut types_vus = HashSet::new();
    let mut prefs_vues = HashSet::new();
    for emp in &draft.emplacements_adaptes {
        if !TYPES_EMPLACEMENT_ADAPTE.contains(&emp.type_emplacement.as_str()) {
            return Err(AppError::validation(
                "Type d'emplacement adapté invalide : seuls « godet », « seau » et « zone de bac » sont autorisés (alvéole interdite).",
            ));
        }
        if emp.preference < 1 {
            return Err(AppError::validation("La préférence doit être >= 1."));
        }
        if !types_vus.insert(emp.type_emplacement.as_str()) {
            return Err(AppError::validation(format!(
                "Type d'emplacement en doublon : {}.",
                emp.type_emplacement
            )));
        }
        if !prefs_vues.insert(emp.preference) {
            return Err(AppError::validation(format!(
                "Ordre de préférence en doublon : {}.",
                emp.preference
            )));
        }
    }
    for a in &draft.associations_symbiotiques {
        if a.culture_associee.trim().is_empty() {
            return Err(AppError::validation("Le nom de la culture associée est obligatoire."));
        }
    }
    Ok(())
}

pub async fn analyser_fiche_fournisseur(input: AnalyserFicheInput) -> AppResult<ResultatAnalyseFiche> {
    let url = input.url.as_deref().map(str::trim).filter(|s| !s.is_empty());
    let texte = input.texte.as_deref().map(str::trim).filter(|s| !s.is_empty());

    if url.is_none() && texte.is_none() {
        return Err(AppError::validation(
            "Fournissez une URL ou le texte d'une fiche fournisseur à analyser.",
        ));
    }

    let (contenu_texte, source) = if let Some(u) = url {
        let extraction = extraire_texte_depuis_url(u).await?;
        let mut parts = Vec::new();
        if !extraction.titre.is_empty() {
            parts.push(format!("Titre : {}", extraction.titre));
        }
        parts.push(extraction.texte);
        if let Some(t) = texte {
            parts.push(format!("Complément utilisateur :\n{t}"));
        }
        (
            parts.join("\n\n"),
            SourceAnalyseFiche {
                source_type: "url".to_string(),
                url: Some(u.to_string()),
                titre: Some(extraction.titre),
            },
        )
    } else {
        (
            texte.unwrap_or("").to_string(),
            SourceAnalyseFiche {
                source_type: "texte".to_string(),
                url: None,
                titre: None,
            },
        )
    };

    if contenu_texte.trim().is_empty() {
        return Err(AppError::validation(
            "Aucun texte exploitable n'a pu être extrait pour l'analyse.",
        ));
    }

    let provider = AIProvider::from_env();
    let user_prompt = format!(
        "Analyse la fiche fournisseur suivante et retourne le JSON structuré :\n\n{contenu_texte}"
    );
    let raw_json = provider
        .generate_structured_json(IMPORT_REFERENCE_SYSTEM_PROMPT, &user_prompt, "import_reference")
        .await?;

    let brouillon: ImportReferenceDraft = serde_json::from_value(raw_json).map_err(|e| {
        AppError::validation(format!(
            "La sortie structurée IA ({} / import_reference) ne respecte pas le schéma attendu : {e}",
            provider.name()
        ))
    })?;
    valider_import_draft(&brouillon)?;

    Ok(ResultatAnalyseFiche {
        brouillon,
        provider_used: provider.name().to_string(),
        source,
    })
}

pub fn confirmer_import_reference(
    conn: &mut Connection,
    draft: ImportReferenceDraft,
) -> AppResult<ResultatConfirmationImport> {
    valider_import_draft(&draft)?;

    let tx = conn.transaction()?;

    // 1. Culture
    let mut toutes_cultures: Vec<CultureRecord> = {
        let mut stmt = tx.prepare("SELECT id, nom, unite_recolte FROM culture")?;
        stmt.query_map([], map_culture)?.collect::<Result<Vec<_>, _>>()?
    };
    let cle_cult = normaliser_cle(&draft.culture.nom);
    let culture_existante = toutes_cultures
        .iter()
        .find(|c| normaliser_cle(&c.nom) == cle_cult)
        .cloned();

    let (culture_enregistree, culture_creee) = if let Some(ex) = culture_existante {
        let upd = tx.query_row(
            "UPDATE culture SET unite_recolte = ?1 WHERE id = ?2 RETURNING id, nom, unite_recolte",
            params![&draft.culture.unite_recolte, ex.id],
            map_culture,
        )?;
        (upd, false)
    } else {
        let ins = tx.query_row(
            "INSERT INTO culture (nom, unite_recolte) VALUES (?1, ?2) RETURNING id, nom, unite_recolte",
            params![draft.culture.nom.trim(), &draft.culture.unite_recolte],
            map_culture,
        )?;
        toutes_cultures.push(ins.clone());
        (ins, true)
    };

    // 2. Variété
    let varietes_cult: Vec<VarieteRecord> = {
        let mut stmt = tx.prepare(
            "SELECT id, nom, culture_id, periode_semis, periode_recolte,
                    temperature_germination_min, temperature_germination_max,
                    eclairage_germination, duree_germination_min, duree_germination_max
             FROM variete WHERE culture_id = ?1",
        )?;
        stmt.query_map(params![culture_enregistree.id], map_variete)?
            .collect::<Result<Vec<_>, _>>()?
    };
    let cle_var = normaliser_cle(&draft.variete.nom);
    let var_existante = varietes_cult
        .iter()
        .find(|v| normaliser_cle(&v.nom) == cle_var)
        .cloned();

    let ps_json = if draft.variete.periode_semis.is_empty() {
        None
    } else {
        Some(serde_json::to_string(&draft.variete.periode_semis).unwrap())
    };
    let pr_json = if draft.variete.periode_recolte.is_empty() {
        None
    } else {
        Some(serde_json::to_string(&draft.variete.periode_recolte).unwrap())
    };

    let (variete_enregistree, variete_creee) = if let Some(ex) = var_existante {
        let upd = tx.query_row(
            "UPDATE variete
             SET nom=?1, culture_id=?2, periode_semis=?3, periode_recolte=?4,
                 temperature_germination_min=?5, temperature_germination_max=?6,
                 eclairage_germination=?7, duree_germination_min=?8, duree_germination_max=?9
             WHERE id=?10
             RETURNING id, nom, culture_id, periode_semis, periode_recolte,
                       temperature_germination_min, temperature_germination_max,
                       eclairage_germination, duree_germination_min, duree_germination_max",
            params![
                draft.variete.nom.trim(),
                culture_enregistree.id,
                ps_json,
                pr_json,
                draft.variete.temperature_germination_min,
                draft.variete.temperature_germination_max,
                draft.variete.eclairage_germination,
                draft.variete.duree_germination_min,
                draft.variete.duree_germination_max,
                ex.id,
            ],
            map_variete,
        )?;
        (upd, false)
    } else {
        let ins = tx.query_row(
            "INSERT INTO variete
             (nom, culture_id, periode_semis, periode_recolte, temperature_germination_min,
              temperature_germination_max, eclairage_germination, duree_germination_min, duree_germination_max)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)
             RETURNING id, nom, culture_id, periode_semis, periode_recolte,
                       temperature_germination_min, temperature_germination_max,
                       eclairage_germination, duree_germination_min, duree_germination_max",
            params![
                draft.variete.nom.trim(),
                culture_enregistree.id,
                ps_json,
                pr_json,
                draft.variete.temperature_germination_min,
                draft.variete.temperature_germination_max,
                draft.variete.eclairage_germination,
                draft.variete.duree_germination_min,
                draft.variete.duree_germination_max,
            ],
            map_variete,
        )?;
        (ins, true)
    };

    // 3. Emplacements adaptés
    let emplacements_enregistres = if !draft.emplacements_adaptes.is_empty() {
        tx.execute(
            "DELETE FROM emplacement_adapte WHERE culture_id = ?1",
            params![culture_enregistree.id],
        )?;
        let mut sorted = draft.emplacements_adaptes.clone();
        sorted.sort_by_key(|a| a.preference);
        let mut out = Vec::new();
        for item in sorted {
            let r = tx.query_row(
                "INSERT INTO emplacement_adapte (culture_id, type_emplacement, preference)
                 VALUES (?1, ?2, ?3) RETURNING id, culture_id, type_emplacement, preference",
                params![culture_enregistree.id, item.type_emplacement, item.preference],
                map_emp_adapte,
            )?;
            out.push(r);
        }
        out
    } else {
        let mut stmt = tx.prepare(
            "SELECT id, culture_id, type_emplacement, preference
             FROM emplacement_adapte WHERE culture_id = ?1 ORDER BY preference ASC, id ASC",
        )?;
        stmt.query_map(params![culture_enregistree.id], map_emp_adapte)?
            .collect::<Result<Vec<_>, _>>()?
    };

    // 4. Associations symbiotiques
    let mut associations_enregistrees = Vec::new();
    let mut cultures_associees_creees = Vec::new();
    let mut assoc_vues = HashSet::new();

    for assoc in &draft.associations_symbiotiques {
        if normaliser_cle(&assoc.culture_associee) == normaliser_cle(&culture_enregistree.nom) {
            continue;
        }
        let existing_assoc_cult = toutes_cultures
            .iter()
            .find(|c| normaliser_cle(&c.nom) == normaliser_cle(&assoc.culture_associee))
            .cloned();

        let culture_assoc = if let Some(c) = existing_assoc_cult {
            c
        } else {
            let ins = tx.query_row(
                "INSERT INTO culture (nom, unite_recolte) VALUES (?1, 'g') RETURNING id, nom, unite_recolte",
                params![assoc.culture_associee.trim()],
                map_culture,
            )?;
            toutes_cultures.push(ins.clone());
            cultures_associees_creees.push(ins.clone());
            ins
        };

        if !assoc_vues.insert(culture_assoc.id) {
            continue;
        }

        let paire_existante = tx
            .query_row(
                "SELECT id, culture_a_id, culture_b_id, benefice
                 FROM association_symbiotique
                 WHERE (culture_a_id = ?1 AND culture_b_id = ?2)
                    OR (culture_a_id = ?2 AND culture_b_id = ?1)",
                params![culture_enregistree.id, culture_assoc.id],
                map_assoc,
            )
            .optional()?;

        let benefice = assoc.benefice.as_deref().map(str::trim).filter(|s| !s.is_empty());

        if let Some(paire) = paire_existante {
            let upd = if assoc.benefice.is_some() {
                tx.query_row(
                    "UPDATE association_symbiotique SET benefice = ?1 WHERE id = ?2
                     RETURNING id, culture_a_id, culture_b_id, benefice",
                    params![benefice, paire.id],
                    map_assoc,
                )?
            } else {
                paire
            };
            associations_enregistrees.push(upd);
        } else {
            let ins = tx.query_row(
                "INSERT INTO association_symbiotique (culture_a_id, culture_b_id, benefice)
                 VALUES (?1, ?2, ?3) RETURNING id, culture_a_id, culture_b_id, benefice",
                params![culture_enregistree.id, culture_assoc.id, benefice],
                map_assoc,
            )?;
            associations_enregistrees.push(ins);
        }
    }

    tx.commit()?;
    Ok(ResultatConfirmationImport {
        culture: culture_enregistree,
        culture_creee,
        variete: variete_enregistree,
        variete_creee,
        emplacements_adaptes: emplacements_enregistres,
        associations_symbiotiques: associations_enregistrees,
        cultures_associees_creees,
    })
}
