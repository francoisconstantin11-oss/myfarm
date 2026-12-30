use std::collections::{HashMap, HashSet};
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};

use crate::db::with_savepoint;
use crate::error::{AppError, AppResult};
use crate::modules::plants::{construire_emplacements_map, EmplacementResume};
use crate::shared::ai::AIProvider;
use crate::shared::dates::{compare_numero_naturel, diff_jours_iso, today_iso, validate_iso_date};
use crate::shared::enums::{
    validate_enum, MODES_SEMIS, STATUTS_PLAN_SEMIS, STATUTS_VALIDATION, TYPES_EMPLACEMENT_ADAPTE,
};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlanSemisRecord {
    pub id: i64,
    pub variete_id: i64,
    pub date_prevue: String,
    pub mode: String,
    pub plateau_cible_id: Option<i64>,
    pub emplacement_cible_id: Option<i64>,
    pub quantite: i64,
    pub date_cible_germination: Option<String>,
    pub date_cible_recolte: Option<String>,
    pub statut: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlanSemisEnrichi {
    #[serde(flatten)]
    pub plan: PlanSemisRecord,
    pub variete_nom: String,
    pub culture_id: i64,
    pub culture_nom: String,
    pub plateau_cible_numero: Option<String>,
    pub emplacement_cible: Option<EmplacementResume>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlanOccupationRecord {
    pub id: i64,
    pub date_creation: String,
    pub instructions_texte: Option<String>,
    pub statut_validation: String,
    pub date_validation: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InstructionOccupationRecord {
    pub id: i64,
    pub plan_occupation_id: i64,
    pub variete_id: i64,
    pub emplacement_impose_id: Option<i64>,
    pub quantite_cible: i64,
    pub date_debut: String,
    pub date_fin: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AffectationOccupationRecord {
    pub id: i64,
    pub plan_occupation_id: i64,
    pub variete_id: i64,
    pub emplacement_id: i64,
    pub date_debut: String,
    pub date_fin: String,
    pub justification: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InstructionOccupationEnrichie {
    #[serde(flatten)]
    pub instruction: InstructionOccupationRecord,
    pub variete_nom: String,
    pub culture_id: i64,
    pub culture_nom: String,
    pub emplacement_impose: Option<EmplacementResume>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AffectationOccupationEnrichie {
    #[serde(flatten)]
    pub affectation: AffectationOccupationRecord,
    pub variete_nom: String,
    pub culture_id: i64,
    pub culture_nom: String,
    pub emplacement: EmplacementResume,
    pub emplacement_libelle: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlanOccupationDetail {
    #[serde(flatten)]
    pub plan: PlanOccupationRecord,
    pub instructions: Vec<InstructionOccupationEnrichie>,
    pub affectations: Vec<AffectationOccupationEnrichie>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EtapeSuccession {
    pub source: String,
    pub source_id: i64,
    pub variete_id: i64,
    pub variete_nom: String,
    pub culture_id: i64,
    pub culture_nom: String,
    pub date_debut: Option<String>,
    pub date_fin: Option<String>,
    pub en_cours: bool,
    pub etat: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SuccessionCulturesEmplacement {
    pub emplacement: EmplacementResume,
    pub etapes: Vec<EtapeSuccession>,
    pub enchainement: String,
    pub nombre_cultures: usize,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EcartPlanSemis {
    pub plan_semis_id: i64,
    pub variete_id: i64,
    pub variete_nom: String,
    pub culture_id: i64,
    pub culture_nom: String,
    pub mode: String,
    pub statut: String,
    pub plateau_cible_id: Option<i64>,
    pub plateau_cible_numero: Option<String>,
    pub emplacement_cible: Option<EmplacementResume>,
    pub date_prevue: String,
    pub date_reelle: Option<String>,
    pub ecart_jours_semis: Option<i64>,
    pub quantite_prevue: i64,
    pub quantite_reelle: i64,
    pub ecart_quantite: i64,
    pub cible_conforme: Option<bool>,
    pub date_cible_germination: Option<String>,
    pub date_reelle_germination: Option<String>,
    pub ecart_jours_germination: Option<i64>,
    pub date_cible_recolte: Option<String>,
    pub date_reelle_recolte: Option<String>,
    pub ecart_jours_recolte: Option<i64>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EcartRecolteResume {
    pub nombre_recoltes: usize,
    pub quantite_totale: f64,
    pub unite_recolte: String,
    pub premiere_date: Option<String>,
    pub derniere_date: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EcartAffectationOccupation {
    pub affectation_id: i64,
    pub plan_occupation_id: i64,
    pub variete_id: i64,
    pub variete_nom: String,
    pub culture_id: i64,
    pub culture_nom: String,
    pub emplacement: EmplacementResume,
    pub date_debut_prevue: String,
    pub date_fin_prevue: String,
    pub occupe: bool,
    pub variete_conforme: bool,
    pub statut_conformite: String,
    pub date_debut_reelle: Option<String>,
    pub date_fin_reelle: Option<String>,
    pub ecart_jours_debut: Option<i64>,
    pub ecart_jours_fin: Option<i64>,
    pub occupations_reelles: Vec<EtapeSuccession>,
    pub recoltes: EcartRecolteResume,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlanOccupationRefSummary {
    pub id: i64,
    pub date_creation: String,
    pub statut_validation: String,
    pub date_validation: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SyntheseEcarts {
    pub total_plans_semis: usize,
    pub plans_semis_realises: usize,
    pub plans_semis_avec_reel: usize,
    pub ecart_moyen_jours_semis: Option<f64>,
    pub total_affectations: usize,
    pub affectations_conformes: usize,
    pub affectations_variete_differente: usize,
    pub affectations_non_occupees: usize,
    pub total_recoltes_enregistrees: usize,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SuiviEcartsResultat {
    pub ecarts_semis: Vec<EcartPlanSemis>,
    pub plan_occupation_reference: Option<PlanOccupationRefSummary>,
    pub ecarts_occupation: Vec<EcartAffectationOccupation>,
    pub synthese: SyntheseEcarts,
}

const MOIS_ABREGES_FR: &[&str] = &[
    "janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc.",
];

fn formater_periode_succession(dd: Option<&str>, df: Option<&str>) -> String {
    let fmt = |d: &str| -> (String, String) {
        let annee = d.get(0..4).unwrap_or("").to_string();
        let m_idx = d.get(5..7).and_then(|s| s.parse::<usize>().ok()).unwrap_or(1).saturating_sub(1);
        let mois = MOIS_ABREGES_FR.get(m_idx).copied().unwrap_or("").to_string();
        (mois, annee)
    };
    match (dd, df) {
        (None, None) => "dates inconnues".to_string(),
        (Some(a), None) => {
            let (m, y) = fmt(a);
            format!("{m} {y}–en cours")
        }
        (None, Some(b)) => {
            let (m, y) = fmt(b);
            format!("?–{m} {y}")
        }
        (Some(a), Some(b)) => {
            let (m1, y1) = fmt(a);
            let (m2, y2) = fmt(b);
            if y1 == y2 {
                if m1 == m2 { format!("{m1} {y1}") } else { format!("{m1}–{m2} {y1}") }
            } else {
                format!("{m1} {y1}–{m2} {y2}")
            }
        }
    }
}

#[derive(Clone)]
struct VarInfo {
    nom: String,
    culture_id: i64,
    culture_nom: String,
    unite_recolte: String,
}

fn charger_varietes_map(conn: &Connection) -> AppResult<HashMap<i64, VarInfo>> {
    Ok(conn
        .prepare("SELECT v.id, v.nom, c.id, c.nom, c.unite_recolte FROM variete v INNER JOIN culture c ON v.culture_id = c.id")?
        .query_map([], |r| {
            Ok((
                r.get::<_, i64>(0)?,
                VarInfo {
                    nom: r.get(1)?,
                    culture_id: r.get(2)?,
                    culture_nom: r.get(3)?,
                    unite_recolte: r.get(4)?,
                },
            ))
        })?
        .collect::<Result<_, _>>()?)
}

fn map_plan_semis(r: &rusqlite::Row<'_>) -> rusqlite::Result<PlanSemisRecord> {
    Ok(PlanSemisRecord {
        id: r.get("id")?,
        variete_id: r.get("variete_id")?,
        date_prevue: r.get("date_prevue")?,
        mode: r.get("mode")?,
        plateau_cible_id: r.get("plateau_cible_id")?,
        emplacement_cible_id: r.get("emplacement_cible_id")?,
        quantite: r.get("quantite")?,
        date_cible_germination: r.get("date_cible_germination")?,
        date_cible_recolte: r.get("date_cible_recolte")?,
        statut: r.get("statut")?,
    })
}

fn map_plan_occ(r: &rusqlite::Row<'_>) -> rusqlite::Result<PlanOccupationRecord> {
    Ok(PlanOccupationRecord {
        id: r.get("id")?,
        date_creation: r.get("date_creation")?,
        instructions_texte: r.get("instructions_texte")?,
        statut_validation: r.get("statut_validation")?,
        date_validation: r.get("date_validation")?,
    })
}

fn map_instr(r: &rusqlite::Row<'_>) -> rusqlite::Result<InstructionOccupationRecord> {
    Ok(InstructionOccupationRecord {
        id: r.get("id")?,
        plan_occupation_id: r.get("plan_occupation_id")?,
        variete_id: r.get("variete_id")?,
        emplacement_impose_id: r.get("emplacement_impose_id")?,
        quantite_cible: r.get("quantite_cible")?,
        date_debut: r.get("date_debut")?,
        date_fin: r.get("date_fin")?,
    })
}

fn map_aff(r: &rusqlite::Row<'_>) -> rusqlite::Result<AffectationOccupationRecord> {
    Ok(AffectationOccupationRecord {
        id: r.get("id")?,
        plan_occupation_id: r.get("plan_occupation_id")?,
        variete_id: r.get("variete_id")?,
        emplacement_id: r.get("emplacement_id")?,
        date_debut: r.get("date_debut")?,
        date_fin: r.get("date_fin")?,
        justification: r.get("justification")?,
    })
}

fn enrichir_plans_semis(conn: &Connection, rows: Vec<PlanSemisRecord>) -> AppResult<Vec<PlanSemisEnrichi>> {
    if rows.is_empty() { return Ok(Vec::new()); }
    let var_map = charger_varietes_map(conn)?;
    let plateaux_map: HashMap<i64, String> = conn
        .prepare("SELECT id, numero FROM plateau_semis")?
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?
        .collect::<Result<_, _>>()?;
    let emp_ids: Vec<i64> = rows.iter().filter_map(|r| r.emplacement_cible_id).collect::<HashSet<_>>().into_iter().collect();
    let emp_map = construire_emplacements_map(conn, Some(&emp_ids))?;

    Ok(rows
        .into_iter()
        .map(|row| {
            let vi = var_map.get(&row.variete_id);
            let pnum = row.plateau_cible_id.and_then(|id| plateaux_map.get(&id).cloned());
            let ec = row.emplacement_cible_id.and_then(|id| emp_map.get(&id).cloned());
            PlanSemisEnrichi {
                variete_nom: vi.map(|v| v.nom.clone()).unwrap_or_else(|| format!("Variété #{}", row.variete_id)),
                culture_id: vi.map(|v| v.culture_id).unwrap_or(0),
                culture_nom: vi.map(|v| v.culture_nom.clone()).unwrap_or_else(|| "Culture inconnue".to_string()),
                plateau_cible_numero: pnum,
                emplacement_cible: ec,
                plan: row,
            }
        })
        .collect())
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FiltresCalendrierSemisInput {
    pub statut: Option<String>,
    pub variete_id: Option<i64>,
    pub mode: Option<String>,
    pub date_debut: Option<String>,
    pub date_fin: Option<String>,
}

pub fn consulter_calendrier_semis(
    conn: &Connection,
    f: FiltresCalendrierSemisInput,
) -> AppResult<Vec<PlanSemisEnrichi>> {
    if let Some(ref d) = f.date_debut { validate_iso_date(d)?; }
    if let Some(ref d) = f.date_fin { validate_iso_date(d)?; }
    if let (Some(a), Some(b)) = (&f.date_debut, &f.date_fin) {
        if a > b { return Err(AppError::validation("dateDebut doit être antérieure ou égale à dateFin.")); }
    }
    let mut clauses = Vec::new();
    let mut vals: Vec<rusqlite::types::Value> = Vec::new();
    if let Some(ref s) = f.statut { validate_enum(s, STATUTS_PLAN_SEMIS, "Statut")?; clauses.push("statut = ?".to_string()); vals.push(s.clone().into()); }
    if let Some(v) = f.variete_id { clauses.push("variete_id = ?".to_string()); vals.push(v.into()); }
    if let Some(ref m) = f.mode { validate_enum(m, MODES_SEMIS, "Mode")?; clauses.push("mode = ?".to_string()); vals.push(m.clone().into()); }
    if let Some(ref d) = f.date_debut { clauses.push("date_prevue >= ?".to_string()); vals.push(d.clone().into()); }
    if let Some(ref d) = f.date_fin { clauses.push("date_prevue <= ?".to_string()); vals.push(d.clone().into()); }
    let where_sql = if clauses.is_empty() { String::new() } else { format!("WHERE {}", clauses.join(" AND ")) };
    let sql = format!(
        "SELECT id, variete_id, date_prevue, mode, plateau_cible_id, emplacement_cible_id,
                quantite, date_cible_germination, date_cible_recolte, statut
         FROM plan_semis {where_sql} ORDER BY date_prevue ASC, id ASC"
    );
    let rows = conn
        .prepare(&sql)?
        .query_map(rusqlite::params_from_iter(vals.iter()), map_plan_semis)?
        .collect::<Result<Vec<_>, _>>()?;
    enrichir_plans_semis(conn, rows)
}

pub fn obtenir_plan_semis(conn: &Connection, id: i64) -> AppResult<PlanSemisEnrichi> {
    let row = conn
        .query_row(
            "SELECT id, variete_id, date_prevue, mode, plateau_cible_id, emplacement_cible_id,
                    quantite, date_cible_germination, date_cible_recolte, statut
             FROM plan_semis WHERE id = ?1",
            params![id],
            map_plan_semis,
        )
        .optional()?
        .ok_or_else(|| AppError::not_found(format!("Plan de semis introuvable (id={id}).")))?;
    Ok(enrichir_plans_semis(conn, vec![row])?.remove(0))
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreerPlanSemisInput {
    pub variete_id: i64,
    pub date_prevue: String,
    pub mode: String,
    pub plateau_cible_id: Option<i64>,
    pub emplacement_cible_id: Option<i64>,
    pub quantite: i64,
    pub date_cible_germination: Option<String>,
    pub date_cible_recolte: Option<String>,
}

fn valider_plan_semis_coherence(
    conn: &Connection,
    variete_id: i64,
    date_prevue: &str,
    mode: &str,
    plateau_cible_id: Option<i64>,
    emplacement_cible_id: Option<i64>,
    quantite: i64,
    date_cible_germ: Option<&str>,
    date_cible_rec: Option<&str>,
) -> AppResult<()> {
    validate_iso_date(date_prevue)?;
    validate_enum(mode, MODES_SEMIS, "Mode de semis")?;
    if quantite < 1 {
        return Err(AppError::validation("La quantité doit être strictement positive."));
    }
    if let Some(d) = date_cible_germ {
        validate_iso_date(d)?;
        if d < date_prevue {
            return Err(AppError::validation("La date cible de germination ne peut pas être antérieure à la date prévue du semis."));
        }
    }
    if let Some(d) = date_cible_rec {
        validate_iso_date(d)?;
        if d < date_prevue {
            return Err(AppError::validation("La date cible de récolte ne peut pas être antérieure à la date prévue du semis."));
        }
    }
    if let (Some(g), Some(r)) = (date_cible_germ, date_cible_rec) {
        if r < g {
            return Err(AppError::validation("La date cible de récolte ne peut pas être antérieure à la date cible de germination."));
        }
    }

    if mode == "plateau" {
        if plateau_cible_id.is_none() {
            return Err(AppError::validation("plateauCibleId est obligatoire lorsque le mode de semis est « plateau »."));
        }
        if emplacement_cible_id.is_some() {
            return Err(AppError::validation("emplacementCibleId doit être null lorsque le mode de semis est « plateau »."));
        }
    } else {
        if emplacement_cible_id.is_none() {
            return Err(AppError::validation("emplacementCibleId est obligatoire lorsque le mode de semis est « direct »."));
        }
        if plateau_cible_id.is_some() {
            return Err(AppError::validation("plateauCibleId doit être null lorsque le mode de semis est « direct »."));
        }
    }

    if conn.query_row("SELECT id FROM variete WHERE id = ?1", params![variete_id], |r| r.get::<_, i64>(0)).optional()?.is_none() {
        return Err(AppError::not_found(format!("Variété introuvable (id={variete_id}).")));
    }
    if let Some(pid) = plateau_cible_id {
        if conn.query_row("SELECT id FROM plateau_semis WHERE id = ?1", params![pid], |r| r.get::<_, i64>(0)).optional()?.is_none() {
            return Err(AppError::not_found(format!("Plateau de semis introuvable (id={pid}).")));
        }
    }
    if let Some(eid) = emplacement_cible_id {
        let etype: String = conn
            .query_row("SELECT type FROM emplacement WHERE id = ?1", params![eid], |r| r.get(0))
            .optional()?
            .ok_or_else(|| AppError::not_found(format!("Emplacement introuvable (id={eid}).")))?;
        if etype != "zone de bac" && etype != "seau" {
            return Err(AppError::validation(format!(
                "L'emplacement #{eid} de type « {etype} » n'est pas autorisé pour un plan de semis direct (types autorisés : zone de bac, seau)."
            )));
        }
    }
    Ok(())
}

pub fn creer_plan_semis(conn: &Connection, input: CreerPlanSemisInput) -> AppResult<PlanSemisEnrichi> {
    with_savepoint(conn, "sp_creer_ps", |tx| {
        valider_plan_semis_coherence(
            tx,
            input.variete_id,
            &input.date_prevue,
            &input.mode,
            input.plateau_cible_id,
            input.emplacement_cible_id,
            input.quantite,
            input.date_cible_germination.as_deref(),
            input.date_cible_recolte.as_deref(),
        )?;
        let id: i64 = tx.query_row(
            "INSERT INTO plan_semis
             (variete_id, date_prevue, mode, plateau_cible_id, emplacement_cible_id, quantite,
              date_cible_germination, date_cible_recolte, statut)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 'planifié')
             RETURNING id",
            params![
                input.variete_id,
                &input.date_prevue,
                &input.mode,
                input.plateau_cible_id,
                input.emplacement_cible_id,
                input.quantite,
                &input.date_cible_germination,
                &input.date_cible_recolte,
            ],
            |r| r.get(0),
        )?;
        obtenir_plan_semis(tx, id)
    })
}

pub fn modifier_plan_semis(conn: &Connection, id: i64, body: &Value) -> AppResult<PlanSemisEnrichi> {
    let obj = body.as_object().ok_or_else(|| AppError::validation("Objet JSON attendu."))?;
    if obj.is_empty() {
        return Err(AppError::validation("Au moins un champ doit être fourni pour modifier le plan de semis."));
    }
    with_savepoint(conn, "sp_mod_ps", |tx| {
        let ex = tx
            .query_row(
                "SELECT id, variete_id, date_prevue, mode, plateau_cible_id, emplacement_cible_id,
                        quantite, date_cible_germination, date_cible_recolte, statut
                 FROM plan_semis WHERE id = ?1",
                params![id],
                map_plan_semis,
            )
            .optional()?
            .ok_or_else(|| AppError::not_found(format!("Plan de semis introuvable (id={id}).")))?;

        let next_var = obj.get("varieteId").and_then(|v| v.as_i64()).unwrap_or(ex.variete_id);
        let next_dp = obj.get("datePrevue").and_then(|v| v.as_str()).map(String::from).unwrap_or(ex.date_prevue);
        let mode_changed = obj.get("mode").and_then(|v| v.as_str()).is_some_and(|m| m != ex.mode);
        let next_mode = obj.get("mode").and_then(|v| v.as_str()).map(String::from).unwrap_or(ex.mode);
        let next_qte = obj.get("quantite").and_then(|v| v.as_i64()).unwrap_or(ex.quantite);
        let next_dg = match obj.get("dateCibleGermination") {
            Some(v) if v.is_null() => None,
            Some(v) => v.as_str().map(String::from),
            None => ex.date_cible_germination,
        };
        let next_dr = match obj.get("dateCibleRecolte") {
            Some(v) if v.is_null() => None,
            Some(v) => v.as_str().map(String::from),
            None => ex.date_cible_recolte,
        };

        let (next_pid, next_eid) = if mode_changed {
            if next_mode == "plateau" {
                if obj.get("emplacementCibleId").is_some_and(|v| !v.is_null()) {
                    return Err(AppError::validation("emplacementCibleId doit être null lorsque le mode de semis est « plateau »."));
                }
                (obj.get("plateauCibleId").and_then(|v| v.as_i64()), None)
            } else {
                if obj.get("plateauCibleId").is_some_and(|v| !v.is_null()) {
                    return Err(AppError::validation("plateauCibleId doit être null lorsque le mode de semis est « direct »."));
                }
                (None, obj.get("emplacementCibleId").and_then(|v| v.as_i64()))
            }
        } else {
            let pid = match obj.get("plateauCibleId") {
                Some(v) if v.is_null() => None,
                Some(v) => v.as_i64(),
                None => ex.plateau_cible_id,
            };
            let eid = match obj.get("emplacementCibleId") {
                Some(v) if v.is_null() => None,
                Some(v) => v.as_i64(),
                None => ex.emplacement_cible_id,
            };
            (pid, eid)
        };

        valider_plan_semis_coherence(
            tx,
            next_var,
            &next_dp,
            &next_mode,
            next_pid,
            next_eid,
            next_qte,
            next_dg.as_deref(),
            next_dr.as_deref(),
        )?;

        tx.execute(
            "UPDATE plan_semis
             SET variete_id=?1, date_prevue=?2, mode=?3, plateau_cible_id=?4, emplacement_cible_id=?5,
                 quantite=?6, date_cible_germination=?7, date_cible_recolte=?8
             WHERE id=?9",
            params![next_var, next_dp, next_mode, next_pid, next_eid, next_qte, next_dg, next_dr, id],
        )?;
        obtenir_plan_semis(tx, id)
    })
}

pub fn changer_statut_plan_semis(conn: &Connection, id: i64, statut: &str) -> AppResult<PlanSemisEnrichi> {
    validate_enum(statut, STATUTS_PLAN_SEMIS, "Statut")?;
    with_savepoint(conn, "sp_statut_ps", |tx| {
        let cur: String = tx
            .query_row("SELECT statut FROM plan_semis WHERE id = ?1", params![id], |r| r.get(0))
            .optional()?
            .ok_or_else(|| AppError::not_found(format!("Plan de semis introuvable (id={id}).")))?;
        let ok = cur == "planifié" && (statut == "réalisé" || statut == "annulé");
        if !ok {
            return Err(AppError::invalid_transition(
                format!("Transition interdite pour le plan de semis #{id} : « {cur} » → « {statut} ». Seule la transition planifié → réalisé | annulé est autorisée."),
                Some(json!({ "planSemisId": id, "de": cur, "vers": statut })),
            ));
        }
        tx.execute("UPDATE plan_semis SET statut = ?1 WHERE id = ?2", params![statut, id])?;
        obtenir_plan_semis(tx, id)
    })
}

pub fn supprimer_plan_semis(conn: &Connection, id: i64) -> AppResult<PlanSemisEnrichi> {
    with_savepoint(conn, "sp_del_ps", |tx| {
        let ex = obtenir_plan_semis(tx, id)?;
        tx.execute("DELETE FROM plan_semis WHERE id = ?1", params![id])?;
        Ok(ex)
    })
}

// ============================================================================
// Plans d'occupation (F-PA-02 / F-PA-03 / F-PA-04 / F-PA-08 / F-PA-09 / F-PA-10)
// ============================================================================

fn enrichir_plans_occupation(conn: &Connection, plans: Vec<PlanOccupationRecord>) -> AppResult<Vec<PlanOccupationDetail>> {
    if plans.is_empty() { return Ok(Vec::new()); }
    let plan_ids: Vec<i64> = plans.iter().map(|p| p.id).collect();
    let ph = vec!["?"; plan_ids.len()].join(",");
    let vals: Vec<rusqlite::types::Value> = plan_ids.iter().map(|&i| i.into()).collect();

    let instrs = conn
        .prepare(&format!(
            "SELECT id, plan_occupation_id, variete_id, emplacement_impose_id, quantite_cible, date_debut, date_fin
             FROM instruction_occupation WHERE plan_occupation_id IN ({ph}) ORDER BY date_debut ASC, id ASC"
        ))?
        .query_map(rusqlite::params_from_iter(vals.iter()), map_instr)?
        .collect::<Result<Vec<_>, _>>()?;

    let affs = conn
        .prepare(&format!(
            "SELECT id, plan_occupation_id, variete_id, emplacement_id, date_debut, date_fin, justification
             FROM affectation_occupation WHERE plan_occupation_id IN ({ph}) ORDER BY date_debut ASC, emplacement_id ASC, id ASC"
        ))?
        .query_map(rusqlite::params_from_iter(vals.iter()), map_aff)?
        .collect::<Result<Vec<_>, _>>()?;

    let var_map = charger_varietes_map(conn)?;
    let mut emp_ids = HashSet::new();
    for i in &instrs {
        if let Some(eid) = i.emplacement_impose_id { emp_ids.insert(eid); }
    }
    for a in &affs { emp_ids.insert(a.emplacement_id); }
    let emp_vec: Vec<i64> = emp_ids.into_iter().collect();
    let emp_map = construire_emplacements_map(conn, Some(&emp_vec))?;

    let mut instr_by_p: HashMap<i64, Vec<InstructionOccupationEnrichie>> = HashMap::new();
    for i in instrs {
        let vi = var_map.get(&i.variete_id);
        let ei = i.emplacement_impose_id.and_then(|id| emp_map.get(&id).cloned());
        let pid = i.plan_occupation_id;
        instr_by_p.entry(pid).or_default().push(InstructionOccupationEnrichie {
            variete_nom: vi.map(|v| v.nom.clone()).unwrap_or_else(|| format!("Variété #{}", i.variete_id)),
            culture_id: vi.map(|v| v.culture_id).unwrap_or(0),
            culture_nom: vi.map(|v| v.culture_nom.clone()).unwrap_or_else(|| "Culture inconnue".to_string()),
            emplacement_impose: ei,
            instruction: i,
        });
    }

    let mut aff_by_p: HashMap<i64, Vec<AffectationOccupationEnrichie>> = HashMap::new();
    for a in affs {
        let vi = var_map.get(&a.variete_id);
        let emp = emp_map.get(&a.emplacement_id).cloned().unwrap_or(EmplacementResume {
            id: a.emplacement_id,
            emp_type: "godet".to_string(),
            tour_id: None, tour_numero: None, bac_id: None, bac_numero: None,
            plateau_id: None, plateau_numero: None, position: None, nom: None, ordre: None,
            libelle: format!("Emplacement #{}", a.emplacement_id),
        });
        let pid = a.plan_occupation_id;
        aff_by_p.entry(pid).or_default().push(AffectationOccupationEnrichie {
            variete_nom: vi.map(|v| v.nom.clone()).unwrap_or_else(|| format!("Variété #{}", a.variete_id)),
            culture_id: vi.map(|v| v.culture_id).unwrap_or(0),
            culture_nom: vi.map(|v| v.culture_nom.clone()).unwrap_or_else(|| "Culture inconnue".to_string()),
            emplacement_libelle: emp.libelle.clone(),
            emplacement: emp,
            affectation: a,
        });
    }

    Ok(plans
        .into_iter()
        .map(|p| {
            let pid = p.id;
            PlanOccupationDetail {
                plan: p,
                instructions: instr_by_p.remove(&pid).unwrap_or_default(),
                affectations: aff_by_p.remove(&pid).unwrap_or_default(),
            }
        })
        .collect())
}

pub fn lister_plans_occupation(
    conn: &Connection,
    statut_validation: Option<&str>,
) -> AppResult<Vec<PlanOccupationDetail>> {
    let plans = if let Some(s) = statut_validation {
        validate_enum(s, STATUTS_VALIDATION, "Statut de validation")?;
        conn.prepare(
            "SELECT id, date_creation, instructions_texte, statut_validation, date_validation
             FROM plan_occupation WHERE statut_validation = ?1 ORDER BY date_creation DESC, id DESC",
        )?
        .query_map(params![s], map_plan_occ)?
        .collect::<Result<Vec<_>, _>>()?
    } else {
        conn.prepare(
            "SELECT id, date_creation, instructions_texte, statut_validation, date_validation
             FROM plan_occupation ORDER BY date_creation DESC, id DESC",
        )?
        .query_map([], map_plan_occ)?
        .collect::<Result<Vec<_>, _>>()?
    };
    enrichir_plans_occupation(conn, plans)
}

pub fn obtenir_plan_occupation(conn: &Connection, id: i64) -> AppResult<PlanOccupationDetail> {
    let p = conn
        .query_row(
            "SELECT id, date_creation, instructions_texte, statut_validation, date_validation
             FROM plan_occupation WHERE id = ?1",
            params![id],
            map_plan_occ,
        )
        .optional()?
        .ok_or_else(|| AppError::not_found(format!("Plan d'occupation introuvable (id={id}).")))?;
    Ok(enrichir_plans_occupation(conn, vec![p])?.remove(0))
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InstructionInput {
    pub variete_id: i64,
    pub emplacement_impose_id: Option<i64>,
    pub quantite_cible: i64,
    pub date_debut: String,
    pub date_fin: String,
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreerPlanOccupationInput {
    pub date_creation: Option<String>,
    pub instructions_texte: Option<String>,
    #[serde(default)]
    pub instructions: Vec<InstructionInput>,
}

fn valider_instructions_occ(conn: &Connection, instrs: &[InstructionInput]) -> AppResult<()> {
    for i in instrs {
        if i.quantite_cible < 1 {
            return Err(AppError::validation("La quantité cible doit être strictement positive."));
        }
        validate_iso_date(&i.date_debut)?;
        validate_iso_date(&i.date_fin)?;
        if i.date_debut > i.date_fin {
            return Err(AppError::validation("dateDebut doit être antérieure ou égale à dateFin."));
        }
        if conn.query_row("SELECT id FROM variete WHERE id = ?1", params![i.variete_id], |r| r.get::<_, i64>(0)).optional()?.is_none() {
            return Err(AppError::not_found(format!("Variété introuvable (id={}).", i.variete_id)));
        }
        if let Some(eid) = i.emplacement_impose_id {
            let etype: String = conn
                .query_row("SELECT type FROM emplacement WHERE id = ?1", params![eid], |r| r.get(0))
                .optional()?
                .ok_or_else(|| AppError::not_found(format!("Emplacement introuvable (id={eid}).")))?;
            if !TYPES_EMPLACEMENT_ADAPTE.contains(&etype.as_str()) {
                return Err(AppError::validation(format!(
                    "L'emplacement #{eid} de type « {etype} » n'est pas autorisé pour une instruction d'occupation."
                )));
            }
        }
    }
    Ok(())
}

pub fn creer_plan_occupation(conn: &Connection, input: CreerPlanOccupationInput) -> AppResult<PlanOccupationDetail> {
    let dc = match input.date_creation {
        Some(d) => { validate_iso_date(&d)?; d }
        None => today_iso(),
    };
    let texte = input.instructions_texte.as_deref().map(str::trim).filter(|s| !s.is_empty());

    with_savepoint(conn, "sp_creer_po", |tx| {
        valider_instructions_occ(tx, &input.instructions)?;
        let pid: i64 = tx.query_row(
            "INSERT INTO plan_occupation (date_creation, instructions_texte, statut_validation, date_validation)
             VALUES (?1, ?2, 'en attente', NULL) RETURNING id",
            params![dc, texte],
            |r| r.get(0),
        )?;
        for instr in &input.instructions {
            tx.execute(
                "INSERT INTO instruction_occupation
                 (plan_occupation_id, variete_id, emplacement_impose_id, quantite_cible, date_debut, date_fin)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                params![pid, instr.variete_id, instr.emplacement_impose_id, instr.quantite_cible, &instr.date_debut, &instr.date_fin],
            )?;
        }
        obtenir_plan_occupation(tx, pid)
    })
}

pub fn modifier_instructions_occupation(
    conn: &Connection,
    plan_id: i64,
    body: &Value,
) -> AppResult<PlanOccupationDetail> {
    let obj = body.as_object().ok_or_else(|| AppError::validation("Objet JSON attendu."))?;
    if !obj.contains_key("instructionsTexte") && !obj.contains_key("instructions") {
        return Err(AppError::validation(
            "Au moins instructionsTexte ou instructions doit être fourni pour modifier le plan d'occupation.",
        ));
    }

    with_savepoint(conn, "sp_mod_po", |tx| {
        let statut: String = tx
            .query_row("SELECT statut_validation FROM plan_occupation WHERE id = ?1", params![plan_id], |r| r.get(0))
            .optional()?
            .ok_or_else(|| AppError::not_found(format!("Plan d'occupation introuvable (id={plan_id}).")))?;
        if statut != "en attente" {
            return Err(AppError::conflict_with_details(
                format!("Impossible de modifier les instructions du plan d'occupation #{plan_id} : statut actuel « {statut} » (doit être « en attente »)."),
                json!({ "planOccupationId": plan_id, "statutValidation": statut }),
            ));
        }

        if let Some(v) = obj.get("instructionsTexte") {
            let txt = if v.is_null() {
                None
            } else {
                v.as_str().map(|s| s.trim().to_string()).filter(|s| !s.is_empty())
            };
            tx.execute(
                "UPDATE plan_occupation SET instructions_texte = ?1 WHERE id = ?2",
                params![txt, plan_id],
            )?;
        }

        if let Some(v) = obj.get("instructions") {
            let instrs: Vec<InstructionInput> = serde_json::from_value(v.clone())?;
            valider_instructions_occ(tx, &instrs)?;
            tx.execute("DELETE FROM instruction_occupation WHERE plan_occupation_id = ?1", params![plan_id])?;
            for instr in &instrs {
                tx.execute(
                    "INSERT INTO instruction_occupation
                     (plan_occupation_id, variete_id, emplacement_impose_id, quantite_cible, date_debut, date_fin)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
                    params![plan_id, instr.variete_id, instr.emplacement_impose_id, instr.quantite_cible, &instr.date_debut, &instr.date_fin],
                )?;
            }
        }
        obtenir_plan_occupation(tx, plan_id)
    })
}

fn periodes_chevauchent_strict(da: &str, fa: &str, db: &str, fb: &str) -> bool {
    if da == db && fa == fb {
        return true;
    }
    da < fb && fa > db
}

fn verifier_capacite_godet_plan(
    conn: &Connection,
    plan_id: i64,
    emp_id: i64,
    dd: &str,
    df: &str,
    exclude_aff_id: Option<i64>,
) -> AppResult<()> {
    let existantes: Vec<(i64, String, String)> = conn
        .prepare("SELECT id, date_debut, date_fin FROM affectation_occupation WHERE plan_occupation_id = ?1 AND emplacement_id = ?2")?
        .query_map(params![plan_id, emp_id], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))?
        .collect::<Result<Vec<_>, _>>()?;

    for (aid, ad, af) in existantes {
        if exclude_aff_id == Some(aid) { continue; }
        if periodes_chevauchent_strict(&ad, &af, dd, df) {
            return Err(AppError::capacity(
                format!("Le godet #{emp_id} est déjà affecté sur une période chevauchante ({ad} → {af}, affectation #{aid})."),
                Some(json!({
                    "emplacementId": emp_id,
                    "affectationEnConflitId": aid,
                    "periodeExistante": { "debut": ad, "fin": af },
                    "periodeDemandee": { "debut": dd, "fin": df }
                })),
            ));
        }
    }
    Ok(())
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AjusterAffectationResult {
    pub affectation: AffectationOccupationEnrichie,
    pub plan: PlanOccupationDetail,
}

pub fn ajuster_affectations_plan(
    conn: &Connection,
    plan_id: i64,
    action: &str,
    body: &Value,
) -> AppResult<AjusterAffectationResult> {
    with_savepoint(conn, "sp_ajust_aff", |tx| {
        let statut: String = tx
            .query_row("SELECT statut_validation FROM plan_occupation WHERE id = ?1", params![plan_id], |r| r.get(0))
            .optional()?
            .ok_or_else(|| AppError::not_found(format!("Plan d'occupation introuvable (id={plan_id}).")))?;
        if statut != "en attente" {
            return Err(AppError::conflict_with_details(
                format!("Ajustement interdit sur le plan d'occupation #{plan_id} : le plan est « {statut} » (l'ajustement n'est autorisé qu'en statut « en attente »)."),
                json!({ "planOccupationId": plan_id, "statutValidation": statut }),
            ));
        }

        match action {
            "creer" => {
                let vid = body.get("varieteId").and_then(|v| v.as_i64()).ok_or_else(|| AppError::validation("varieteId obligatoire."))?;
                let eid = body.get("emplacementId").and_then(|v| v.as_i64()).ok_or_else(|| AppError::validation("emplacementId obligatoire."))?;
                let dd = body.get("dateDebut").and_then(|v| v.as_str()).ok_or_else(|| AppError::validation("dateDebut obligatoire."))?;
                let df = body.get("dateFin").and_then(|v| v.as_str()).ok_or_else(|| AppError::validation("dateFin obligatoire."))?;
                validate_iso_date(dd)?;
                validate_iso_date(df)?;
                if dd > df { return Err(AppError::validation("dateDebut doit être antérieure ou égale à dateFin.")); }
                let justif = body.get("justification").and_then(|v| v.as_str()).map(str::trim).filter(|s| !s.is_empty());

                if tx.query_row("SELECT id FROM variete WHERE id = ?1", params![vid], |r| r.get::<_, i64>(0)).optional()?.is_none() {
                    return Err(AppError::not_found(format!("Variété introuvable (id={vid}).")));
                }
                let etype: String = tx
                    .query_row("SELECT type FROM emplacement WHERE id = ?1", params![eid], |r| r.get(0))
                    .optional()?
                    .ok_or_else(|| AppError::not_found(format!("Emplacement introuvable (id={eid}).")))?;
                if !TYPES_EMPLACEMENT_ADAPTE.contains(&etype.as_str()) {
                    return Err(AppError::validation(format!("Type d'emplacement « {etype} » interdit.")));
                }
                if etype == "godet" {
                    verifier_capacite_godet_plan(tx, plan_id, eid, dd, df, None)?;
                }

                let aid: i64 = tx.query_row(
                    "INSERT INTO affectation_occupation (plan_occupation_id, variete_id, emplacement_id, date_debut, date_fin, justification)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6) RETURNING id",
                    params![plan_id, vid, eid, dd, df, justif],
                    |r| r.get(0),
                )?;
                let plan = obtenir_plan_occupation(tx, plan_id)?;
                let aff = plan.affectations.iter().find(|a| a.affectation.id == aid).cloned().unwrap();
                Ok(AjusterAffectationResult { affectation: aff, plan })
            }
            "modifier" => {
                let aid = body.get("affectationId").and_then(|v| v.as_i64()).ok_or_else(|| AppError::validation("affectationId obligatoire."))?;
                let ex = tx
                    .query_row(
                        "SELECT id, plan_occupation_id, variete_id, emplacement_id, date_debut, date_fin, justification
                         FROM affectation_occupation WHERE id = ?1 AND plan_occupation_id = ?2",
                        params![aid, plan_id],
                        map_aff,
                    )
                    .optional()?
                    .ok_or_else(|| AppError::not_found(format!("Affectation #{aid} introuvable dans le plan d'occupation #{plan_id}.")))?;

                let next_vid = body.get("varieteId").and_then(|v| v.as_i64()).unwrap_or(ex.variete_id);
                let next_eid = body.get("emplacementId").and_then(|v| v.as_i64()).unwrap_or(ex.emplacement_id);
                let next_dd = body.get("dateDebut").and_then(|v| v.as_str()).map(String::from).unwrap_or(ex.date_debut);
                let next_df = body.get("dateFin").and_then(|v| v.as_str()).map(String::from).unwrap_or(ex.date_fin);
                let next_justif = match body.get("justification") {
                    Some(v) if v.is_null() => None,
                    Some(v) => v.as_str().map(|s| s.trim().to_string()).filter(|s| !s.is_empty()),
                    None => ex.justification,
                };
                validate_iso_date(&next_dd)?;
                validate_iso_date(&next_df)?;
                if next_dd > next_df { return Err(AppError::validation("dateDebut doit être antérieure ou égale à dateFin.")); }

                if tx.query_row("SELECT id FROM variete WHERE id = ?1", params![next_vid], |r| r.get::<_, i64>(0)).optional()?.is_none() {
                    return Err(AppError::not_found(format!("Variété introuvable (id={next_vid}).")));
                }
                let etype: String = tx
                    .query_row("SELECT type FROM emplacement WHERE id = ?1", params![next_eid], |r| r.get(0))
                    .optional()?
                    .ok_or_else(|| AppError::not_found(format!("Emplacement introuvable (id={next_eid}).")))?;
                if !TYPES_EMPLACEMENT_ADAPTE.contains(&etype.as_str()) {
                    return Err(AppError::validation(format!("Type d'emplacement « {etype} » interdit.")));
                }
                if etype == "godet" {
                    verifier_capacite_godet_plan(tx, plan_id, next_eid, &next_dd, &next_df, Some(aid))?;
                }

                tx.execute(
                    "UPDATE affectation_occupation SET variete_id=?1, emplacement_id=?2, date_debut=?3, date_fin=?4, justification=?5 WHERE id=?6",
                    params![next_vid, next_eid, next_dd, next_df, next_justif, aid],
                )?;
                let plan = obtenir_plan_occupation(tx, plan_id)?;
                let aff = plan.affectations.iter().find(|a| a.affectation.id == aid).cloned().unwrap();
                Ok(AjusterAffectationResult { affectation: aff, plan })
            }
            "supprimer" => {
                let aid = body.get("affectationId").and_then(|v| v.as_i64()).ok_or_else(|| AppError::validation("affectationId obligatoire."))?;
                let before = obtenir_plan_occupation(tx, plan_id)?;
                let deleted = before
                    .affectations
                    .into_iter()
                    .find(|a| a.affectation.id == aid)
                    .ok_or_else(|| AppError::not_found(format!("Affectation #{aid} introuvable dans le plan d'occupation #{plan_id}.")))?;
                tx.execute("DELETE FROM affectation_occupation WHERE id = ?1", params![aid])?;
                let plan = obtenir_plan_occupation(tx, plan_id)?;
                Ok(AjusterAffectationResult { affectation: deleted, plan })
            }
            _ => Err(AppError::validation(format!("Action d'affectation inconnue : {action}"))),
        }
    })
}

pub fn valider_ou_rejeter_plan_occupation(
    conn: &Connection,
    plan_id: i64,
    statut_validation: &str,
    date_validation: &str,
) -> AppResult<PlanOccupationDetail> {
    if statut_validation != "validé" && statut_validation != "rejeté" {
        return Err(AppError::validation("statutValidation doit être « validé » ou « rejeté »."));
    }
    validate_iso_date(date_validation)?;
    with_savepoint(conn, "sp_valider_po", |tx| {
        let cur: String = tx
            .query_row("SELECT statut_validation FROM plan_occupation WHERE id = ?1", params![plan_id], |r| r.get(0))
            .optional()?
            .ok_or_else(|| AppError::not_found(format!("Plan d'occupation introuvable (id={plan_id}).")))?;
        if cur != "en attente" {
            return Err(AppError::invalid_transition(
                format!("Transition interdite pour le plan d'occupation #{plan_id} : « {cur} » → « {statut_validation} ». Seul un plan « en attente » peut être validé ou rejeté."),
                Some(json!({ "planOccupationId": plan_id, "de": cur, "vers": statut_validation })),
            ));
        }
        tx.execute(
            "UPDATE plan_occupation SET statut_validation = ?1, date_validation = ?2 WHERE id = ?3",
            params![statut_validation, date_validation, plan_id],
        )?;
        obtenir_plan_occupation(tx, plan_id)
    })
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProlongerOccupationResult {
    pub plan_occupation_id: i64,
    pub ancienne_date_fin: String,
    pub nouvelle_date_fin: String,
    pub affectation: AffectationOccupationEnrichie,
    pub conflits_successeurs: Vec<AffectationOccupationEnrichie>,
}

pub fn prolonger_occupation_production_graines(
    conn: &Connection,
    emplacement_id: i64,
    nouvelle_date_fin: &str,
    plan_occupation_id: Option<i64>,
    variete_id: Option<i64>,
    affectation_id: Option<i64>,
) -> AppResult<ProlongerOccupationResult> {
    validate_iso_date(nouvelle_date_fin)?;
    with_savepoint(conn, "sp_prolonger_occ", |tx| {
        let etype: String = tx
            .query_row("SELECT type FROM emplacement WHERE id = ?1", params![emplacement_id], |r| r.get(0))
            .optional()?
            .ok_or_else(|| AppError::not_found(format!("Emplacement introuvable (id={emplacement_id}).")))?;
        if !TYPES_EMPLACEMENT_ADAPTE.contains(&etype.as_str()) {
            return Err(AppError::validation(format!("Type d'emplacement « {etype} » interdit.")));
        }

        let (cible_aff, plan_cible_id): (AffectationOccupationRecord, i64) = if let Some(aid) = affectation_id {
            let aff = tx
                .query_row(
                    "SELECT id, plan_occupation_id, variete_id, emplacement_id, date_debut, date_fin, justification
                     FROM affectation_occupation WHERE id = ?1",
                    params![aid],
                    map_aff,
                )
                .optional()?
                .ok_or_else(|| AppError::not_found(format!("Affectation d'occupation introuvable (id={aid}).")))?;
            if aff.emplacement_id != emplacement_id {
                return Err(AppError::validation(format!("L'affectation #{aid} ne correspond pas à l'emplacement #{emplacement_id}.")));
            }
            if let Some(pid) = plan_occupation_id {
                if aff.plan_occupation_id != pid {
                    return Err(AppError::validation(format!("L'affectation #{aid} n'appartient pas au plan d'occupation #{pid}.")));
                }
            }
            let st: String = tx
                .query_row("SELECT statut_validation FROM plan_occupation WHERE id = ?1", params![aff.plan_occupation_id], |r| r.get(0))?;
            if st != "validé" {
                return Err(AppError::conflict(format!("Impossible de prolonger une affectation sur un plan d'occupation non validé (statut actuel : « {st} »).")));
            }
            let pid = aff.plan_occupation_id;
            (aff, pid)
        } else {
            let pid: i64 = if let Some(pid) = plan_occupation_id {
                let st: String = tx
                    .query_row("SELECT statut_validation FROM plan_occupation WHERE id = ?1", params![pid], |r| r.get(0))
                    .optional()?
                    .ok_or_else(|| AppError::not_found(format!("Plan d'occupation introuvable (id={pid}).")))?;
                if st != "validé" {
                    return Err(AppError::conflict(format!("Le plan d'occupation #{pid} n'est pas validé (statut actuel : « {st} »).")));
                }
                pid
            } else {
                tx.query_row(
                    "SELECT id FROM plan_occupation WHERE statut_validation = 'validé' ORDER BY date_validation DESC, id DESC LIMIT 1",
                    [],
                    |r| r.get(0),
                )
                .optional()?
                .ok_or_else(|| AppError::not_found("Aucun plan d'occupation validé trouvé pour prolonger l'occupation."))?
            };

            let aff = if let Some(vid) = variete_id {
                tx.query_row(
                    "SELECT id, plan_occupation_id, variete_id, emplacement_id, date_debut, date_fin, justification
                     FROM affectation_occupation WHERE plan_occupation_id = ?1 AND emplacement_id = ?2 AND variete_id = ?3
                     ORDER BY date_fin DESC, id DESC LIMIT 1",
                    params![pid, emplacement_id, vid],
                    map_aff,
                )
                .optional()?
            } else {
                tx.query_row(
                    "SELECT id, plan_occupation_id, variete_id, emplacement_id, date_debut, date_fin, justification
                     FROM affectation_occupation WHERE plan_occupation_id = ?1 AND emplacement_id = ?2
                     ORDER BY date_fin DESC, id DESC LIMIT 1",
                    params![pid, emplacement_id],
                    map_aff,
                )
                .optional()?
            }
            .ok_or_else(|| AppError::not_found(format!("Aucune affectation trouvée pour l'emplacement #{emplacement_id} dans le plan d'occupation validé #{pid}.")))?;
            (aff, pid)
        };

        if nouvelle_date_fin <= cible_aff.date_fin.as_str() {
            return Err(AppError::validation(format!(
                "La nouvelle date de fin ({nouvelle_date_fin}) doit être strictement postérieure à la date de fin actuelle ({}).",
                cible_aff.date_fin
            )));
        }

        let ancienne = cible_aff.date_fin.clone();
        tx.execute(
            "UPDATE affectation_occupation SET date_fin = ?1 WHERE id = ?2",
            params![nouvelle_date_fin, cible_aff.id],
        )?;
        let detail = obtenir_plan_occupation(tx, plan_cible_id)?;
        let aff_enr = detail.affectations.iter().find(|a| a.affectation.id == cible_aff.id).cloned().unwrap();
        let conflits: Vec<AffectationOccupationEnrichie> = detail
            .affectations
            .into_iter()
            .filter(|a| {
                a.affectation.id != aff_enr.affectation.id
                    && a.affectation.emplacement_id == aff_enr.affectation.emplacement_id
                    && periodes_chevauchent_strict(
                        &a.affectation.date_debut,
                        &a.affectation.date_fin,
                        &aff_enr.affectation.date_debut,
                        &aff_enr.affectation.date_fin,
                    )
            })
            .collect();

        Ok(ProlongerOccupationResult {
            plan_occupation_id: plan_cible_id,
            ancienne_date_fin: ancienne,
            nouvelle_date_fin: nouvelle_date_fin.to_string(),
            affectation: aff_enr,
            conflits_successeurs: conflits,
        })
    })
}

// ============================================================================
// F-PA-03 — Calcul IA du plan d'occupation (async, DB lock released during await)
// ============================================================================

const PLAN_OCCUPATION_SYSTEM_PROMPT: &str = r#"Tu es un assistant agronome qui calcule le plan d'occupation d'une serre aquaponique familiale non chauffée (MyFarm Passion : tours à godets, seaux hollandais, bacs à billes d'argile).
À partir du contexte JSON fourni, propose une liste d'affectations optimales respectant impérativement :
1. CONTRAINTES DURES :
   - Utiliser uniquement des varieteId et emplacementId présents dans le contexte.
   - Ne JAMAIS utiliser une alvéole (seuls godet, seau, zone de bac sont autorisés).
   - Respecter les emplacementsAdaptes définis pour la culture de chaque variété.
   - Capacité d'un godet = 1 plant maximum : AUCUN chevauchement temporel sur un même godet.
   - dateDebut <= dateFin au format ISO YYYY-MM-DD.
2. OBJECTIFS D'OPTIMISATION :
   - Honorer les instructions structurées (quantiteCible, emplacementImposeId, dates) et les orientations en texte libre.
   - Organiser la succession des cultures dans le temps pour éviter les emplacements vides.
   - Regrouper les plants d'une même variété sur des emplacements voisins (même tour ou bac).
   - Rapprocher les cultures en association symbiotique.
Retourne strictement un objet JSON valide de la forme :
{
  "affectations": [
    { "varieteId": number, "emplacementId": number, "dateDebut": "YYYY-MM-DD", "dateFin": "YYYY-MM-DD", "justification": "string" }
  ],
  "justification": "synthèse globale des choix du plan"
}"#;

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ResultatCalculPlanOccupationIA {
    pub plan_id: i64,
    pub statut_validation: String,
    pub affectations: Vec<AffectationOccupationRecord>,
    pub justification: String,
    pub avertissements: Vec<String>,
    pub provider_used: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct AffIA {
    variete_id: i64,
    emplacement_id: i64,
    date_debut: String,
    date_fin: String,
    justification: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct PlanIAOutput {
    affectations: Vec<AffIA>,
    justification: String,
}

pub struct ContextePlanIA {
    pub contexte_json: Value,
    pub emp_types: HashMap<i64, (String, String)>,
    pub var_adaptes: HashMap<i64, (String, Vec<String>)>,
    pub occ_existantes: Vec<(i64, String, String)>,
}

pub fn preparer_contexte_plan_ia(conn: &Connection, plan_id: i64) -> AppResult<ContextePlanIA> {
    let plan = conn
        .query_row(
            "SELECT id, date_creation, instructions_texte, statut_validation, date_validation FROM plan_occupation WHERE id = ?1",
            params![plan_id],
            map_plan_occ,
        )
        .optional()?
        .ok_or_else(|| AppError::not_found(format!("Plan d'occupation introuvable (id={plan_id}).")))?;

    if plan.statut_validation != "en attente" {
        return Err(AppError::invalid_transition(
            format!("Le plan d'occupation #{plan_id} ne peut plus être recalculé par l'IA car son statut est « {} » (seul le statut « en attente » est modifiable).", plan.statut_validation),
            None,
        ));
    }

    let tours_by_id: HashMap<i64, String> = conn.prepare("SELECT id, numero FROM tour")?.query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?.collect::<Result<_, _>>()?;
    let bacs_by_id: HashMap<i64, String> = conn.prepare("SELECT id, numero FROM bac")?.query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?.collect::<Result<_, _>>()?;

    let mut emp_types = HashMap::new();
    let mut emplacements_croissance = Vec::new();
    for r in conn.prepare("SELECT id, type, tour_id, bac_id, position, nom, ordre FROM emplacement")?.query_map([], |r| {
        Ok((r.get::<_, i64>(0)?, r.get::<_, String>(1)?, r.get::<_, Option<i64>>(2)?, r.get::<_, Option<i64>>(3)?, r.get::<_, Option<i64>>(4)?, r.get::<_, Option<String>>(5)?, r.get::<_, Option<i64>>(6)?))
    })? {
        let (id, etype, tid, bid, pos, nom, ordre) = r?;
        let label = match etype.as_str() {
            "godet" => format!("{}-G{}", tid.and_then(|t| tours_by_id.get(&t)).cloned().unwrap_or_else(|| format!("Tour #{}", tid.unwrap_or(0))), pos.unwrap_or(id)),
            "seau" => format!("{}-Seau", tid.and_then(|t| tours_by_id.get(&t)).cloned().unwrap_or_else(|| format!("Tour #{}", tid.unwrap_or(0)))),
            "zone de bac" => format!("{}-{}", bid.and_then(|b| bacs_by_id.get(&b)).cloned().unwrap_or_else(|| format!("Bac #{}", bid.unwrap_or(0))), nom.clone().unwrap_or_else(|| format!("Zone {}", ordre.unwrap_or(id)))),
            _ => format!("Alvéole #{id}"),
        };
        emp_types.insert(id, (etype.clone(), label.clone()));
        if etype != "alvéole" {
            emplacements_croissance.push(json!({
                "id": id, "type": etype, "tourId": tid, "bacId": bid, "position": pos, "nom": nom, "label": label
            }));
        }
    }

    let cultures_by_id: HashMap<i64, String> = conn.prepare("SELECT id, nom FROM culture")?.query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?.collect::<Result<_, _>>()?;
    let mut adaptes_par_cult: HashMap<i64, Vec<(String, i64)>> = HashMap::new();
    for r in conn.prepare("SELECT culture_id, type_emplacement, preference FROM emplacement_adapte ORDER BY preference ASC")?.query_map([], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, String>(1)?, r.get::<_, i64>(2)?)))? {
        let (cid, te, pref) = r?;
        adaptes_par_cult.entry(cid).or_default().push((te, pref));
    }

    let mut var_adaptes = HashMap::new();
    let mut varietes_ctx = Vec::new();
    for r in conn.prepare("SELECT id, nom, culture_id, periode_semis, periode_recolte FROM variete")?.query_map([], |r| {
        Ok((r.get::<_, i64>(0)?, r.get::<_, String>(1)?, r.get::<_, i64>(2)?, r.get::<_, Option<String>>(3)?, r.get::<_, Option<String>>(4)?))
    })? {
        let (vid, vnom, cid, ps, pr) = r?;
        let adaptes = adaptes_par_cult.get(&cid).cloned().unwrap_or_default();
        var_adaptes.insert(vid, (vnom.clone(), adaptes.iter().map(|a| a.0.clone()).collect()));
        varietes_ctx.push(json!({
            "id": vid, "nom": vnom, "cultureId": cid,
            "cultureNom": cultures_by_id.get(&cid).cloned().unwrap_or_else(|| format!("Culture #{cid}")),
            "periodeSemis": ps.and_then(|s| serde_json::from_str::<Value>(&s).ok()).unwrap_or(json!([])),
            "periodeRecolte": pr.and_then(|s| serde_json::from_str::<Value>(&s).ok()).unwrap_or(json!([])),
            "emplacementsAdaptes": adaptes.into_iter().map(|(te, prf)| json!({ "typeEmplacement": te, "preference": prf })).collect::<Vec<_>>(),
        }));
    }

    let symbioses: Vec<Value> = conn
        .prepare("SELECT culture_a_id, culture_b_id, benefice FROM association_symbiotique")?
        .query_map([], |r| Ok(json!({ "cultureAId": r.get::<_, i64>(0)?, "cultureBId": r.get::<_, i64>(1)?, "benefice": r.get::<_, Option<String>>(2)? })))?
        .collect::<Result<Vec<_>, _>>()?;

    let mut occ_existantes = Vec::new();
    let mut occ_json = Vec::new();
    for r in conn.prepare("SELECT emplacement_id, date_semis, date_achat, date_cible_recolte FROM plant WHERE etat != 'arraché'")?.query_map([], |r| {
        Ok((r.get::<_, i64>(0)?, r.get::<_, Option<String>>(1)?, r.get::<_, Option<String>>(2)?, r.get::<_, Option<String>>(3)?))
    })? {
        let (eid, ds, da, dcr) = r?;
        if let (Some(deb), Some(fin)) = (ds.or(da), dcr) {
            if deb <= fin {
                occ_existantes.push((eid, deb.clone(), fin.clone()));
                occ_json.push(json!({ "emplacementId": eid, "dateDebut": deb, "dateFin": fin }));
            }
        }
    }

    let instrs: Vec<Value> = conn
        .prepare("SELECT variete_id, emplacement_impose_id, quantite_cible, date_debut, date_fin FROM instruction_occupation WHERE plan_occupation_id = ?1")?
        .query_map(params![plan_id], |r| {
            Ok(json!({
                "varieteId": r.get::<_, i64>(0)?,
                "emplacementImposeId": r.get::<_, Option<i64>>(1)?,
                "quantiteCible": r.get::<_, i64>(2)?,
                "dateDebut": r.get::<_, String>(3)?,
                "dateFin": r.get::<_, String>(4)?,
            }))
        })?
        .collect::<Result<Vec<_>, _>>()?;

    let contexte_json = json!({
        "planOccupationId": plan_id,
        "emplacements": emplacements_croissance,
        "varietes": varietes_ctx,
        "associationsSymbiotiques": symbioses,
        "occupationsActuelles": occ_json,
        "instructions": instrs,
        "instructionsTexte": plan.instructions_texte,
    });

    Ok(ContextePlanIA {
        contexte_json,
        emp_types,
        var_adaptes,
        occ_existantes,
    })
}

pub async fn calculer_plan_occupation_ia(
    db: &std::sync::Arc<std::sync::Mutex<Connection>>,
    plan_id: i64,
) -> AppResult<ResultatCalculPlanOccupationIA> {
    let ctx = {
        let conn = db.lock().map_err(|_| AppError::internal("Verrou DB corrompu."))?;
        preparer_contexte_plan_ia(&conn, plan_id)?
    };

    let provider = AIProvider::from_env();
    let user_prompt = format!(
        "Calcule le plan d'occupation pour le contexte suivant.\n\nCONTEXTE_JSON:\n{}",
        serde_json::to_string(&ctx.contexte_json)?
    );
    let raw = provider
        .generate_structured_json(PLAN_OCCUPATION_SYSTEM_PROMPT, &user_prompt, "plan_occupation")
        .await?;
    let parsed: PlanIAOutput = serde_json::from_value(raw).map_err(|e| {
        AppError::validation(format!(
            "La sortie structurée IA ({} / plan_occupation) ne respecte pas le schéma attendu : {e}",
            provider.name()
        ))
    })?;

    // Validation post-LLM des contraintes dures
    let mut godet_periodes: HashMap<i64, Vec<(String, String)>> = HashMap::new();
    for (eid, dd, df) in &ctx.occ_existantes {
        if ctx.emp_types.get(eid).is_some_and(|(t, _)| t == "godet") {
            godet_periodes.entry(*eid).or_default().push((dd.clone(), df.clone()));
        }
    }

    let mut valides = Vec::new();
    let mut avertissements = Vec::new();
    let mut violations = Vec::new();

    for (idx, aff) in parsed.affectations.into_iter().enumerate() {
        let Some((etype, label)) = ctx.emp_types.get(&aff.emplacement_id) else {
            let msg = format!("Affectation #{} rejetée : emplacement introuvable (id={}).", idx + 1, aff.emplacement_id);
            violations.push(json!({ "index": idx, "code": "EMPLACEMENT_INTROUVABLE", "message": msg }));
            avertissements.push(msg);
            continue;
        };
        let Some((vnom, adaptes)) = ctx.var_adaptes.get(&aff.variete_id) else {
            let msg = format!("Affectation #{} rejetée : variété introuvable (id={}).", idx + 1, aff.variete_id);
            violations.push(json!({ "index": idx, "code": "VARIETE_INTROUVABLE", "message": msg }));
            avertissements.push(msg);
            continue;
        };
        if validate_iso_date(&aff.date_debut).is_err()
            || validate_iso_date(&aff.date_fin).is_err()
            || aff.date_debut > aff.date_fin
        {
            let msg = format!("Affectation #{} rejetée : période invalide ({} → {}).", idx + 1, aff.date_debut, aff.date_fin);
            violations.push(json!({ "index": idx, "code": "PERIODE_INVALIDE", "message": msg }));
            avertissements.push(msg);
            continue;
        }
        if etype == "alvéole" {
            let msg = format!("Affectation #{} rejetée : une alvéole (emplacement id={}) ne peut pas être affectée.", idx + 1, aff.emplacement_id);
            violations.push(json!({ "index": idx, "code": "ALVEOLE_INTERDITE", "message": msg }));
            avertissements.push(msg);
            continue;
        }
        if !adaptes.is_empty() && !adaptes.contains(etype) {
            let msg = format!("Affectation #{} rejetée : support « {etype} » incompatible avec {vnom}.", idx + 1);
            violations.push(json!({ "index": idx, "code": "SUPPORT_INCOMPATIBLE", "message": msg }));
            avertissements.push(msg);
            continue;
        }
        if etype == "godet" {
            let list = godet_periodes.entry(aff.emplacement_id).or_default();
            if list.iter().any(|(d, f)| d.as_str() <= aff.date_fin.as_str() && aff.date_debut.as_str() <= f.as_str()) {
                let msg = format!("Affectation #{} rejetée : chevauchement sur le godet {label}.", idx + 1);
                violations.push(json!({ "index": idx, "code": "CHEVAUCHEMENT_GODET", "message": msg }));
                avertissements.push(msg);
                continue;
            }
            list.push((aff.date_debut.clone(), aff.date_fin.clone()));
        }
        valides.push(aff);
    }

    if valides.is_empty() {
        return Err(AppError::validation_with_details(
            "Aucune affectation valide n'a pu être retenue après vérification des contraintes dures du plan d'occupation.",
            json!({ "violations": violations }),
        ));
    }

    let affectations_enregistrees = {
        let conn = db.lock().map_err(|_| AppError::internal("Verrou DB corrompu."))?;
        with_savepoint(&conn, "sp_save_ia_plan", |tx| {
            tx.execute("DELETE FROM affectation_occupation WHERE plan_occupation_id = ?1", params![plan_id])?;
            let mut saved = Vec::new();
            for aff in valides {
                let justif = aff.justification.unwrap_or_else(|| parsed.justification.clone());
                let rec = tx.query_row(
                    "INSERT INTO affectation_occupation (plan_occupation_id, variete_id, emplacement_id, date_debut, date_fin, justification)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?6)
                     RETURNING id, plan_occupation_id, variete_id, emplacement_id, date_debut, date_fin, justification",
                    params![plan_id, aff.variete_id, aff.emplacement_id, aff.date_debut, aff.date_fin, justif],
                    map_aff,
                )?;
                saved.push(rec);
            }
            Ok(saved)
        })?
    };

    Ok(ResultatCalculPlanOccupationIA {
        plan_id,
        statut_validation: "en attente".to_string(),
        affectations: affectations_enregistrees,
        justification: parsed.justification,
        avertissements,
        provider_used: provider.name().to_string(),
    })
}

// ============================================================================
// F-PA-06 — Successions & F-PA-11 — Écarts planifié/réel
// ============================================================================

fn reconstruire_occupations_par_emplacement(
    conn: &Connection,
    emp_map: &HashMap<i64, EmplacementResume>,
    var_map: &HashMap<i64, VarInfo>,
) -> AppResult<HashMap<i64, Vec<EtapeSuccession>>> {
    let mut etapes_by_emp: HashMap<i64, Vec<EtapeSuccession>> = HashMap::new();
    let mut ajouter = |emp_id: i64, etape: EtapeSuccession| {
        if let Some(emp) = emp_map.get(&emp_id) {
            if TYPES_EMPLACEMENT_ADAPTE.contains(&emp.emp_type.as_str()) {
                etapes_by_emp.entry(emp_id).or_default().push(etape);
            }
        }
    };

    let mut mouv_by_plant: HashMap<i64, Vec<(String, i64, i64)>> = HashMap::new();
    for r in conn
        .prepare("SELECT plant_id, date, emplacement_origine_id, emplacement_destination_id FROM mouvement ORDER BY date ASC, id ASC")?
        .query_map([], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, String>(1)?, r.get::<_, i64>(2)?, r.get::<_, i64>(3)?)))?
    {
        let (pid, dt, orig, dest) = r?;
        mouv_by_plant.entry(pid).or_default().push((dt, orig, dest));
    }

    let mut first_hist: HashMap<i64, String> = HashMap::new();
    for r in conn
        .prepare("SELECT plant_id, date FROM historique_etat_plant ORDER BY date ASC, ordre ASC, id ASC")?
        .query_map([], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, String>(1)?)))?
    {
        let (pid, dt) = r?;
        first_hist.entry(pid).or_insert(dt);
    }

    for r in conn
        .prepare("SELECT id, variete_id, emplacement_id, etat, date_achat, date_semis, date_arrachage FROM plant")?
        .query_map([], |r| {
            Ok((
                r.get::<_, i64>(0)?,
                r.get::<_, i64>(1)?,
                r.get::<_, i64>(2)?,
                r.get::<_, String>(3)?,
                r.get::<_, Option<String>>(4)?,
                r.get::<_, Option<String>>(5)?,
                r.get::<_, Option<String>>(6)?,
            ))
        })?
    {
        let (pid, vid, eid, etat, da, ds, darr) = r?;
        let vi = var_map.get(&vid);
        let vnom = vi.map(|v| v.nom.clone()).unwrap_or_else(|| format!("Variété #{vid}"));
        let cid = vi.map(|v| v.culture_id).unwrap_or(0);
        let cnom = vi.map(|v| v.culture_nom.clone()).unwrap_or_else(|| "Culture inconnue".to_string());
        let date_init = da.or(ds).or_else(|| first_hist.get(&pid).cloned());
        let date_fin_finale = if etat == "arraché" { darr } else { None };
        let mvts = mouv_by_plant.get(&pid);

        if mvts.is_none_or(|m| m.is_empty()) {
            ajouter(
                eid,
                EtapeSuccession {
                    source: "plant".to_string(),
                    source_id: pid,
                    variete_id: vid,
                    variete_nom: vnom,
                    culture_id: cid,
                    culture_nom: cnom,
                    date_debut: date_init,
                    en_cours: date_fin_finale.is_none() && etat != "arraché",
                    date_fin: date_fin_finale,
                    etat,
                },
            );
        } else {
            let mvts = mvts.unwrap();
            ajouter(
                mvts[0].1,
                EtapeSuccession {
                    source: "plant".to_string(),
                    source_id: pid,
                    variete_id: vid,
                    variete_nom: vnom.clone(),
                    culture_id: cid,
                    culture_nom: cnom.clone(),
                    date_debut: date_init,
                    date_fin: Some(mvts[0].0.clone()),
                    en_cours: false,
                    etat: etat.clone(),
                },
            );
            for i in 0..mvts.len() {
                let est_dernier = i + 1 == mvts.len();
                let df_seg = if est_dernier {
                    date_fin_finale.clone()
                } else {
                    Some(mvts[i + 1].0.clone())
                };
                ajouter(
                    mvts[i].2,
                    EtapeSuccession {
                        source: "plant".to_string(),
                        source_id: pid,
                        variete_id: vid,
                        variete_nom: vnom.clone(),
                        culture_id: cid,
                        culture_nom: cnom.clone(),
                        date_debut: Some(mvts[i].0.clone()),
                        en_cours: est_dernier && date_fin_finale.is_none() && etat != "arraché",
                        date_fin: df_seg,
                        etat: etat.clone(),
                    },
                );
            }
        }
    }

    for r in conn
        .prepare("SELECT id, variete_id, emplacement_id, date_semis, etat, date_arrachage FROM groupe_plants")?
        .query_map([], |r| {
            Ok((
                r.get::<_, i64>(0)?,
                r.get::<_, i64>(1)?,
                r.get::<_, i64>(2)?,
                r.get::<_, String>(3)?,
                r.get::<_, String>(4)?,
                r.get::<_, Option<String>>(5)?,
            ))
        })?
    {
        let (gid, vid, eid, ds, etat, darr) = r?;
        let vi = var_map.get(&vid);
        let df = if etat == "arraché" { darr } else { None };
        ajouter(
            eid,
            EtapeSuccession {
                source: "groupe".to_string(),
                source_id: gid,
                variete_id: vid,
                variete_nom: vi.map(|v| v.nom.clone()).unwrap_or_else(|| format!("Variété #{vid}")),
                culture_id: vi.map(|v| v.culture_id).unwrap_or(0),
                culture_nom: vi.map(|v| v.culture_nom.clone()).unwrap_or_else(|| "Culture inconnue".to_string()),
                date_debut: Some(ds),
                en_cours: df.is_none() && etat != "arraché",
                date_fin: df,
                etat,
            },
        );
    }

    for list in etapes_by_emp.values_mut() {
        list.sort_by(|a, b| {
            let da = a.date_debut.as_deref().unwrap_or("9999-12-31");
            let db = b.date_debut.as_deref().unwrap_or("9999-12-31");
            da.cmp(db)
                .then_with(|| a.date_fin.as_deref().unwrap_or("9999-12-31").cmp(b.date_fin.as_deref().unwrap_or("9999-12-31")))
                .then_with(|| a.source_id.cmp(&b.source_id))
        });
    }

    Ok(etapes_by_emp)
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FiltresSuccessionsInput {
    pub emplacement_id: Option<i64>,
    #[serde(rename = "type")]
    pub emp_type: Option<String>,
    pub tour_id: Option<i64>,
    pub bac_id: Option<i64>,
    pub inclure_vides: Option<bool>,
}

pub fn consulter_succession_cultures(
    conn: &Connection,
    f: FiltresSuccessionsInput,
) -> AppResult<Vec<SuccessionCulturesEmplacement>> {
    if let Some(ref t) = f.emp_type {
        validate_enum(t, TYPES_EMPLACEMENT_ADAPTE, "Type d'emplacement")?;
    }
    let inclure_vides = f.inclure_vides.unwrap_or(true);
    let emp_map = construire_emplacements_map(conn, None)?;
    let var_map = charger_varietes_map(conn)?;
    let mut etapes_by_emp = reconstruire_occupations_par_emplacement(conn, &emp_map, &var_map)?;

    let mut emps: Vec<EmplacementResume> = emp_map
        .into_values()
        .filter(|e| TYPES_EMPLACEMENT_ADAPTE.contains(&e.emp_type.as_str()))
        .filter(|e| {
            if let Some(id) = f.emplacement_id { if e.id != id { return false; } }
            if let Some(ref t) = f.emp_type { if &e.emp_type != t { return false; } }
            if let Some(tid) = f.tour_id { if e.tour_id != Some(tid) { return false; } }
            if let Some(bid) = f.bac_id { if e.bac_id != Some(bid) { return false; } }
            true
        })
        .collect();

    emps.sort_by(|a, b| {
        let ord = |t: &str| match t { "godet" => 1, "seau" => 2, "zone de bac" => 3, _ => 4 };
        ord(&a.emp_type)
            .cmp(&ord(&b.emp_type))
            .then_with(|| match (&a.tour_numero, &b.tour_numero) {
                (Some(x), Some(y)) => compare_numero_naturel(x, y),
                _ => std::cmp::Ordering::Equal,
            })
            .then_with(|| match (&a.bac_numero, &b.bac_numero) {
                (Some(x), Some(y)) => compare_numero_naturel(x, y),
                _ => std::cmp::Ordering::Equal,
            })
            .then_with(|| a.ordre.cmp(&b.ordre))
            .then_with(|| a.position.cmp(&b.position))
            .then_with(|| a.id.cmp(&b.id))
    });

    let mut res = Vec::new();
    for emp in emps {
        let etapes = etapes_by_emp.remove(&emp.id).unwrap_or_default();
        if !inclure_vides && etapes.is_empty() {
            continue;
        }
        let enchainement = etapes
            .iter()
            .map(|e| format!("{} — {} ({})", e.culture_nom, e.variete_nom, formater_periode_succession(e.date_debut.as_deref(), e.date_fin.as_deref())))
            .collect::<Vec<_>>()
            .join(" → ");
        let nb = etapes.len();
        res.push(SuccessionCulturesEmplacement {
            emplacement: emp,
            etapes,
            enchainement,
            nombre_cultures: nb,
        });
    }
    Ok(res)
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FiltresEcartsInput {
    pub plan_occupation_id: Option<i64>,
    pub variete_id: Option<i64>,
    pub date_debut: Option<String>,
    pub date_fin: Option<String>,
}

pub fn suivre_ecarts_planifie_reel(
    conn: &Connection,
    f: FiltresEcartsInput,
) -> AppResult<SuiviEcartsResultat> {
    if let Some(ref d) = f.date_debut { validate_iso_date(d)?; }
    if let Some(ref d) = f.date_fin { validate_iso_date(d)?; }
    if let (Some(a), Some(b)) = (&f.date_debut, &f.date_fin) {
        if a > b { return Err(AppError::validation("dateDebut doit être antérieure ou égale à dateFin.")); }
    }

    let var_map = charger_varietes_map(conn)?;
    let emp_map = construire_emplacements_map(conn, None)?;
    let plateaux_map: HashMap<i64, String> = conn
        .prepare("SELECT id, numero FROM plateau_semis")?
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?)))?
        .collect::<Result<_, _>>()?;

    let mut rec_by_plant: HashMap<i64, Vec<(String, f64)>> = HashMap::new();
    let mut rec_by_groupe: HashMap<i64, Vec<(String, f64)>> = HashMap::new();
    for r in conn.prepare("SELECT plant_id, groupe_id, date, quantite FROM recolte")?.query_map([], |r| {
        Ok((r.get::<_, Option<i64>>(0)?, r.get::<_, Option<i64>>(1)?, r.get::<_, String>(2)?, r.get::<_, f64>(3)?))
    })? {
        let (pid, gid, dt, qte) = r?;
        if let Some(p) = pid { rec_by_plant.entry(p).or_default().push((dt.clone(), qte)); }
        if let Some(g) = gid { rec_by_groupe.entry(g).or_default().push((dt, qte)); }
    }

    let mut dg_plant: HashMap<i64, String> = HashMap::new();
    for r in conn.prepare("SELECT plant_id, date FROM historique_etat_plant WHERE etat = 'germé' ORDER BY date ASC, ordre ASC")?.query_map([], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, String>(1)?)))? {
        let (pid, dt) = r?;
        dg_plant.entry(pid).or_insert(dt);
    }
    let mut dg_groupe: HashMap<i64, String> = HashMap::new();
    for r in conn.prepare("SELECT groupe_id, date FROM historique_etat_groupe WHERE etat = 'germé' ORDER BY date ASC, ordre ASC")?.query_map([], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, String>(1)?)))? {
        let (gid, dt) = r?;
        dg_groupe.entry(gid).or_insert(dt);
    }

    // Plans de semis filtrés
    let mut ps_clauses = Vec::new();
    let mut ps_vals: Vec<rusqlite::types::Value> = Vec::new();
    if let Some(v) = f.variete_id { ps_clauses.push("variete_id = ?".to_string()); ps_vals.push(v.into()); }
    if let Some(ref d) = f.date_debut { ps_clauses.push("date_prevue >= ?".to_string()); ps_vals.push(d.clone().into()); }
    if let Some(ref d) = f.date_fin { ps_clauses.push("date_prevue <= ?".to_string()); ps_vals.push(d.clone().into()); }
    let ps_where = if ps_clauses.is_empty() { String::new() } else { format!("WHERE {}", ps_clauses.join(" AND ")) };
    let plans_semis = conn
        .prepare(&format!(
            "SELECT id, variete_id, date_prevue, mode, plateau_cible_id, emplacement_cible_id,
                    quantite, date_cible_germination, date_cible_recolte, statut
             FROM plan_semis {ps_where} ORDER BY date_prevue ASC, id ASC"
        ))?
        .query_map(rusqlite::params_from_iter(ps_vals.iter()), map_plan_semis)?
        .collect::<Result<Vec<_>, _>>()?;

    // Lots réels plateau
    let mut premier_mvt_orig: HashMap<i64, i64> = HashMap::new();
    for r in conn.prepare("SELECT plant_id, emplacement_origine_id FROM mouvement ORDER BY date ASC, id ASC")?.query_map([], |r| Ok((r.get::<_, i64>(0)?, r.get::<_, i64>(1)?)))? {
        let (pid, orig) = r?;
        premier_mvt_orig.entry(pid).or_insert(orig);
    }

    struct LotReel {
        cle: String,
        variete_id: i64,
        plateau_id: Option<i64>,
        date_semis: String,
        nb_plants: i64,
        date_germ: Option<String>,
        date_rec: Option<String>,
    }
    let mut lots_map: HashMap<String, LotReel> = HashMap::new();
    for r in conn.prepare("SELECT id, variete_id, emplacement_id, date_semis FROM plant WHERE origine = 'semis'")?.query_map([], |r| {
        Ok((r.get::<_, i64>(0)?, r.get::<_, i64>(1)?, r.get::<_, i64>(2)?, r.get::<_, Option<String>>(3)?))
    })? {
        let (pid, vid, eid, ds) = r?;
        let Some(ds) = ds else { continue };
        let orig_eid = premier_mvt_orig.get(&pid).copied().unwrap_or(eid);
        let pl_id = emp_map.get(&orig_eid).and_then(|e| e.plateau_id);
        let cle = format!("{vid}:{}:{ds}", pl_id.map(|i| i.to_string()).unwrap_or_else(|| "none".to_string()));
        let entry = lots_map.entry(cle.clone()).or_insert(LotReel {
            cle,
            variete_id: vid,
            plateau_id: pl_id,
            date_semis: ds,
            nb_plants: 0,
            date_germ: None,
            date_rec: None,
        });
        entry.nb_plants += 1;
        if let Some(dg) = dg_plant.get(&pid) {
            if entry.date_germ.as_ref().is_none_or(|cur| dg < cur) {
                entry.date_germ = Some(dg.clone());
            }
        }
        if let Some(recs) = rec_by_plant.get(&pid) {
            for (rd, _) in recs {
                if entry.date_rec.as_ref().is_none_or(|cur| rd < cur) {
                    entry.date_rec = Some(rd.clone());
                }
            }
        }
    }
    let lots_reels: Vec<LotReel> = lots_map.into_values().collect();
    let groupes_reels: Vec<(i64, i64, i64, String, i64)> = conn
        .prepare("SELECT id, variete_id, emplacement_id, date_semis, nombre_graines FROM groupe_plants")?
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?, r.get(4)?)))?
        .collect::<Result<Vec<_>, _>>()?;

    let mut lots_used = HashSet::new();
    let mut groupes_used = HashSet::new();
    let mut ecarts_semis = Vec::new();

    for ps in plans_semis {
        let vi = var_map.get(&ps.variete_id);
        let vnom = vi.map(|v| v.nom.clone()).unwrap_or_else(|| format!("Variété #{}", ps.variete_id));
        let cid = vi.map(|v| v.culture_id).unwrap_or(0);
        let cnom = vi.map(|v| v.culture_nom.clone()).unwrap_or_else(|| "Culture inconnue".to_string());
        let pnum = ps.plateau_cible_id.and_then(|id| plateaux_map.get(&id).cloned());
        let ec = ps.emplacement_cible_id.and_then(|id| emp_map.get(&id).cloned());

        if ps.mode == "plateau" {
            let cand_var: Vec<&LotReel> = lots_reels.iter().filter(|l| l.variete_id == ps.variete_id && !lots_used.contains(&l.cle)).collect();
            let cand_pl: Vec<&LotReel> = cand_var.iter().copied().filter(|l| l.plateau_id == ps.plateau_cible_id).collect();
            let pool = if !cand_pl.is_empty() { cand_pl } else { cand_var };
            let best = pool.into_iter().min_by_key(|l| diff_jours_iso(&ps.date_prevue, &l.date_semis).abs());
            if let Some(b) = best { lots_used.insert(b.cle.clone()); }
            let dr = best.map(|b| b.date_semis.clone());
            let qr = best.map(|b| b.nb_plants).unwrap_or(0);
            let dg = best.and_then(|b| b.date_germ.clone());
            let drec = best.and_then(|b| b.date_rec.clone());
            ecarts_semis.push(EcartPlanSemis {
                plan_semis_id: ps.id,
                variete_id: ps.variete_id,
                variete_nom: vnom,
                culture_id: cid,
                culture_nom: cnom,
                mode: ps.mode,
                statut: ps.statut,
                plateau_cible_id: ps.plateau_cible_id,
                plateau_cible_numero: pnum,
                emplacement_cible: ec,
                ecart_jours_semis: dr.as_deref().map(|d| diff_jours_iso(&ps.date_prevue, d)),
                date_prevue: ps.date_prevue,
                date_reelle: dr,
                quantite_prevue: ps.quantite,
                quantite_reelle: qr,
                ecart_quantite: qr - ps.quantite,
                cible_conforme: best.map(|b| b.plateau_id == ps.plateau_cible_id),
                ecart_jours_germination: match (&ps.date_cible_germination, &dg) {
                    (Some(c), Some(r)) => Some(diff_jours_iso(c, r)),
                    _ => None,
                },
                date_cible_germination: ps.date_cible_germination,
                date_reelle_germination: dg,
                ecart_jours_recolte: match (&ps.date_cible_recolte, &drec) {
                    (Some(c), Some(r)) => Some(diff_jours_iso(c, r)),
                    _ => None,
                },
                date_cible_recolte: ps.date_cible_recolte,
                date_reelle_recolte: drec,
            });
        } else {
            let cand_var: Vec<&(i64, i64, i64, String, i64)> = groupes_reels.iter().filter(|g| g.1 == ps.variete_id && !groupes_used.contains(&g.0)).collect();
            let cand_emp: Vec<&(i64, i64, i64, String, i64)> = cand_var.iter().copied().filter(|g| Some(g.2) == ps.emplacement_cible_id).collect();
            let pool = if !cand_emp.is_empty() { cand_emp } else { cand_var };
            let best = pool.into_iter().min_by_key(|g| diff_jours_iso(&ps.date_prevue, &g.3).abs());
            if let Some(b) = best { groupes_used.insert(b.0); }
            let dr = best.map(|b| b.3.clone());
            let qr = best.map(|b| b.4).unwrap_or(0);
            let dg = best.and_then(|b| dg_groupe.get(&b.0).cloned());
            let drec = best.and_then(|b| rec_by_groupe.get(&b.0).and_then(|v| v.iter().map(|x| x.0.clone()).min()));
            ecarts_semis.push(EcartPlanSemis {
                plan_semis_id: ps.id,
                variete_id: ps.variete_id,
                variete_nom: vnom,
                culture_id: cid,
                culture_nom: cnom,
                mode: ps.mode,
                statut: ps.statut,
                plateau_cible_id: ps.plateau_cible_id,
                plateau_cible_numero: pnum,
                emplacement_cible: ec,
                ecart_jours_semis: dr.as_deref().map(|d| diff_jours_iso(&ps.date_prevue, d)),
                date_prevue: ps.date_prevue,
                date_reelle: dr,
                quantite_prevue: ps.quantite,
                quantite_reelle: qr,
                ecart_quantite: qr - ps.quantite,
                cible_conforme: best.map(|b| Some(b.2) == ps.emplacement_cible_id),
                ecart_jours_germination: match (&ps.date_cible_germination, &dg) {
                    (Some(c), Some(r)) => Some(diff_jours_iso(c, r)),
                    _ => None,
                },
                date_cible_germination: ps.date_cible_germination,
                date_reelle_germination: dg,
                ecart_jours_recolte: match (&ps.date_cible_recolte, &drec) {
                    (Some(c), Some(r)) => Some(diff_jours_iso(c, r)),
                    _ => None,
                },
                date_cible_recolte: ps.date_cible_recolte,
                date_reelle_recolte: drec,
            });
        }
    }

    // Partie 2: Plan d'occupation de référence
    let plan_ref: Option<PlanOccupationRecord> = if let Some(pid) = f.plan_occupation_id {
        Some(
            conn.query_row(
                "SELECT id, date_creation, instructions_texte, statut_validation, date_validation FROM plan_occupation WHERE id = ?1",
                params![pid],
                map_plan_occ,
            )
            .optional()?
            .ok_or_else(|| AppError::not_found(format!("Plan d'occupation introuvable (id={pid}).")))?,
        )
    } else {
        conn.query_row(
            "SELECT id, date_creation, instructions_texte, statut_validation, date_validation
             FROM plan_occupation WHERE statut_validation = 'validé' ORDER BY date_validation DESC, id DESC LIMIT 1",
            [],
            map_plan_occ,
        )
        .optional()?
    };

    let mut ecarts_occ = Vec::new();
    if let Some(ref pr) = plan_ref {
        let affs = conn
            .prepare(
                "SELECT id, plan_occupation_id, variete_id, emplacement_id, date_debut, date_fin, justification
                 FROM affectation_occupation WHERE plan_occupation_id = ?1
                 ORDER BY date_debut ASC, emplacement_id ASC, id ASC",
            )?
            .query_map(params![pr.id], map_aff)?
            .collect::<Result<Vec<_>, _>>()?;

        let occ_by_emp = reconstruire_occupations_par_emplacement(conn, &emp_map, &var_map)?;

        for aff in affs {
            if let Some(vid) = f.variete_id { if aff.variete_id != vid { continue; } }
            if let Some(ref dd) = f.date_debut { if &aff.date_fin < dd { continue; } }
            if let Some(ref df) = f.date_fin { if &aff.date_debut > df { continue; } }

            let vi = var_map.get(&aff.variete_id);
            let emp = emp_map.get(&aff.emplacement_id).cloned().unwrap_or(EmplacementResume {
                id: aff.emplacement_id, emp_type: "godet".to_string(),
                tour_id: None, tour_numero: None, bac_id: None, bac_numero: None,
                plateau_id: None, plateau_numero: None, position: None, nom: None, ordre: None,
                libelle: format!("Emplacement #{}", aff.emplacement_id),
            });

            let chevauchantes: Vec<EtapeSuccession> = occ_by_emp
                .get(&aff.emplacement_id)
                .map(|list| {
                    list.iter()
                        .filter(|e| {
                            let ed = e.date_debut.as_deref().unwrap_or("0000-01-01");
                            let ef = e.date_fin.as_deref().unwrap_or("9999-12-31");
                            ed <= aff.date_fin.as_str() && ef >= aff.date_debut.as_str()
                        })
                        .cloned()
                        .collect()
                })
                .unwrap_or_default();

            let meme_var: Vec<EtapeSuccession> = chevauchantes.iter().filter(|e| e.variete_id == aff.variete_id).cloned().collect();
            let occupe = !chevauchantes.is_empty();
            let var_conf = !meme_var.is_empty();
            let statut_conf = if var_conf { "conforme" } else if occupe { "variete_differente" } else { "non_occupe" };

            let refs = if var_conf { &meme_var } else { &chevauchantes };
            let toutes_term = !refs.is_empty() && refs.iter().all(|e| e.date_fin.is_some());
            let dd_reelle = refs.iter().filter_map(|e| e.date_debut.clone()).min();
            let df_reelle = if toutes_term { refs.iter().filter_map(|e| e.date_fin.clone()).max() } else { None };

            let mut recs_assoc = Vec::new();
            let mut p_seen = HashSet::new();
            let mut g_seen = HashSet::new();
            for e in refs {
                if e.source == "plant" && p_seen.insert(e.source_id) {
                    if let Some(v) = rec_by_plant.get(&e.source_id) { recs_assoc.extend(v.iter().cloned()); }
                } else if e.source == "groupe" && g_seen.insert(e.source_id) {
                    if let Some(v) = rec_by_groupe.get(&e.source_id) { recs_assoc.extend(v.iter().cloned()); }
                }
            }
            let qtot: f64 = recs_assoc.iter().map(|x| x.1).sum();
            let pdate = recs_assoc.iter().map(|x| x.0.clone()).min();
            let ddate = recs_assoc.iter().map(|x| x.0.clone()).max();

            ecarts_occ.push(EcartAffectationOccupation {
                affectation_id: aff.id,
                plan_occupation_id: aff.plan_occupation_id,
                variete_id: aff.variete_id,
                variete_nom: vi.map(|v| v.nom.clone()).unwrap_or_else(|| format!("Variété #{}", aff.variete_id)),
                culture_id: vi.map(|v| v.culture_id).unwrap_or(0),
                culture_nom: vi.map(|v| v.culture_nom.clone()).unwrap_or_else(|| "Culture inconnue".to_string()),
                emplacement: emp,
                ecart_jours_debut: dd_reelle.as_deref().map(|d| diff_jours_iso(&aff.date_debut, d)),
                ecart_jours_fin: df_reelle.as_deref().map(|d| diff_jours_iso(&aff.date_fin, d)),
                date_debut_prevue: aff.date_debut,
                date_fin_prevue: aff.date_fin,
                occupe,
                variete_conforme: var_conf,
                statut_conformite: statut_conf.to_string(),
                date_debut_reelle: dd_reelle,
                date_fin_reelle: df_reelle,
                occupations_reelles: chevauchantes,
                recoltes: EcartRecolteResume {
                    nombre_recoltes: recs_assoc.len(),
                    quantite_totale: qtot,
                    unite_recolte: vi.map(|v| v.unite_recolte.clone()).unwrap_or_else(|| "g".to_string()),
                    premiere_date: pdate,
                    derniere_date: ddate,
                },
            });
        }
    }

    let valid_ecarts: Vec<i64> = ecarts_semis.iter().filter_map(|e| e.ecart_jours_semis).collect();
    let ecart_moy = if valid_ecarts.is_empty() {
        None
    } else {
        let avg = valid_ecarts.iter().sum::<i64>() as f64 / valid_ecarts.len() as f64;
        Some((avg * 10.0).round() / 10.0)
    };

    let synthese = SyntheseEcarts {
        total_plans_semis: ecarts_semis.len(),
        plans_semis_realises: ecarts_semis.iter().filter(|e| e.statut == "réalisé").count(),
        plans_semis_avec_reel: ecarts_semis.iter().filter(|e| e.date_reelle.is_some()).count(),
        ecart_moyen_jours_semis: ecart_moy,
        total_affectations: ecarts_occ.len(),
        affectations_conformes: ecarts_occ.iter().filter(|e| e.statut_conformite == "conforme").count(),
        affectations_variete_differente: ecarts_occ.iter().filter(|e| e.statut_conformite == "variete_differente").count(),
        affectations_non_occupees: ecarts_occ.iter().filter(|e| e.statut_conformite == "non_occupe").count(),
        total_recoltes_enregistrees: ecarts_occ.iter().map(|e| e.recoltes.nombre_recoltes).sum(),
    };

    Ok(SuiviEcartsResultat {
        ecarts_semis,
        plan_occupation_reference: plan_ref.map(|p| PlanOccupationRefSummary {
            id: p.id,
            date_creation: p.date_creation,
            statut_validation: p.statut_validation,
            date_validation: p.date_validation,
        }),
        ecarts_occupation: ecarts_occ,
        synthese,
    })
}
