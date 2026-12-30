use std::collections::HashMap;
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

use crate::db::with_savepoint;
use crate::error::{is_fk_violation, is_unique_violation, AppError, AppResult};
use crate::modules::plants::{
    enregistrer_arrachage_groupe, enregistrer_arrachage_plant, EnregistrerArrachageInput,
};
use crate::modules::tracabilite::{enregistrer_operation, JournalOperationRecord};
use crate::shared::dates::{today_iso, validate_iso_date};
use crate::shared::enums::{validate_enum, TYPES_RECOLTE};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MotifGaspillageRecord {
    pub id: i64,
    pub nom: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RecolteRecord {
    pub id: i64,
    pub plant_id: Option<i64>,
    pub groupe_id: Option<i64>,
    pub date: String,
    pub quantite: f64,
    #[serde(rename = "type")]
    pub type_recolte: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GaspillageRecord {
    pub id: i64,
    pub date: String,
    pub variete_id: i64,
    pub quantite: f64,
    pub motif_id: i64,
    pub plant_id: Option<i64>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RecolteEnrichie {
    #[serde(flatten)]
    pub recolte: RecolteRecord,
    pub cible_type: String,
    pub variete_id: i64,
    pub variete_nom: String,
    pub culture_id: i64,
    pub culture_nom: String,
    pub unite_recolte: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GaspillageEnrichi {
    #[serde(flatten)]
    pub gaspillage: GaspillageRecord,
    pub variete_nom: String,
    pub culture_id: i64,
    pub culture_nom: String,
    pub unite_recolte: String,
    pub motif_nom: String,
}

fn resoudre_bornes_dates(
    conn: &Connection,
    campagne_id: Option<i64>,
    date_debut: Option<String>,
    date_fin: Option<String>,
) -> AppResult<(Option<String>, Option<String>)> {
    let mut dd = date_debut;
    let mut df = date_fin;
    if let Some(cid) = campagne_id {
        let (c_dd, c_df): (String, String) = conn
            .query_row("SELECT date_debut, date_fin FROM campagne WHERE id = ?1", params![cid], |r| Ok((r.get(0)?, r.get(1)?)))
            .optional()?
            .ok_or_else(|| AppError::not_found(format!("Campagne introuvable (id={cid}).")))?;
        dd = Some(match dd {
            Some(d) if d > c_dd => d,
            _ => c_dd,
        });
        df = Some(match df {
            Some(d) if d < c_df => d,
            _ => c_df,
        });
    }
    Ok((dd, df))
}

pub fn lister_motifs_gaspillage(conn: &Connection) -> AppResult<Vec<MotifGaspillageRecord>> {
    let mut s = conn.prepare("SELECT id, nom FROM motif_gaspillage ORDER BY nom ASC, id ASC")?;
    Ok(s.query_map([], |r| Ok(MotifGaspillageRecord { id: r.get(0)?, nom: r.get(1)? }))?
        .collect::<Result<Vec<_>, _>>()?)
}

pub fn obtenir_motif_gaspillage(conn: &Connection, id: i64) -> AppResult<MotifGaspillageRecord> {
    conn.query_row("SELECT id, nom FROM motif_gaspillage WHERE id = ?1", params![id], |r| {
        Ok(MotifGaspillageRecord { id: r.get(0)?, nom: r.get(1)? })
    })
    .optional()?
    .ok_or_else(|| AppError::not_found(format!("Motif de gaspillage introuvable (id={id}).")))
}

pub fn creer_motif_gaspillage(conn: &Connection, nom: &str) -> AppResult<MotifGaspillageRecord> {
    let n = nom.trim();
    if n.is_empty() {
        return Err(AppError::validation("Le nom du motif de gaspillage est obligatoire."));
    }
    conn.query_row(
        "INSERT INTO motif_gaspillage (nom) VALUES (?1) RETURNING id, nom",
        params![n],
        |r| Ok(MotifGaspillageRecord { id: r.get(0)?, nom: r.get(1)? }),
    )
    .map_err(|e| {
        if is_unique_violation(&e) {
            AppError::conflict(format!("Un motif de gaspillage nommé « {n} » existe déjà."))
        } else {
            AppError::from(e)
        }
    })
}

pub fn modifier_motif_gaspillage(conn: &Connection, id: i64, nom: &str) -> AppResult<MotifGaspillageRecord> {
    let n = nom.trim();
    if n.is_empty() {
        return Err(AppError::validation("Le nom du motif de gaspillage ne peut pas être vide."));
    }
    obtenir_motif_gaspillage(conn, id)?;
    conn.query_row(
        "UPDATE motif_gaspillage SET nom = ?1 WHERE id = ?2 RETURNING id, nom",
        params![n, id],
        |r| Ok(MotifGaspillageRecord { id: r.get(0)?, nom: r.get(1)? }),
    )
    .map_err(|e| {
        if is_unique_violation(&e) {
            AppError::conflict(format!("Un motif de gaspillage nommé « {n} » existe déjà."))
        } else {
            AppError::from(e)
        }
    })
}

pub fn supprimer_motif_gaspillage(conn: &Connection, id: i64) -> AppResult<MotifGaspillageRecord> {
    let ex = obtenir_motif_gaspillage(conn, id)?;
    conn.execute("DELETE FROM motif_gaspillage WHERE id = ?1", params![id])
        .map_err(|e| {
            if is_fk_violation(&e) {
                AppError::conflict(format!(
                    "Impossible de supprimer le motif « {} » car il est utilisé par au moins un gaspillage.",
                    ex.nom
                ))
            } else {
                AppError::from(e)
            }
        })?;
    Ok(ex)
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FiltresRecoltesInput {
    pub variete_id: Option<i64>,
    pub culture_id: Option<i64>,
    pub plant_id: Option<i64>,
    pub groupe_id: Option<i64>,
    #[serde(rename = "type")]
    pub type_recolte: Option<String>,
    pub date_debut: Option<String>,
    pub date_fin: Option<String>,
    pub campagne_id: Option<i64>,
}

pub fn lister_recoltes(conn: &Connection, filtres: FiltresRecoltesInput) -> AppResult<Vec<RecolteEnrichie>> {
    if let Some(ref d) = filtres.date_debut { validate_iso_date(d)?; }
    if let Some(ref d) = filtres.date_fin { validate_iso_date(d)?; }
    if let (Some(a), Some(b)) = (&filtres.date_debut, &filtres.date_fin) {
        if a > b { return Err(AppError::validation("dateDebut doit être antérieure ou égale à dateFin.")); }
    }
    if let Some(ref t) = filtres.type_recolte {
        validate_enum(t, TYPES_RECOLTE, "Type de récolte")?;
    }

    let (dd, df) = resoudre_bornes_dates(conn, filtres.campagne_id, filtres.date_debut, filtres.date_fin)?;
    if let (Some(a), Some(b)) = (&dd, &df) {
        if a > b { return Ok(Vec::new()); }
    }

    let mut clauses = Vec::new();
    let mut values: Vec<rusqlite::types::Value> = Vec::new();
    if let Some(p) = filtres.plant_id { clauses.push("r.plant_id = ?".to_string()); values.push(p.into()); }
    if let Some(g) = filtres.groupe_id { clauses.push("r.groupe_id = ?".to_string()); values.push(g.into()); }
    if let Some(ref t) = filtres.type_recolte { clauses.push("r.type = ?".to_string()); values.push(t.clone().into()); }
    if let Some(ref d) = dd { clauses.push("r.date >= ?".to_string()); values.push(d.clone().into()); }
    if let Some(ref d) = df { clauses.push("r.date <= ?".to_string()); values.push(d.clone().into()); }

    let where_sql = if clauses.is_empty() { String::new() } else { format!("WHERE {}", clauses.join(" AND ")) };
    let sql = format!(
        "SELECT r.id, r.plant_id, r.groupe_id, r.date, r.quantite, r.type,
                p.variete_id AS p_vid, g.variete_id AS g_vid
         FROM recolte r
         LEFT JOIN plant p ON r.plant_id = p.id
         LEFT JOIN groupe_plants g ON r.groupe_id = g.id
         {where_sql}
         ORDER BY r.date DESC, r.id DESC"
    );
    let rows = conn
        .prepare(&sql)?
        .query_map(rusqlite::params_from_iter(values.iter()), |r| {
            Ok((
                RecolteRecord {
                    id: r.get("id")?,
                    plant_id: r.get("plant_id")?,
                    groupe_id: r.get("groupe_id")?,
                    date: r.get("date")?,
                    quantite: r.get("quantite")?,
                    type_recolte: r.get("type")?,
                },
                r.get::<_, Option<i64>>("p_vid")?,
                r.get::<_, Option<i64>>("g_vid")?,
            ))
        })?
        .collect::<Result<Vec<_>, _>>()?;

    if rows.is_empty() { return Ok(Vec::new()); }

    let var_map: HashMap<i64, (String, i64, String, String)> = conn
        .prepare("SELECT v.id, v.nom, c.id, c.nom, c.unite_recolte FROM variete v INNER JOIN culture c ON v.culture_id = c.id")?
        .query_map([], |r| Ok((r.get(0)?, (r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?))))?
        .collect::<Result<_, _>>()?;

    let mut out = Vec::new();
    for (rec, pv, gv) in rows {
        let Some(vid) = pv.or(gv) else { continue };
        let Some((vnom, cid, cnom, unite)) = var_map.get(&vid) else { continue };
        if let Some(fvid) = filtres.variete_id { if vid != fvid { continue; } }
        if let Some(fcid) = filtres.culture_id { if *cid != fcid { continue; } }
        out.push(RecolteEnrichie {
            cible_type: if rec.plant_id.is_some() { "plant".to_string() } else { "groupe".to_string() },
            recolte: rec,
            variete_id: vid,
            variete_nom: vnom.clone(),
            culture_id: *cid,
            culture_nom: cnom.clone(),
            unite_recolte: unite.clone(),
        });
    }
    Ok(out)
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EnregistrerRecolteInput {
    pub plant_id: Option<i64>,
    pub groupe_id: Option<i64>,
    pub date: Option<String>,
    pub quantite: f64,
    #[serde(rename = "type")]
    pub type_recolte: String,
    pub arracher_apres: Option<bool>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EnregistrerRecolteResult {
    pub recolte: RecolteRecord,
    pub unite_recolte: String,
    pub variete_nom: String,
    pub culture_nom: String,
    pub cible_etat_apres: String,
    pub arrachage: Option<Value>,
    pub journal_entry: JournalOperationRecord,
}

pub fn enregistrer_recolte(
    conn: &Connection,
    input: EnregistrerRecolteInput,
) -> AppResult<EnregistrerRecolteResult> {
    if input.plant_id.is_some() == input.groupe_id.is_some() {
        return Err(AppError::validation(
            "Une récolte doit cibler exactement un plant (plantId) OU un groupe de plants (groupeId), jamais les deux ni aucun.",
        ));
    }
    if !(input.quantite > 0.0 && input.quantite.is_finite()) {
        return Err(AppError::validation("La quantité récoltée doit être strictement positive."));
    }
    validate_enum(&input.type_recolte, TYPES_RECOLTE, "Type de récolte")?;
    let date = match input.date {
        Some(d) => { validate_iso_date(&d)?; d }
        None => today_iso(),
    };
    let arracher_apres = input.arracher_apres.unwrap_or(false);

    with_savepoint(conn, "sp_recolte", |tx| {
        if let Some(pid) = input.plant_id {
            let (etat, vnom, cnom, unite): (String, String, String, String) = tx
                .query_row(
                    "SELECT p.etat, v.nom, c.nom, c.unite_recolte
                     FROM plant p
                     INNER JOIN variete v ON p.variete_id = v.id
                     INNER JOIN culture c ON v.culture_id = c.id
                     WHERE p.id = ?1",
                    params![pid],
                    |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
                )
                .optional()?
                .ok_or_else(|| AppError::not_found(format!("Plant introuvable (id={pid}).")))?;

            if etat == "arraché" {
                return Err(AppError::invalid_transition(
                    format!("Impossible d'enregistrer une récolte sur le plant #{pid} car il est déjà arraché."),
                    Some(json!({ "plantId": pid, "etatCourant": etat })),
                ));
            }

            let created = tx.query_row(
                "INSERT INTO recolte (plant_id, groupe_id, date, quantite, type)
                 VALUES (?1, NULL, ?2, ?3, ?4)
                 RETURNING id, plant_id, groupe_id, date, quantite, type",
                params![pid, &date, input.quantite, &input.type_recolte],
                |r| Ok(RecolteRecord {
                    id: r.get(0)?, plant_id: r.get(1)?, groupe_id: r.get(2)?,
                    date: r.get(3)?, quantite: r.get(4)?, type_recolte: r.get(5)?,
                }),
            )?;

            let journal_entry = enregistrer_operation(
                tx,
                &date,
                "récolte",
                Some(&format!("Récolte ({}) sur le plant #{pid} ({vnom})", input.type_recolte)),
                Some(&format!("{} {unite}", input.quantite)),
                Some(&format!("recolte:{}", created.id)),
            )?;

            let mut arrachage = None;
            let mut etat_apres = etat;
            if arracher_apres {
                let res = enregistrer_arrachage_plant(
                    tx,
                    pid,
                    EnregistrerArrachageInput {
                        date: Some(date.clone()),
                        motif: Some("Récolte finale".to_string()),
                    },
                )?;
                etat_apres = res.plant.etat.clone();
                arrachage = Some(serde_json::to_value(res)?);
            }

            return Ok(EnregistrerRecolteResult {
                recolte: created,
                unite_recolte: unite,
                variete_nom: vnom,
                culture_nom: cnom,
                cible_etat_apres: etat_apres,
                arrachage,
                journal_entry,
            });
        }

        let gid = input.groupe_id.unwrap();
        let (etat, vnom, cnom, unite): (String, String, String, String) = tx
            .query_row(
                "SELECT g.etat, v.nom, c.nom, c.unite_recolte
                 FROM groupe_plants g
                 INNER JOIN variete v ON g.variete_id = v.id
                 INNER JOIN culture c ON v.culture_id = c.id
                 WHERE g.id = ?1",
                params![gid],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)),
            )
            .optional()?
            .ok_or_else(|| AppError::not_found(format!("Groupe de plants introuvable (id={gid}).")))?;

        if etat == "arraché" {
            return Err(AppError::invalid_transition(
                format!("Impossible d'enregistrer une récolte sur le groupe #{gid} car il est déjà arraché."),
                Some(json!({ "groupeId": gid, "etatCourant": etat })),
            ));
        }

        let created = tx.query_row(
            "INSERT INTO recolte (plant_id, groupe_id, date, quantite, type)
             VALUES (NULL, ?1, ?2, ?3, ?4)
             RETURNING id, plant_id, groupe_id, date, quantite, type",
            params![gid, &date, input.quantite, &input.type_recolte],
            |r| Ok(RecolteRecord {
                id: r.get(0)?, plant_id: r.get(1)?, groupe_id: r.get(2)?,
                date: r.get(3)?, quantite: r.get(4)?, type_recolte: r.get(5)?,
            }),
        )?;

        let journal_entry = enregistrer_operation(
            tx,
            &date,
            "récolte",
            Some(&format!("Récolte ({}) sur le groupe #{gid} ({vnom})", input.type_recolte)),
            Some(&format!("{} {unite}", input.quantite)),
            Some(&format!("recolte:{}", created.id)),
        )?;

        let mut arrachage = None;
        let mut etat_apres = etat;
        if arracher_apres {
            let res = enregistrer_arrachage_groupe(
                tx,
                gid,
                EnregistrerArrachageInput {
                    date: Some(date.clone()),
                    motif: Some("Récolte finale".to_string()),
                },
            )?;
            etat_apres = res.groupe.etat.clone();
            arrachage = Some(serde_json::to_value(res)?);
        }

        Ok(EnregistrerRecolteResult {
            recolte: created,
            unite_recolte: unite,
            variete_nom: vnom,
            culture_nom: cnom,
            cible_etat_apres: etat_apres,
            arrachage,
            journal_entry,
        })
    })
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FiltresGaspillagesInput {
    pub variete_id: Option<i64>,
    pub culture_id: Option<i64>,
    pub motif_id: Option<i64>,
    pub plant_id: Option<i64>,
    pub date_debut: Option<String>,
    pub date_fin: Option<String>,
    pub campagne_id: Option<i64>,
}

pub fn lister_gaspillages(conn: &Connection, filtres: FiltresGaspillagesInput) -> AppResult<Vec<GaspillageEnrichi>> {
    if let Some(ref d) = filtres.date_debut { validate_iso_date(d)?; }
    if let Some(ref d) = filtres.date_fin { validate_iso_date(d)?; }
    if let (Some(a), Some(b)) = (&filtres.date_debut, &filtres.date_fin) {
        if a > b { return Err(AppError::validation("dateDebut doit être antérieure ou égale à dateFin.")); }
    }
    let (dd, df) = resoudre_bornes_dates(conn, filtres.campagne_id, filtres.date_debut, filtres.date_fin)?;
    if let (Some(a), Some(b)) = (&dd, &df) {
        if a > b { return Ok(Vec::new()); }
    }

    let mut clauses = Vec::new();
    let mut values: Vec<rusqlite::types::Value> = Vec::new();
    if let Some(v) = filtres.variete_id { clauses.push("g.variete_id = ?".to_string()); values.push(v.into()); }
    if let Some(c) = filtres.culture_id { clauses.push("v.culture_id = ?".to_string()); values.push(c.into()); }
    if let Some(m) = filtres.motif_id { clauses.push("g.motif_id = ?".to_string()); values.push(m.into()); }
    if let Some(p) = filtres.plant_id { clauses.push("g.plant_id = ?".to_string()); values.push(p.into()); }
    if let Some(ref d) = dd { clauses.push("g.date >= ?".to_string()); values.push(d.clone().into()); }
    if let Some(ref d) = df { clauses.push("g.date <= ?".to_string()); values.push(d.clone().into()); }

    let where_sql = if clauses.is_empty() { String::new() } else { format!("WHERE {}", clauses.join(" AND ")) };
    let sql = format!(
        "SELECT g.id, g.date, g.variete_id, g.quantite, g.motif_id, g.plant_id,
                v.nom AS variete_nom, c.id AS culture_id, c.nom AS culture_nom, c.unite_recolte,
                m.nom AS motif_nom
         FROM gaspillage g
         INNER JOIN variete v ON g.variete_id = v.id
         INNER JOIN culture c ON v.culture_id = c.id
         INNER JOIN motif_gaspillage m ON g.motif_id = m.id
         {where_sql}
         ORDER BY g.date DESC, g.id DESC"
    );
    let mut stmt = conn.prepare(&sql)?;
    Ok(stmt
        .query_map(rusqlite::params_from_iter(values.iter()), |r| {
            Ok(GaspillageEnrichi {
                gaspillage: GaspillageRecord {
                    id: r.get("id")?,
                    date: r.get("date")?,
                    variete_id: r.get("variete_id")?,
                    quantite: r.get("quantite")?,
                    motif_id: r.get("motif_id")?,
                    plant_id: r.get("plant_id")?,
                },
                variete_nom: r.get("variete_nom")?,
                culture_id: r.get("culture_id")?,
                culture_nom: r.get("culture_nom")?,
                unite_recolte: r.get("unite_recolte")?,
                motif_nom: r.get("motif_nom")?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?)
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EnregistrerGaspillageInput {
    pub date: Option<String>,
    pub variete_id: i64,
    pub quantite: f64,
    pub motif_id: i64,
    pub plant_id: Option<i64>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EnregistrerGaspillageResult {
    pub gaspillage: GaspillageRecord,
    pub unite_recolte: String,
    pub variete_nom: String,
    pub culture_nom: String,
    pub motif_nom: String,
    pub journal_entry: JournalOperationRecord,
}

pub fn enregistrer_gaspillage(
    conn: &Connection,
    input: EnregistrerGaspillageInput,
) -> AppResult<EnregistrerGaspillageResult> {
    if !(input.quantite > 0.0 && input.quantite.is_finite()) {
        return Err(AppError::validation("La quantité gaspillée doit être strictement positive."));
    }
    let date = match input.date {
        Some(d) => { validate_iso_date(&d)?; d }
        None => today_iso(),
    };

    with_savepoint(conn, "sp_gaspillage", |tx| {
        let (vnom, cnom, unite): (String, String, String) = tx
            .query_row(
                "SELECT v.nom, c.nom, c.unite_recolte FROM variete v INNER JOIN culture c ON v.culture_id = c.id WHERE v.id = ?1",
                params![input.variete_id],
                |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)),
            )
            .optional()?
            .ok_or_else(|| AppError::not_found(format!("Variété introuvable (id={}).", input.variete_id)))?;

        let motif_nom: String = tx
            .query_row("SELECT nom FROM motif_gaspillage WHERE id = ?1", params![input.motif_id], |r| r.get(0))
            .optional()?
            .ok_or_else(|| AppError::not_found(format!("Motif de gaspillage introuvable (id={}).", input.motif_id)))?;

        if let Some(pid) = input.plant_id {
            let p_vid: i64 = tx
                .query_row("SELECT variete_id FROM plant WHERE id = ?1", params![pid], |r| r.get(0))
                .optional()?
                .ok_or_else(|| AppError::not_found(format!("Plant introuvable (id={pid}).")))?;
            if p_vid != input.variete_id {
                return Err(AppError::validation(format!(
                    "Le plant #{pid} n'appartient pas à la variété « {vnom} »."
                )));
            }
        }

        let created = tx.query_row(
            "INSERT INTO gaspillage (date, variete_id, quantite, motif_id, plant_id)
             VALUES (?1, ?2, ?3, ?4, ?5)
             RETURNING id, date, variete_id, quantite, motif_id, plant_id",
            params![&date, input.variete_id, input.quantite, input.motif_id, input.plant_id],
            |r| Ok(GaspillageRecord {
                id: r.get(0)?, date: r.get(1)?, variete_id: r.get(2)?,
                quantite: r.get(3)?, motif_id: r.get(4)?, plant_id: r.get(5)?,
            }),
        )?;

        let details = format!(
            "Gaspillage ({motif_nom}) — {vnom}{}",
            input.plant_id.map(|p| format!(" (plant #{p})")).unwrap_or_default()
        );
        let journal_entry = enregistrer_operation(
            tx,
            &date,
            "récolte",
            Some(&details),
            Some(&format!("{} {unite} perdu(s)", input.quantite)),
            Some(&format!("gaspillage:{}", created.id)),
        )?;

        Ok(EnregistrerGaspillageResult {
            gaspillage: created,
            unite_recolte: unite,
            variete_nom: vnom,
            culture_nom: cnom,
            motif_nom,
            journal_entry,
        })
    })
}
