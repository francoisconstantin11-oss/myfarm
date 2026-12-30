use chrono::{Datelike, Utc};
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};

use crate::error::{is_unique_violation, AppError, AppResult};
use crate::shared::dates::{now_iso_utc, validate_iso_date};
use crate::shared::enums::{validate_enum, TYPES_OPERATION};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct JournalOperationRecord {
    pub id: i64,
    pub date: String,
    pub type_operation: String,
    pub details: Option<String>,
    pub resultat: Option<String>,
    pub operation_source: Option<String>,
    pub created_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CampagneRecord {
    pub id: i64,
    pub nom: String,
    pub date_debut: String,
    pub date_fin: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct JournalListeResultat {
    pub items: Vec<JournalOperationRecord>,
    pub total: i64,
    pub limit: i64,
    pub offset: i64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CampagneAvecCompteur {
    #[serde(flatten)]
    pub campagne: CampagneRecord,
    pub nombre_operations: i64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CampagneDetail {
    #[serde(flatten)]
    pub campagne: CampagneRecord,
    pub nombre_operations: i64,
    pub operations: Vec<JournalOperationRecord>,
}

#[derive(Debug, Clone, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct FiltresJournalInput {
    pub campagne_id: Option<i64>,
    pub type_operation: Option<String>,
    pub date_debut: Option<String>,
    pub date_fin: Option<String>,
    pub recherche: Option<String>,
    pub limit: Option<i64>,
    pub offset: Option<i64>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AjouterNoteLibreInput {
    pub date: String,
    pub details: String,
    pub resultat: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreerCampagneInput {
    pub nom: String,
    pub date_debut: Option<String>,
    pub date_fin: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ModifierCampagneInput {
    pub nom: Option<String>,
    pub date_debut: Option<String>,
    pub date_fin: Option<String>,
}

fn map_journal_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<JournalOperationRecord> {
    Ok(JournalOperationRecord {
        id: row.get("id")?,
        date: row.get("date")?,
        type_operation: row.get("type_operation")?,
        details: row.get("details")?,
        resultat: row.get("resultat")?,
        operation_source: row.get("operation_source")?,
        created_at: row.get("created_at")?,
    })
}

fn map_campagne_row(row: &rusqlite::Row<'_>) -> rusqlite::Result<CampagneRecord> {
    Ok(CampagneRecord {
        id: row.get("id")?,
        nom: row.get("nom")?,
        date_debut: row.get("date_debut")?,
        date_fin: row.get("date_fin")?,
    })
}

pub fn enregistrer_operation(
    conn: &Connection,
    date: &str,
    type_operation: &str,
    details: Option<&str>,
    resultat: Option<&str>,
    operation_source: Option<&str>,
) -> AppResult<JournalOperationRecord> {
    validate_iso_date(date)?;
    validate_enum(type_operation, TYPES_OPERATION, "Type d'opération")?;

    let details_clean = details.map(|s| s.trim()).filter(|s| !s.is_empty());
    let resultat_clean = resultat.map(|s| s.trim()).filter(|s| !s.is_empty());
    let source_clean = operation_source.map(|s| s.trim()).filter(|s| !s.is_empty());
    let created_at = now_iso_utc();

    let rec = conn.query_row(
        "INSERT INTO journal_operations (date, type_operation, details, resultat, operation_source, created_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)
         RETURNING id, date, type_operation, details, resultat, operation_source, created_at",
        params![date, type_operation, details_clean, resultat_clean, source_clean, created_at],
        map_journal_row,
    )?;
    Ok(rec)
}

pub fn ajouter_note_libre(
    conn: &Connection,
    input: AjouterNoteLibreInput,
) -> AppResult<JournalOperationRecord> {
    validate_iso_date(&input.date)?;
    let details = input.details.trim();
    if details.is_empty() {
        return Err(AppError::validation(
            "Le contenu de la note libre est obligatoire.",
        ));
    }
    enregistrer_operation(
        conn,
        &input.date,
        "note libre",
        Some(details),
        input.resultat.as_deref(),
        None,
    )
}

pub fn lister_journal(
    conn: &Connection,
    filtres: FiltresJournalInput,
) -> AppResult<JournalListeResultat> {
    let limit = filtres.limit.unwrap_or(50);
    let offset = filtres.offset.unwrap_or(0);
    if !(1..=500).contains(&limit) {
        return Err(AppError::validation("limit doit être compris entre 1 et 500."));
    }
    if offset < 0 {
        return Err(AppError::validation("offset doit être positif ou nul."));
    }
    if let Some(ref dd) = filtres.date_debut {
        validate_iso_date(dd)?;
    }
    if let Some(ref df) = filtres.date_fin {
        validate_iso_date(df)?;
    }
    if let (Some(dd), Some(df)) = (&filtres.date_debut, &filtres.date_fin) {
        if dd > df {
            return Err(AppError::validation(
                "dateDebut doit être antérieure ou égale à dateFin.",
            ));
        }
    }
    if let Some(ref to) = filtres.type_operation {
        validate_enum(to, TYPES_OPERATION, "Type d'opération")?;
    }

    let mut clauses: Vec<String> = Vec::new();
    let mut values: Vec<rusqlite::types::Value> = Vec::new();

    if let Some(cid) = filtres.campagne_id {
        if cid <= 0 {
            return Err(AppError::validation("campagneId doit être un entier positif."));
        }
        let camp: CampagneRecord = conn
            .query_row(
                "SELECT id, nom, date_debut, date_fin FROM campagne WHERE id = ?1",
                params![cid],
                map_campagne_row,
            )
            .optional()?
            .ok_or_else(|| AppError::not_found(format!("Campagne introuvable (id={cid}).")))?;

        clauses.push("date >= ?".to_string());
        values.push(camp.date_debut.into());
        clauses.push("date <= ?".to_string());
        values.push(camp.date_fin.into());
    }

    if let Some(ref to) = filtres.type_operation {
        clauses.push("type_operation = ?".to_string());
        values.push(to.clone().into());
    }
    if let Some(ref dd) = filtres.date_debut {
        clauses.push("date >= ?".to_string());
        values.push(dd.clone().into());
    }
    if let Some(ref df) = filtres.date_fin {
        clauses.push("date <= ?".to_string());
        values.push(df.clone().into());
    }
    if let Some(ref r) = filtres.recherche {
        let trimmed = r.trim();
        if !trimmed.is_empty() {
            let motif = format!("%{}%", trimmed.to_lowercase());
            clauses.push(
                "(LOWER(COALESCE(details, '')) LIKE ? OR LOWER(COALESCE(resultat, '')) LIKE ? OR LOWER(COALESCE(operation_source, '')) LIKE ? OR LOWER(type_operation) LIKE ?)"
                    .to_string(),
            );
            values.push(motif.clone().into());
            values.push(motif.clone().into());
            values.push(motif.clone().into());
            values.push(motif.into());
        }
    }

    let where_sql = if clauses.is_empty() {
        String::new()
    } else {
        format!("WHERE {}", clauses.join(" AND "))
    };

    let count_sql = format!("SELECT COUNT(*) FROM journal_operations {where_sql}");
    let total: i64 = conn.query_row(
        &count_sql,
        rusqlite::params_from_iter(values.iter()),
        |r| r.get(0),
    )?;

    let mut list_values = values;
    list_values.push(limit.into());
    list_values.push(offset.into());
    let list_sql = format!(
        "SELECT id, date, type_operation, details, resultat, operation_source, created_at
         FROM journal_operations {where_sql}
         ORDER BY date DESC, id DESC
         LIMIT ? OFFSET ?"
    );
    let mut stmt = conn.prepare(&list_sql)?;
    let items = stmt
        .query_map(rusqlite::params_from_iter(list_values.iter()), map_journal_row)?
        .collect::<Result<Vec<_>, _>>()?;

    Ok(JournalListeResultat {
        items,
        total,
        limit,
        offset,
    })
}

pub fn lister_campagnes(conn: &Connection) -> AppResult<Vec<CampagneAvecCompteur>> {
    let mut stmt = conn.prepare(
        "SELECT id, nom, date_debut, date_fin FROM campagne ORDER BY date_debut DESC, id DESC",
    )?;
    let campagnes = stmt
        .query_map([], map_campagne_row)?
        .collect::<Result<Vec<_>, _>>()?;

    let mut res = Vec::with_capacity(campagnes.len());
    for c in campagnes {
        let count: i64 = conn.query_row(
            "SELECT COUNT(*) FROM journal_operations WHERE date >= ?1 AND date <= ?2",
            params![&c.date_debut, &c.date_fin],
            |r| r.get(0),
        )?;
        res.push(CampagneAvecCompteur {
            campagne: c,
            nombre_operations: count,
        });
    }
    Ok(res)
}

pub fn obtenir_campagne(conn: &Connection, id: i64) -> AppResult<CampagneDetail> {
    let camp: CampagneRecord = conn
        .query_row(
            "SELECT id, nom, date_debut, date_fin FROM campagne WHERE id = ?1",
            params![id],
            map_campagne_row,
        )
        .optional()?
        .ok_or_else(|| AppError::not_found(format!("Campagne introuvable (id={id}).")))?;

    let mut stmt = conn.prepare(
        "SELECT id, date, type_operation, details, resultat, operation_source, created_at
         FROM journal_operations
         WHERE date >= ?1 AND date <= ?2
         ORDER BY date DESC, id DESC",
    )?;
    let operations = stmt
        .query_map(params![&camp.date_debut, &camp.date_fin], map_journal_row)?
        .collect::<Result<Vec<_>, _>>()?;

    Ok(CampagneDetail {
        nombre_operations: operations.len() as i64,
        campagne: camp,
        operations,
    })
}

pub fn creer_campagne(conn: &Connection, input: CreerCampagneInput) -> AppResult<CampagneRecord> {
    let nom = input.nom.trim();
    if nom.is_empty() {
        return Err(AppError::validation("Le nom de la campagne est obligatoire."));
    }
    if let Some(ref dd) = input.date_debut {
        validate_iso_date(dd)?;
    }
    if let Some(ref df) = input.date_fin {
        validate_iso_date(df)?;
    }

    let annee_ref = input
        .date_debut
        .as_deref()
        .map(|s| s[..4].to_string())
        .or_else(|| input.date_fin.as_deref().map(|s| s[..4].to_string()))
        .unwrap_or_else(|| Utc::now().year().to_string());

    let date_debut = input
        .date_debut
        .unwrap_or_else(|| format!("{annee_ref}-01-01"));
    let date_fin = input
        .date_fin
        .unwrap_or_else(|| format!("{annee_ref}-12-31"));

    if date_debut > date_fin {
        return Err(AppError::validation(
            "dateDebut doit être antérieure ou égale à dateFin.",
        ));
    }

    conn.query_row(
        "INSERT INTO campagne (nom, date_debut, date_fin) VALUES (?1, ?2, ?3)
         RETURNING id, nom, date_debut, date_fin",
        params![nom, date_debut, date_fin],
        map_campagne_row,
    )
    .map_err(|e| {
        if is_unique_violation(&e) {
            AppError::conflict(format!("Une campagne nommée « {nom} » existe déjà."))
        } else {
            AppError::from(e)
        }
    })
}

pub fn modifier_campagne(
    conn: &Connection,
    id: i64,
    input: ModifierCampagneInput,
) -> AppResult<CampagneRecord> {
    if input.nom.is_none() && input.date_debut.is_none() && input.date_fin.is_none() {
        return Err(AppError::validation(
            "Au moins un champ doit être fourni pour modifier la campagne.",
        ));
    }

    let existante: CampagneRecord = conn
        .query_row(
            "SELECT id, nom, date_debut, date_fin FROM campagne WHERE id = ?1",
            params![id],
            map_campagne_row,
        )
        .optional()?
        .ok_or_else(|| AppError::not_found(format!("Campagne introuvable (id={id}).")))?;

    let next_nom = match input.nom {
        Some(n) => {
            let trimmed = n.trim().to_string();
            if trimmed.is_empty() {
                return Err(AppError::validation(
                    "Le nom de la campagne ne peut pas être vide.",
                ));
            }
            trimmed
        }
        None => existante.nom,
    };

    let next_dd = match input.date_debut {
        Some(d) => {
            validate_iso_date(&d)?;
            d
        }
        None => existante.date_debut,
    };
    let next_df = match input.date_fin {
        Some(d) => {
            validate_iso_date(&d)?;
            d
        }
        None => existante.date_fin,
    };

    if next_dd > next_df {
        return Err(AppError::validation(
            "dateDebut doit être antérieure ou égale à dateFin.",
        ));
    }

    conn.query_row(
        "UPDATE campagne SET nom = ?1, date_debut = ?2, date_fin = ?3 WHERE id = ?4
         RETURNING id, nom, date_debut, date_fin",
        params![next_nom, next_dd, next_df, id],
        map_campagne_row,
    )
    .map_err(|e| {
        if is_unique_violation(&e) {
            AppError::conflict(format!("Une campagne nommée « {next_nom} » existe déjà."))
        } else {
            AppError::from(e)
        }
    })
}

pub fn supprimer_campagne(conn: &Connection, id: i64) -> AppResult<CampagneRecord> {
    let existante: CampagneRecord = conn
        .query_row(
            "SELECT id, nom, date_debut, date_fin FROM campagne WHERE id = ?1",
            params![id],
            map_campagne_row,
        )
        .optional()?
        .ok_or_else(|| AppError::not_found(format!("Campagne introuvable (id={id}).")))?;

    conn.execute("DELETE FROM campagne WHERE id = ?1", params![id])?;
    Ok(existante)
}
