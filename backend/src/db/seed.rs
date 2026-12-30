use std::collections::HashMap;
use chrono::{Datelike, Utc};
use rusqlite::{params, Connection, OptionalExtension};
use serde::Serialize;

use crate::db::seed_data::{
    AGENCEMENT_VISUEL_DEFAUT, CONSOMMABLES_DEFAUT, CULTURES_EMPLACEMENTS_SEED,
    MOTIFS_GASPILLAGE_DEFAUT, TYPES_TACHES_DEFAUT, VALEURS_CIBLES_EAU_DEFAUT,
};
use crate::error::AppResult;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SeedSummary {
    pub bacs: i64,
    pub tours: i64,
    pub godets: i64,
    pub seaux: i64,
    pub plateaux: i64,
    pub alveoles: i64,
    pub cultures: i64,
    pub emplacements_adaptes: i64,
    pub cibles_eau: i64,
    pub consommables: i64,
    pub types_taches: i64,
    pub motifs_gaspillage: i64,
    pub agencement: i64,
    pub demo_applique: bool,
}

pub fn seed_database(
    conn: &mut Connection,
    demo: bool,
    annee_campagne: Option<i32>,
) -> AppResult<SeedSummary> {
    let annee = annee_campagne.unwrap_or_else(|| Utc::now().year());

    let tx = conn.transaction()?;

    // 1. 3 bacs (B1..B3)
    let mut bac_ids = HashMap::new();
    for i in 1..=3 {
        let numero = format!("B{i}");
        tx.execute(
            "INSERT OR IGNORE INTO bac (numero) VALUES (?1)",
            params![&numero],
        )?;
        let id: i64 = tx.query_row(
            "SELECT id FROM bac WHERE numero = ?1",
            params![&numero],
            |r| r.get(0),
        )?;
        bac_ids.insert(numero, id);
    }

    // 2. 12 tours (T1..T12) x 9 godets + 12 seaux (S1..S12)
    let mut tour_ids = HashMap::new();
    for i in 1..=12 {
        let numero = format!("T{i}");
        tx.execute(
            "INSERT OR IGNORE INTO tour (numero) VALUES (?1)",
            params![&numero],
        )?;
        let tour_id: i64 = tx.query_row(
            "SELECT id FROM tour WHERE numero = ?1",
            params![&numero],
            |r| r.get(0),
        )?;
        tour_ids.insert(numero, tour_id);

        for pos in 1..=9 {
            let exists: Option<i64> = tx
                .query_row(
                    "SELECT id FROM emplacement WHERE type = 'godet' AND tour_id = ?1 AND position = ?2",
                    params![tour_id, pos],
                    |r| r.get(0),
                )
                .optional()?;
            if exists.is_none() {
                tx.execute(
                    "INSERT INTO emplacement (type, tour_id, position) VALUES ('godet', ?1, ?2)",
                    params![tour_id, pos],
                )?;
            }
        }

        let seau_exists: Option<i64> = tx
            .query_row(
                "SELECT id FROM emplacement WHERE type = 'seau' AND tour_id = ?1",
                params![tour_id],
                |r| r.get(0),
            )
            .optional()?;
        if seau_exists.is_none() {
            let nom_seau = format!("S{i}");
            tx.execute(
                "INSERT INTO emplacement (type, tour_id, nom) VALUES ('seau', ?1, ?2)",
                params![tour_id, nom_seau],
            )?;
        }
    }

    // 3. 8 plateaux (P1..P8) x 24 alvéoles (1..24)
    for i in 1..=8 {
        let numero = format!("P{i}");
        tx.execute(
            "INSERT OR IGNORE INTO plateau_semis (numero) VALUES (?1)",
            params![&numero],
        )?;
        let plateau_id: i64 = tx.query_row(
            "SELECT id FROM plateau_semis WHERE numero = ?1",
            params![&numero],
            |r| r.get(0),
        )?;

        for pos in 1..=24 {
            let exists: Option<i64> = tx
                .query_row(
                    "SELECT id FROM emplacement WHERE type = 'alvéole' AND plateau_id = ?1 AND position = ?2",
                    params![plateau_id, pos],
                    |r| r.get(0),
                )
                .optional()?;
            if exists.is_none() {
                tx.execute(
                    "INSERT INTO emplacement (type, plateau_id, position) VALUES ('alvéole', ?1, ?2)",
                    params![plateau_id, pos],
                )?;
            }
        }
    }

    // 4. Agencement visuel par défaut
    for item in AGENCEMENT_VISUEL_DEFAUT {
        let tour_id = if item.type_element == "tour" {
            tour_ids.get(item.code_element).copied()
        } else {
            None
        };
        let bac_id = if item.type_element == "bac" {
            bac_ids.get(item.code_element).copied()
        } else {
            None
        };
        tx.execute(
            "INSERT OR IGNORE INTO agencement_visuel
             (type_element, code_element, tour_id, bac_id, x, y, largeur, hauteur, orientation, label)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
            params![
                item.type_element,
                item.code_element,
                tour_id,
                bac_id,
                item.x,
                item.y,
                item.largeur,
                item.hauteur,
                item.orientation,
                item.label,
            ],
        )?;
    }

    // 5. Consommables de semis
    for c in CONSOMMABLES_DEFAUT {
        tx.execute(
            "INSERT OR IGNORE INTO consommable_semis (type, stock, seuil_alerte) VALUES (?1, ?2, ?3)",
            params![c.type_conso, c.stock, c.seuil_alerte],
        )?;
    }

    // 6. Valeurs cibles d'eau
    for c in VALEURS_CIBLES_EAU_DEFAUT {
        tx.execute(
            "INSERT OR IGNORE INTO valeur_cible_eau (parametre, valeur_min, valeur_max, unite)
             VALUES (?1, ?2, ?3, ?4)",
            params![c.parametre, c.valeur_min, c.valeur_max, c.unite],
        )?;
    }

    // 7. 55 cultures + emplacements adaptés
    for cult in CULTURES_EMPLACEMENTS_SEED {
        tx.execute(
            "INSERT OR IGNORE INTO culture (nom, unite_recolte) VALUES (?1, ?2)",
            params![cult.nom, cult.unite_recolte],
        )?;
        let cult_id: i64 = tx.query_row(
            "SELECT id FROM culture WHERE nom = ?1",
            params![cult.nom],
            |r| r.get(0),
        )?;
        for (idx, support) in cult.supports.iter().enumerate() {
            tx.execute(
                "INSERT OR IGNORE INTO emplacement_adapte (culture_id, type_emplacement, preference)
                 VALUES (?1, ?2, ?3)",
                params![cult_id, support, (idx + 1) as i64],
            )?;
        }
    }

    // 8. Types de tâches
    for nom in TYPES_TACHES_DEFAUT {
        tx.execute(
            "INSERT OR IGNORE INTO type_tache (nom) VALUES (?1)",
            params![nom],
        )?;
    }

    // 9. Motifs de gaspillage
    for nom in MOTIFS_GASPILLAGE_DEFAUT {
        tx.execute(
            "INSERT OR IGNORE INTO motif_gaspillage (nom) VALUES (?1)",
            params![nom],
        )?;
    }

    // 10. Campagne de l'année en cours
    let nom_campagne = annee.to_string();
    let date_debut = format!("{annee}-01-01");
    let date_fin = format!("{annee}-12-31");
    tx.execute(
        "INSERT OR IGNORE INTO campagne (nom, date_debut, date_fin) VALUES (?1, ?2, ?3)",
        params![nom_campagne, date_debut, date_fin],
    )?;

    // 11. Mode démo optionnel
    if demo {
        seed_demo_data(&tx, annee)?;
    }

    tx.commit()?;

    Ok(SeedSummary {
        bacs: count_table(conn, "SELECT COUNT(*) FROM bac")?,
        tours: count_table(conn, "SELECT COUNT(*) FROM tour")?,
        godets: count_table(conn, "SELECT COUNT(*) FROM emplacement WHERE type = 'godet'")?,
        seaux: count_table(conn, "SELECT COUNT(*) FROM emplacement WHERE type = 'seau'")?,
        plateaux: count_table(conn, "SELECT COUNT(*) FROM plateau_semis")?,
        alveoles: count_table(conn, "SELECT COUNT(*) FROM emplacement WHERE type = 'alvéole'")?,
        cultures: count_table(conn, "SELECT COUNT(*) FROM culture")?,
        emplacements_adaptes: count_table(conn, "SELECT COUNT(*) FROM emplacement_adapte")?,
        cibles_eau: count_table(conn, "SELECT COUNT(*) FROM valeur_cible_eau")?,
        consommables: count_table(conn, "SELECT COUNT(*) FROM consommable_semis")?,
        types_taches: count_table(conn, "SELECT COUNT(*) FROM type_tache")?,
        motifs_gaspillage: count_table(conn, "SELECT COUNT(*) FROM motif_gaspillage")?,
        agencement: count_table(conn, "SELECT COUNT(*) FROM agencement_visuel")?,
        demo_applique: demo,
    })
}

