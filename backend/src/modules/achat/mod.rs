use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use serde_json::json;

use crate::db::with_savepoint;
use crate::error::{AppError, AppResult};
use crate::modules::cultures_semences::{creer_lot_graines, CreerLotGrainesInput, LotGrainesRecord};
use crate::modules::emplacements::verifier_capacite_emplacement;
use crate::modules::plants::{enregistrer_achat_plants, EnregistrerAchatPlantsInput, PlantRecord};
use crate::modules::tracabilite::{enregistrer_operation, JournalOperationRecord};
use crate::shared::dates::{today_iso, validate_iso_date};
use crate::shared::enums::{
    validate_enum, ORIGINES_ACHAT, STATUTS_ACHAT, TYPES_ACHAT, TYPES_SEMENCE, UNITES_ACHAT,
};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AchatARealiserRecord {
    pub id: i64,
    #[serde(rename = "type")]
    pub achat_type: String,
    pub variete_id: i64,
    pub quantite: f64,
    pub unite: String,
    pub date_cible: String,
    pub origine: String,
    pub plan_semis_id: Option<i64>,
    pub statut: String,
    pub fournisseur_id: Option<i64>,
    pub reference_fournisseur: Option<String>,
    pub date_achat: Option<String>,
    pub lot_cree_id: Option<i64>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AchatPlanSemisResume {
    pub id: i64,
    pub date_prevue: String,
    pub mode: String,
    pub quantite: i64,
    pub statut: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AchatLotCreeResume {
    pub id: i64,
    pub type_semence: String,
    pub quantite_initiale: f64,
    pub unite: String,
    pub date_achat: Option<String>,
    pub reference_fournisseur: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AchatEnrichi {
    #[serde(flatten)]
    pub achat: AchatARealiserRecord,
    pub variete_nom: String,
    pub culture_id: i64,
    pub culture_nom: String,
    pub unite_recolte: String,
    pub fournisseur_nom: Option<String>,
    pub plan_semis: Option<AchatPlanSemisResume>,
    pub lot_cree: Option<AchatLotCreeResume>,
}

const SELECT_ACHAT_ENRICHI: &str = "
    SELECT a.id, a.type, a.variete_id, a.quantite, a.unite, a.date_cible, a.origine,
           a.plan_semis_id, a.statut, a.fournisseur_id, a.reference_fournisseur, a.date_achat, a.lot_cree_id,
           v.nom AS variete_nom, c.id AS culture_id, c.nom AS culture_nom, c.unite_recolte,
           f.nom AS fournisseur_nom,
           ps.id AS ps_id, ps.date_prevue AS ps_dp, ps.mode AS ps_mode, ps.quantite AS ps_qte, ps.statut AS ps_statut,
           lg.id AS lg_id, lg.type_semence AS lg_ts, lg.quantite_initiale AS lg_qi, lg.unite AS lg_u,
           lg.date_achat AS lg_da, lg.reference_fournisseur AS lg_ref
    FROM achat_a_realiser a
    INNER JOIN variete v ON a.variete_id = v.id
    INNER JOIN culture c ON v.culture_id = c.id
    LEFT JOIN fournisseur f ON a.fournisseur_id = f.id
    LEFT JOIN plan_semis ps ON a.plan_semis_id = ps.id
    LEFT JOIN lot_graines lg ON a.lot_cree_id = lg.id
";

fn map_achat_enrichi(r: &rusqlite::Row<'_>) -> rusqlite::Result<AchatEnrichi> {
    let ps_id: Option<i64> = r.get("ps_id")?;
    let plan_semis = match ps_id {
        Some(id) => Some(AchatPlanSemisResume {
            id,
            date_prevue: r.get("ps_dp")?,
            mode: r.get("ps_mode")?,
            quantite: r.get("ps_qte")?,
            statut: r.get("ps_statut")?,
        }),
        None => None,
    };
    let lg_id: Option<i64> = r.get("lg_id")?;
    let lot_cree = match lg_id {
        Some(id) => Some(AchatLotCreeResume {
            id,
            type_semence: r.get("lg_ts")?,
            quantite_initiale: r.get("lg_qi")?,
            unite: r.get("lg_u")?,
            date_achat: r.get("lg_da")?,
            reference_fournisseur: r.get("lg_ref")?,
        }),
        None => None,
    };
    Ok(AchatEnrichi {
        achat: AchatARealiserRecord {
            id: r.get("id")?,
            achat_type: r.get("type")?,
            variete_id: r.get("variete_id")?,
            quantite: r.get("quantite")?,
            unite: r.get("unite")?,
            date_cible: r.get("date_cible")?,
            origine: r.get("origine")?,
            plan_semis_id: r.get("plan_semis_id")?,
            statut: r.get("statut")?,
            fournisseur_id: r.get("fournisseur_id")?,
            reference_fournisseur: r.get("reference_fournisseur")?,
            date_achat: r.get("date_achat")?,
            lot_cree_id: r.get("lot_cree_id")?,
        },
        variete_nom: r.get("variete_nom")?,
        culture_id: r.get("culture_id")?,
        culture_nom: r.get("culture_nom")?,
        unite_recolte: r.get("unite_recolte")?,
        fournisseur_nom: r.get("fournisseur_nom")?,
        plan_semis,
        lot_cree,
    })
}

#[derive(Debug, Default, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FiltrerAchatsInput {
    pub statut: Option<String>,
    #[serde(rename = "type")]
    pub achat_type: Option<String>,
    pub origine: Option<String>,
    pub variete_id: Option<i64>,
    pub date_debut: Option<String>,
    pub date_fin: Option<String>,
}

pub fn lister_achats(conn: &Connection, f: FiltrerAchatsInput) -> AppResult<Vec<AchatEnrichi>> {
    if let Some(ref d) = f.date_debut { validate_iso_date(d)?; }
    if let Some(ref d) = f.date_fin { validate_iso_date(d)?; }
    if let (Some(a), Some(b)) = (&f.date_debut, &f.date_fin) {
        if a > b { return Err(AppError::validation("dateDebut doit être antérieure ou égale à dateFin.")); }
    }
    let mut clauses = Vec::new();
    let mut vals: Vec<rusqlite::types::Value> = Vec::new();
    if let Some(ref s) = f.statut { validate_enum(s, STATUTS_ACHAT, "Statut")?; clauses.push("a.statut = ?".to_string()); vals.push(s.clone().into()); }
    if let Some(ref t) = f.achat_type { validate_enum(t, TYPES_ACHAT, "Type d'achat")?; clauses.push("a.type = ?".to_string()); vals.push(t.clone().into()); }
    if let Some(ref o) = f.origine { validate_enum(o, ORIGINES_ACHAT, "Origine")?; clauses.push("a.origine = ?".to_string()); vals.push(o.clone().into()); }
    if let Some(v) = f.variete_id { clauses.push("a.variete_id = ?".to_string()); vals.push(v.into()); }
    if let Some(ref d) = f.date_debut { clauses.push("a.date_cible >= ?".to_string()); vals.push(d.clone().into()); }
    if let Some(ref d) = f.date_fin { clauses.push("a.date_cible <= ?".to_string()); vals.push(d.clone().into()); }

    let where_sql = if clauses.is_empty() { String::new() } else { format!("WHERE {}", clauses.join(" AND ")) };
    let sql = format!("{SELECT_ACHAT_ENRICHI} {where_sql} ORDER BY a.date_cible ASC, a.id ASC");
    Ok(conn
        .prepare(&sql)?
        .query_map(rusqlite::params_from_iter(vals.iter()), map_achat_enrichi)?
        .collect::<Result<Vec<_>, _>>()?)
}

pub fn obtenir_achat(conn: &Connection, id: i64) -> AppResult<AchatEnrichi> {
    let sql = format!("{SELECT_ACHAT_ENRICHI} WHERE a.id = ?1");
    conn.query_row(&sql, params![id], map_achat_enrichi)
        .optional()?
        .ok_or_else(|| AppError::not_found(format!("Achat à réaliser introuvable (id={id}).")))
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreerAchatARealiserInput {
    #[serde(rename = "type")]
    pub achat_type: String,
    pub variete_id: i64,
    pub quantite: f64,
    pub unite: String,
    pub date_cible: String,
    pub origine: String,
    pub plan_semis_id: Option<i64>,
}

pub fn creer_achat_a_realiser(conn: &Connection, input: CreerAchatARealiserInput) -> AppResult<AchatEnrichi> {
    validate_enum(&input.achat_type, TYPES_ACHAT, "Type d'achat")?;
    validate_enum(&input.unite, UNITES_ACHAT, "Unité")?;
    validate_enum(&input.origine, ORIGINES_ACHAT, "Origine")?;
    validate_iso_date(&input.date_cible)?;
    if !(input.quantite > 0.0 && input.quantite.is_finite()) {
        return Err(AppError::validation("La quantité à acheter doit être strictement positive."));
    }
    if input.achat_type == "graine" && input.unite != "graines" && input.unite != "grammes" {
        return Err(AppError::validation("Pour un achat de type « graine », l'unité doit être « graines » ou « grammes »."));
    }
    if input.achat_type == "plant" && input.unite != "plants" {
        return Err(AppError::validation("Pour un achat de type « plant », l'unité doit être « plants »."));
    }
    if input.origine == "planification" && input.plan_semis_id.is_none() {
        return Err(AppError::validation("planSemisId est obligatoire lorsque l'origine de l'achat est « planification »."));
    }
    if input.origine == "manuel" && input.plan_semis_id.is_some() {
        return Err(AppError::validation("planSemisId ne doit pas être renseigné pour un achat d'origine « manuel »."));
    }

    with_savepoint(conn, "sp_creer_achat", |tx| {
        let var_nom: String = tx
            .query_row("SELECT nom FROM variete WHERE id = ?1", params![input.variete_id], |r| r.get(0))
            .optional()?
            .ok_or_else(|| AppError::not_found(format!("Variété introuvable (id={}).", input.variete_id)))?;
        if let Some(ps_id) = input.plan_semis_id {
            if tx.query_row("SELECT id FROM plan_semis WHERE id = ?1", params![ps_id], |r| r.get::<_, i64>(0)).optional()?.is_none() {
                return Err(AppError::not_found(format!("Plan de semis introuvable (id={ps_id}).")));
            }
        }

        let id: i64 = tx.query_row(
            "INSERT INTO achat_a_realiser
             (type, variete_id, quantite, unite, date_cible, origine, plan_semis_id, statut)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 'à acheter') RETURNING id",
            params![&input.achat_type, input.variete_id, input.quantite, &input.unite, &input.date_cible, &input.origine, input.plan_semis_id],
            |r| r.get(0),
        )?;

        let res_txt = if input.origine == "planification" {
            format!("Statut : à acheter (issu du plan de semis #{})", input.plan_semis_id.unwrap())
        } else {
            "Statut : à acheter (saisie manuelle)".to_string()
        };
        enregistrer_operation(
            tx,
            &today_iso(),
            "achat",
            Some(&format!(
                "Création d'un achat à réaliser #{id} ({}) : {} {} de {var_nom} — date cible {}",
                input.achat_type, input.quantite, input.unite, input.date_cible
            )),
            Some(&res_txt),
            Some(&format!("achat_a_realiser:{id}")),
        )?;

        obtenir_achat(tx, id)
    })
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EnregistrerAchatRealiseInput {
    pub fournisseur_id: i64,
    pub date_achat: String,
    pub reference_fournisseur: Option<String>,
    pub type_semence: Option<String>,
    pub emplacement_ids: Option<Vec<i64>>,
    pub date_cible_recolte: Option<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EnregistrerAchatRealiseResult {
    pub achat: AchatEnrichi,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub lot_cree: Option<LotGrainesRecord>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub plants_crees: Option<Vec<PlantRecord>>,
    pub journal_entry: JournalOperationRecord,
}

pub fn enregistrer_achat_realise(
    conn: &Connection,
    achat_id: i64,
    input: EnregistrerAchatRealiseInput,
) -> AppResult<EnregistrerAchatRealiseResult> {
    validate_iso_date(&input.date_achat)?;
    if let Some(ref ts) = input.type_semence {
        validate_enum(ts, TYPES_SEMENCE, "Type de semence")?;
    }
    if let Some(ref d) = input.date_cible_recolte {
        validate_iso_date(d)?;
    }

    with_savepoint(conn, "sp_realiser_achat", |tx| {
        let ex = tx
            .query_row(
                "SELECT id, type, variete_id, quantite, unite, date_cible, origine,
                        plan_semis_id, statut, fournisseur_id, reference_fournisseur, date_achat, lot_cree_id
                 FROM achat_a_realiser WHERE id = ?1",
                params![achat_id],
                |r| Ok(AchatARealiserRecord {
                    id: r.get(0)?, achat_type: r.get(1)?, variete_id: r.get(2)?, quantite: r.get(3)?,
                    unite: r.get(4)?, date_cible: r.get(5)?, origine: r.get(6)?, plan_semis_id: r.get(7)?,
                    statut: r.get(8)?, fournisseur_id: r.get(9)?, reference_fournisseur: r.get(10)?,
                    date_achat: r.get(11)?, lot_cree_id: r.get(12)?,
                }),
            )
            .optional()?
            .ok_or_else(|| AppError::not_found(format!("Achat à réaliser introuvable (id={achat_id}).")))?;

        if ex.statut != "à acheter" {
            return Err(AppError::conflict_with_details(
                format!("L'achat #{achat_id} a déjà été réalisé (statut courant : « {} »).", ex.statut),
                json!({ "achatId": achat_id, "statut": ex.statut }),
            ));
        }

        let fourn_nom: String = tx
            .query_row("SELECT nom FROM fournisseur WHERE id = ?1", params![input.fournisseur_id], |r| r.get(0))
            .optional()?
            .ok_or_else(|| AppError::not_found(format!("Fournisseur introuvable (id={}).", input.fournisseur_id)))?;

        let var_nom: String = tx
            .query_row("SELECT nom FROM variete WHERE id = ?1", params![ex.variete_id], |r| r.get(0))
            .optional()?
            .ok_or_else(|| AppError::not_found(format!("Variété introuvable (id={}).", ex.variete_id)))?;

        let ref_f = input.reference_fournisseur.as_deref().map(str::trim).filter(|s| !s.is_empty()).map(String::from);

        if ex.achat_type == "graine" {
            if ex.unite != "graines" && ex.unite != "grammes" {
                return Err(AppError::validation(format!("Unité incompatible pour un achat de graines : « {} ».", ex.unite)));
            }
            let type_sem = input.type_semence.unwrap_or_else(|| "fertile".to_string());
            let lot_cree = creer_lot_graines(
                tx,
                CreerLotGrainesInput {
                    variete_id: ex.variete_id,
                    type_semence: type_sem.clone(),
                    origine: "achat".to_string(),
                    fournisseur_id: Some(input.fournisseur_id),
                    reference_fournisseur: ref_f.clone(),
                    date_achat: Some(input.date_achat.clone()),
                    plant_production_id: None,
                    date_recolte_graines: None,
                    quantite_initiale: ex.quantite,
                    unite: ex.unite.clone(),
                },
            )?;

            tx.execute(
                "UPDATE achat_a_realiser SET statut = 'acheté', fournisseur_id = ?1, reference_fournisseur = ?2, date_achat = ?3, lot_cree_id = ?4 WHERE id = ?5",
                params![input.fournisseur_id, &ref_f, &input.date_achat, lot_cree.id, ex.id],
            )?;

            let journal_entry = enregistrer_operation(
                tx,
                &input.date_achat,
                "achat",
                Some(&format!(
                    "Achat réalisé #{} — {} {} de {var_nom} chez {fourn_nom}{}",
                    ex.id, ex.quantite, ex.unite,
                    ref_f.as_deref().map(|r| format!(" (réf. {r})")).unwrap_or_default()
                )),
                Some(&format!("Statut → acheté ; nouveau lot de graines #{} créé ({type_sem})", lot_cree.id)),
                Some(&format!("achat_a_realiser:{}", ex.id)),
            )?;

            return Ok(EnregistrerAchatRealiseResult {
                achat: obtenir_achat(tx, ex.id)?,
                lot_cree: Some(lot_cree),
                plants_crees: None,
                journal_entry,
            });
        }

        // Type == "plant"
        let nb_plants = ex.quantite.round() as i64;
        if nb_plants < 1 {
            return Err(AppError::validation(format!("La quantité de plants de l'achat #{} est invalide ({}).", ex.id, ex.quantite)));
        }
        let emp_ids = input
            .emplacement_ids
            .filter(|v| !v.is_empty())
            .ok_or_else(|| AppError::validation("emplacementIds est obligatoire pour enregistrer un achat de plants."))?;

        let emp_ids_effectifs = if emp_ids.len() as i64 == nb_plants {
            emp_ids
        } else if emp_ids.len() == 1 && nb_plants > 1 {
            let seul_id = emp_ids[0];
            let check = verifier_capacite_emplacement(tx, seul_id, nb_plants, false)?;
            if check.emplacement.emp_type == "alvéole" {
                return Err(AppError::validation(format!(
                    "Un plant acheté ne peut pas être installé dans une alvéole de plateau (emplacement #{seul_id})."
                )));
            }
            if check.capacite_max.is_some() {
                return Err(AppError::validation(format!(
                    "L'emplacement #{seul_id} ne dispose pas d'une capacité illimitée pour accueillir {nb_plants} plants."
                )));
            }
            vec![seul_id; nb_plants as usize]
        } else {
            return Err(AppError::validation_with_details(
                format!(
                    "Le nombre d'emplacements fournis ({}) doit correspondre à la quantité de plants ({nb_plants}), ou désigner un unique emplacement de capacité illimitée.",
                    emp_ids.len()
                ),
                json!({ "attendus": nb_plants, "recus": emp_ids.len() }),
            ));
        };

        let ap_res = enregistrer_achat_plants(
            tx,
            EnregistrerAchatPlantsInput {
                variete_id: ex.variete_id,
                fournisseur_id: input.fournisseur_id,
                reference_fournisseur: ref_f.clone(),
                date_achat: Some(input.date_achat.clone()),
                emplacement_ids: emp_ids_effectifs,
                date_cible_recolte: input.date_cible_recolte,
            },
        )?;

        tx.execute(
            "UPDATE achat_a_realiser SET statut = 'acheté', fournisseur_id = ?1, reference_fournisseur = ?2, date_achat = ?3 WHERE id = ?4",
            params![input.fournisseur_id, &ref_f, &input.date_achat, ex.id],
        )?;

        let pids_txt = ap_res.plants.iter().map(|p| format!("#{}", p.id)).collect::<Vec<_>>().join(", ");
        let details = format!(
            "Achat réalisé #{} — {} plant(s) de {var_nom} chez {fourn_nom}{}",
            ex.id, ap_res.plants.len(),
            ref_f.as_deref().map(|r| format!(" (réf. {r})")).unwrap_or_default()
        );
        let resultat = format!("Statut → acheté ; {} plant(s) créés en croissance ({pids_txt})", ap_res.plants.len());
        let src = format!("achat_a_realiser:{}", ex.id);

        let journal_entry = tx.query_row(
            "UPDATE journal_operations SET details = ?1, resultat = ?2, operation_source = ?3 WHERE id = ?4
             RETURNING id, date, type_operation, details, resultat, operation_source, created_at",
            params![details, resultat, src, ap_res.journal_entry.id],
            |r| Ok(JournalOperationRecord {
                id: r.get(0)?, date: r.get(1)?, type_operation: r.get(2)?,
                details: r.get(3)?, resultat: r.get(4)?, operation_source: r.get(5)?, created_at: r.get(6)?,
            }),
        )?;

        Ok(EnregistrerAchatRealiseResult {
            achat: obtenir_achat(tx, ex.id)?,
            lot_cree: None,
            plants_crees: Some(ap_res.plants),
            journal_entry,
        })
    })
}

pub fn supprimer_achat(conn: &Connection, id: i64) -> AppResult<AchatARealiserRecord> {
    with_savepoint(conn, "sp_del_achat", |tx| {
        let ex = tx
            .query_row(
                "SELECT id, type, variete_id, quantite, unite, date_cible, origine,
                        plan_semis_id, statut, fournisseur_id, reference_fournisseur, date_achat, lot_cree_id
                 FROM achat_a_realiser WHERE id = ?1",
                params![id],
                |r| Ok(AchatARealiserRecord {
                    id: r.get(0)?, achat_type: r.get(1)?, variete_id: r.get(2)?, quantite: r.get(3)?,
                    unite: r.get(4)?, date_cible: r.get(5)?, origine: r.get(6)?, plan_semis_id: r.get(7)?,
                    statut: r.get(8)?, fournisseur_id: r.get(9)?, reference_fournisseur: r.get(10)?,
                    date_achat: r.get(11)?, lot_cree_id: r.get(12)?,
                }),
            )
            .optional()?
            .ok_or_else(|| AppError::not_found(format!("Achat à réaliser introuvable (id={id}).")))?;

        if ex.statut == "acheté" {
            return Err(AppError::conflict_with_details(
                format!("Impossible de supprimer l'achat #{id} car il est déjà réalisé (statut « acheté »)."),
                json!({ "achatId": id, "statut": ex.statut }),
            ));
        }

        tx.execute("DELETE FROM achat_a_realiser WHERE id = ?1", params![id])?;
        Ok(ex)
    })
}