fn count_table(conn: &Connection, sql: &str) -> AppResult<i64> {
    Ok(conn.query_row(sql, [], |r| r.get(0))?)
}

fn seed_demo_data(tx: &rusqlite::Transaction<'_>, annee: i32) -> AppResult<()> {
    let date_ref = format!("{annee}-04-10");
    let now_iso = format!("{annee}-04-10T09:00:00.000Z");

    let mut fournisseur_ids = HashMap::new();
    for nom in ["La Ferme de Sainte Marthe", "Association Kokopelli"] {
        tx.execute("INSERT OR IGNORE INTO fournisseur (nom) VALUES (?1)", params![nom])?;
        let id: i64 = tx.query_row("SELECT id FROM fournisseur WHERE nom = ?1", params![nom], |r| r.get(0))?;
        fournisseur_ids.insert(nom, id);
    }

    struct VarDemo {
        culture_nom: &'static str,
        nom: &'static str,
        semis: &'static str,
        recolte: &'static str,
        t_min: f64,
        t_max: f64,
        eclairage: bool,
        d_min: i64,
        d_max: i64,
    }

    let varietes_demo = [
        VarDemo {
            culture_nom: "Laitues (batavia, feuille de chêne, iceberg, lollo, romaine, sucrine…)",
            nom: "Laitue Batavia",
            semis: r#"[{"debut_mois":2,"fin_mois":9}]"#,
            recolte: r#"[{"debut_mois":4,"fin_mois":11}]"#,
            t_min: 12.0, t_max: 20.0, eclairage: true, d_min: 5, d_max: 10,
        },
        VarDemo {
            culture_nom: "Basilic",
            nom: "Basilic Grand Vert",
            semis: r#"[{"debut_mois":3,"fin_mois":7}]"#,
            recolte: r#"[{"debut_mois":5,"fin_mois":10}]"#,
            t_min: 18.0, t_max: 25.0, eclairage: true, d_min: 7, d_max: 14,
        },
        VarDemo {
            culture_nom: "Tomate cerise",
            nom: "Tomate Cerise Sweet 100",
            semis: r#"[{"debut_mois":2,"fin_mois":4}]"#,
            recolte: r#"[{"debut_mois":6,"fin_mois":10}]"#,
            t_min: 20.0, t_max: 26.0, eclairage: false, d_min: 6, d_max: 12,
        },
        VarDemo {
            culture_nom: "Roquette",
            nom: "Roquette 18 jours",
            semis: r#"[{"debut_mois":3,"fin_mois":10}]"#,
            recolte: r#"[{"debut_mois":4,"fin_mois":11}]"#,
            t_min: 12.0, t_max: 22.0, eclairage: true, d_min: 4, d_max: 8,
        },
        VarDemo {
            culture_nom: "Fraise",
            nom: "Fraisier Charlotte",
            semis: r#"[{"debut_mois":2,"fin_mois":5}]"#,
            recolte: r#"[{"debut_mois":5,"fin_mois":10}]"#,
            t_min: 16.0, t_max: 22.0, eclairage: true, d_min: 14, d_max: 28,
        },
    ];

    let mut variete_ids = HashMap::new();
    for v in &varietes_demo {
        let cult_id: Option<i64> = tx
            .query_row("SELECT id FROM culture WHERE nom = ?1", params![v.culture_nom], |r| r.get(0))
            .optional()?;
        let Some(cult_id) = cult_id else { continue };

        tx.execute(
            "INSERT OR IGNORE INTO variete
             (nom, culture_id, periode_semis, periode_recolte, temperature_germination_min,
              temperature_germination_max, eclairage_germination, duree_germination_min, duree_germination_max)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            params![v.nom, cult_id, v.semis, v.recolte, v.t_min, v.t_max, v.eclairage, v.d_min, v.d_max],
        )?;
        let vid: i64 = tx.query_row(
            "SELECT id FROM variete WHERE culture_id = ?1 AND nom = ?2",
            params![cult_id, v.nom],
            |r| r.get(0),
        )?;
        variete_ids.insert(v.nom, vid);
    }

    let sm_id = fournisseur_ids["La Ferme de Sainte Marthe"];
    let koko_id = fournisseur_ids["Association Kokopelli"];

    let ensure_lot = |var_nom: &str, ref_f: &str, f_id: i64, qte: f64, type_sem: &str| -> AppResult<Option<i64>> {
        let Some(&v_id) = variete_ids.get(var_nom) else { return Ok(None) };
        let existing: Option<i64> = tx
            .query_row(
                "SELECT id FROM lot_graines WHERE variete_id = ?1 AND reference_fournisseur = ?2",
                params![v_id, ref_f],
                |r| r.get(0),
            )
            .optional()?;
        if let Some(id) = existing {
            return Ok(Some(id));
        }
        tx.execute(
            "INSERT INTO lot_graines
             (variete_id, type_semence, origine, fournisseur_id, reference_fournisseur, date_achat, quantite_initiale, unite)
             VALUES (?1, ?2, 'achat', ?3, ?4, ?5, ?6, 'graines')",
            params![v_id, type_sem, f_id, ref_f, format!("{annee}-02-15"), qte],
        )?;
        Ok(Some(tx.last_insert_rowid()))
    };

    let lot_batavia = ensure_lot("Laitue Batavia", "DEMO-BAT-01", sm_id, 200.0, "fertile")?;
    let lot_basilic = ensure_lot("Basilic Grand Vert", "DEMO-BAS-01", koko_id, 300.0, "fertile")?;
    let lot_tomate = ensure_lot("Tomate Cerise Sweet 100", "DEMO-TOM-01", sm_id, 50.0, "hybride F1")?;

    // Zones B1
    if let Some(b1_id) = tx
        .query_row("SELECT id FROM bac WHERE numero = 'B1'", [], |r| r.get::<_, i64>(0))
        .optional()?
    {
        let nb_zones: i64 = tx.query_row(
            "SELECT COUNT(*) FROM emplacement WHERE type = 'zone de bac' AND bac_id = ?1",
            params![b1_id],
            |r| r.get(0),
        )?;
        if nb_zones == 0 {
            tx.execute(
                "INSERT INTO emplacement (type, bac_id, nom, ordre) VALUES ('zone de bac', ?1, 'Zone Ouest', 1)",
                params![b1_id],
            )?;
            tx.execute(
                "INSERT INTO emplacement (type, bac_id, nom, ordre) VALUES ('zone de bac', ?1, 'Zone Est', 2)",
                params![b1_id],
            )?;
        }
    }

    // Plants démo si vide
    let nb_plants: i64 = tx.query_row("SELECT COUNT(*) FROM plant", [], |r| r.get(0))?;
    if nb_plants == 0 {
        if let (Some(lb), Some(lba), Some(lt)) = (lot_batavia, lot_basilic, lot_tomate) {
            let t1_id: i64 = tx.query_row("SELECT id FROM tour WHERE numero = 'T1'", [], |r| r.get(0))?;
            let t1_g1: i64 = tx.query_row("SELECT id FROM emplacement WHERE type='godet' AND tour_id=?1 AND position=1", params![t1_id], |r| r.get(0))?;
            let t1_g2: i64 = tx.query_row("SELECT id FROM emplacement WHERE type='godet' AND tour_id=?1 AND position=2", params![t1_id], |r| r.get(0))?;
            let t1_seau: i64 = tx.query_row("SELECT id FROM emplacement WHERE type='seau' AND tour_id=?1", params![t1_id], |r| r.get(0))?;
            let p1_id: i64 = tx.query_row("SELECT id FROM plateau_semis WHERE numero = 'P1'", [], |r| r.get(0))?;
            let p1_a1: i64 = tx.query_row("SELECT id FROM emplacement WHERE type='alvéole' AND plateau_id=?1 AND position=1", params![p1_id], |r| r.get(0))?;

            // Plant 1: Batavia récoltable
            tx.execute(
                "INSERT INTO plant (variete_id, origine, lot_graines_id, date_semis, nombre_graines, emplacement_id, etat, production_graines, date_cible_recolte)
                 VALUES (?1, 'semis', ?2, ?3, 2, ?4, 'récoltable', 0, ?5)",
                params![variete_ids["Laitue Batavia"], lb, format!("{annee}-03-01"), t1_g1, format!("{annee}-04-15")],
            )?;
            let pb = tx.last_insert_rowid();
            for (ordre, etat, dt) in [
                (1, "semé", format!("{annee}-03-01")),
                (2, "germé", format!("{annee}-03-07")),
                (3, "en croissance", format!("{annee}-03-20")),
                (4, "récoltable", format!("{annee}-04-08")),
            ] {
                tx.execute(
                    "INSERT INTO historique_etat_plant (plant_id, etat, date, ordre) VALUES (?1, ?2, ?3, ?4)",
                    params![pb, etat, dt, ordre],
                )?;
            }

            // Plant 2: Basilic en croissance
            tx.execute(
                "INSERT INTO plant (variete_id, origine, lot_graines_id, date_semis, nombre_graines, emplacement_id, etat, production_graines)
                 VALUES (?1, 'semis', ?2, ?3, 3, ?4, 'en croissance', 0)",
                params![variete_ids["Basilic Grand Vert"], lba, format!("{annee}-03-15"), t1_g2],
            )?;
            let pba = tx.last_insert_rowid();
            for (ordre, etat, dt) in [
                (1, "semé", format!("{annee}-03-15")),
                (2, "germé", format!("{annee}-03-24")),
                (3, "en croissance", format!("{annee}-04-05")),
            ] {
                tx.execute(
                    "INSERT INTO historique_etat_plant (plant_id, etat, date, ordre) VALUES (?1, ?2, ?3, ?4)",
                    params![pba, etat, dt, ordre],
                )?;
            }

            // Plant 3: Tomate cerise en croissance (seau)
            tx.execute(
                "INSERT INTO plant (variete_id, origine, lot_graines_id, date_semis, nombre_graines, emplacement_id, etat, production_graines)
                 VALUES (?1, 'semis', ?2, ?3, 1, ?4, 'en croissance', 0)",
                params![variete_ids["Tomate Cerise Sweet 100"], lt, format!("{annee}-03-05"), t1_seau],
            )?;
            let pt = tx.last_insert_rowid();
            for (ordre, etat, dt) in [
                (1, "semé", format!("{annee}-03-05")),
                (2, "germé", format!("{annee}-03-12")),
                (3, "en croissance", format!("{annee}-04-02")),
            ] {
                tx.execute(
                    "INSERT INTO historique_etat_plant (plant_id, etat, date, ordre) VALUES (?1, ?2, ?3, ?4)",
                    params![pt, etat, dt, ordre],
                )?;
            }

            // Plant 4: Basilic semé en P1-A1
            tx.execute(
                "INSERT INTO plant (variete_id, origine, lot_graines_id, date_semis, nombre_graines, emplacement_id, etat, production_graines, date_cible_germination)
                 VALUES (?1, 'semis', ?2, ?3, 2, ?4, 'semé', 0, ?5)",
                params![variete_ids["Basilic Grand Vert"], lba, &date_ref, p1_a1, format!("{annee}-04-18")],
            )?;
            let ps = tx.last_insert_rowid();
            tx.execute(
                "INSERT INTO historique_etat_plant (plant_id, etat, date, ordre) VALUES (?1, 'semé', ?2, 1)",
                params![ps, &date_ref],
            )?;

            tx.execute(
                "INSERT INTO placement_plateau (plateau_id, date, lieu, exposition, statut, created_at)
                 VALUES (?1, ?2, 'maison', 'lumière', 'suggéré', ?3)",
                params![p1_id, &date_ref, &now_iso],
            )?;
        }
    }

    // Mesures d'eau démo
    let nb_mesures: i64 = tx.query_row("SELECT COUNT(*) FROM mesure_eau", [], |r| r.get(0))?;
    if nb_mesures == 0 {
        for (param, val, ttest) in [
            ("pH", 6.8, "numérique"),
            ("NO3", 50.0, "bandelette"),
            ("température", 21.5, "numérique"),
            ("KH", 80.0, "goutte"),
            ("NO2", 0.0, "bandelette"),
        ] {
            tx.execute(
                "INSERT INTO mesure_eau (date, parametre, valeur, type_test) VALUES (?1, ?2, ?3, ?4)",
                params![&date_ref, param, val, ttest],
            )?;
        }
    }

    // Note libre démo
    let has_note: Option<i64> = tx
        .query_row(
            "SELECT id FROM journal_operations WHERE type_operation = 'note libre' LIMIT 1",
            [],
            |r| r.get(0),
        )
        .optional()?;
    if has_note.is_none() {
        tx.execute(
            "INSERT INTO journal_operations (date, type_operation, details, resultat, operation_source, created_at)
             VALUES (?1, 'note libre', ?2, 'Système nominal', NULL, ?3)",
            params![
                &date_ref,
                "Mise en route de printemps de la serre MyFarm Passion : eau claire, poissons actifs, premiers semis lancés sur P1.",
                &now_iso,
            ],
        )?;
    }

    Ok(())
}
