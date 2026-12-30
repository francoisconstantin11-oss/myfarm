use axum::body::Body;
use axum::http::{Method, Request, StatusCode};
use http_body_util::BodyExt;
use serde_json::{Value, json};
use tower::ServiceExt;

use serre_backend::db::{AppState, open_db, open_memory_db, seed::seed_database};
use serre_backend::routes::build_router;

fn create_test_app() -> axum::Router {
    let mut conn = open_memory_db().expect("open_memory_db");
    seed_database(&mut conn, false, None).expect("seed_database");
    let state = AppState::new(conn);
    build_router(state)
}

async fn send_json(
    app: &axum::Router,
    method: Method,
    uri: &str,
    body: Option<Value>,
) -> (StatusCode, Value) {
    let mut builder = Request::builder().method(method).uri(uri);
    let req = if let Some(b) = body {
        builder = builder.header("content-type", "application/json");
        builder
            .body(Body::from(serde_json::to_vec(&b).unwrap()))
            .unwrap()
    } else {
        builder.body(Body::empty()).unwrap()
    };
    let resp = app.clone().oneshot(req).await.unwrap();
    let status = resp.status();
    let bytes = resp.into_body().collect().await.unwrap().to_bytes();
    let val: Value = serde_json::from_slice(&bytes).unwrap_or_else(|e| {
        panic!(
            "Invalid JSON response for {uri} (status {status}): {e}\nBody: {}",
            String::from_utf8_lossy(&bytes)
        )
    });
    (status, val)
}

#[tokio::test]
async fn test_seed_counts_and_idempotence() {
    let mut conn = open_memory_db().unwrap();
    let r1 = seed_database(&mut conn, false, None).unwrap();
    assert_eq!(r1.bacs, 3);
    assert_eq!(r1.tours, 12);
    assert_eq!(r1.godets, 108);
    assert_eq!(r1.seaux, 12);
    assert_eq!(r1.plateaux, 8);
    assert_eq!(r1.alveoles, 192);
    assert_eq!(r1.cultures, 55);
    assert_eq!(r1.cibles_eau, 5);
    assert_eq!(r1.consommables, 2);
    assert_eq!(r1.types_taches, 15);
    assert_eq!(r1.motifs_gaspillage, 6);
    assert_eq!(r1.agencement, 16);

    // Second run must be idempotent (totals unchanged)
    let r2 = seed_database(&mut conn, false, None).unwrap();
    assert_eq!(r2.cultures, 55);
    assert_eq!(r2.bacs, 3);
    assert_eq!(r2.tours, 12);
    assert_eq!(r2.plateaux, 8);

    // Demo seed must succeed and also be idempotent
    let r3 = seed_database(&mut conn, true, None).unwrap();
    assert!(r3.demo_applique);
    let r4 = seed_database(&mut conn, true, None).unwrap();
    assert!(r4.demo_applique);
    assert_eq!(r4.cultures, 55);
}

#[tokio::test]
async fn test_domaine_1_cultures_semences_and_stocks() {
    let app = create_test_app();

    // GET /api/cultures
    let (status, body) = send_json(&app, Method::GET, "/api/cultures", None).await;
    assert_eq!(status, StatusCode::OK, "body={body}");
    let cultures = body["items"].as_array().unwrap();
    assert_eq!(cultures.len(), 55);
    let first_culture_id = cultures[0]["id"].as_i64().unwrap();

    // GET /api/cultures/{id}
    let (status, detail) = send_json(
        &app,
        Method::GET,
        &format!("/api/cultures/{first_culture_id}"),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK, "detail={detail}");
    assert_eq!(detail["id"].as_i64().unwrap(), first_culture_id);
    assert!(detail["emplacementsAdaptes"].is_array());

    // POST /api/cultures
    let (status, created) = send_json(
        &app,
        Method::POST,
        "/api/cultures",
        Some(json!({
            "nom": "Test Culture Rust",
            "uniteRecolte": "g"
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "created={created}");
    let cid = created["id"].as_i64().unwrap();

    // POST /api/cultures/{id}/emplacements-adaptes
    let (status, emp_ad) = send_json(
        &app,
        Method::POST,
        &format!("/api/cultures/{cid}/emplacements-adaptes"),
        Some(json!({ "typeEmplacement": "godet", "preference": 1 })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "emp_ad={emp_ad}");

    // POST /api/varietes
    let (status, variete) = send_json(
        &app,
        Method::POST,
        "/api/varietes",
        Some(json!({
            "cultureId": cid,
            "nom": "Variété Test A",
            "periodeSemis": [{ "debut_mois": 3, "fin_mois": 5 }],
            "periodeRecolte": [{ "debut_mois": 6, "fin_mois": 9 }],
            "dureeGerminationMin": 5,
            "dureeGerminationMax": 10
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "variete={variete}");
    let vid = variete["id"].as_i64().unwrap();

    // POST /api/fournisseurs
    let (status, fourn) = send_json(
        &app,
        Method::POST,
        "/api/fournisseurs",
        Some(json!({
            "nom": "Kokopelli Test",
            "url": "https://kokopelli-semences.fr"
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "fourn={fourn}");
    let fid = fourn["id"].as_i64().unwrap();

    // POST /api/lots-graines
    let (status, lot) = send_json(
        &app,
        Method::POST,
        "/api/lots-graines",
        Some(json!({
            "varieteId": vid,
            "origine": "achat",
            "fournisseurId": fid,
            "typeSemence": "fertile",
            "quantiteInitiale": 50,
            "unite": "graines",
            "dateAchat": "2026-03-01"
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "lot={lot}");
    assert_eq!(lot["quantiteInitiale"].as_f64().unwrap(), 50.0);

    // POST /api/symbioses
    let (status, symb) = send_json(
        &app,
        Method::POST,
        "/api/symbioses",
        Some(json!({
            "cultureAId": first_culture_id,
            "cultureBId": cid,
            "benefique": true,
            "notes": "Bonne association test"
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "symb={symb}");
    let sid = symb["id"].as_i64().unwrap();

    // DELETE /api/symbioses/{id}
    let (status, _) = send_json(
        &app,
        Method::DELETE,
        &format!("/api/symbioses/{sid}"),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);

    // GET /api/stocks
    let (status, stocks) = send_json(&app, Method::GET, "/api/stocks", None).await;
    assert_eq!(status, StatusCode::OK, "stocks={stocks}");
    assert!(stocks["lotsGraines"].as_array().unwrap().len() >= 1);
    let consos = stocks["consommables"].as_array().unwrap();
    assert!(consos.len() >= 2);
    let plateau_stock = consos.iter().find(|c| c["type"] == "plateau").unwrap();
    assert_eq!(plateau_stock["stock"].as_i64().unwrap(), 8);
    assert!(plateau_stock["derive"].as_bool().unwrap());

    // AI import-reference (SSRF guard)
    let (status, ssrf) = send_json(
        &app,
        Method::POST,
        "/api/ia/import-reference",
        Some(json!({ "url": "http://127.0.0.1:8080/secret" })),
    )
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST, "ssrf={ssrf}");
    assert_eq!(ssrf["erreur"]["code"].as_str().unwrap(), "VALIDATION_INVALIDE");

    // AI import-reference (mock text + confirm)
    let (status, resp) = send_json(
        &app,
        Method::POST,
        "/api/ia/import-reference",
        Some(json!({
            "texte": "Tomate Noire de Crimée - Kokopelli - semis mars à avril - récolte juillet à septembre"
        })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "resp={resp}");
    assert!(resp["brouillon"]["culture"]["nom"].is_string(), "resp={resp}");

    let (status, confirmed) = send_json(
        &app,
        Method::POST,
        "/api/ia/import-reference/confirmer",
        Some(resp["brouillon"].clone()),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "confirmed={confirmed}");
    assert!(confirmed["variete"]["id"].as_i64().is_some());
}

#[tokio::test]
async fn test_domaine_2_emplacements_structure_zones_agencement_occupation() {
    let app = create_test_app();

    // GET /api/structure
    let (status, st) = send_json(&app, Method::GET, "/api/structure", None).await;
    assert_eq!(status, StatusCode::OK, "st={st}");
    assert_eq!(st["bacs"].as_array().unwrap().len(), 3);
    assert_eq!(st["tours"].as_array().unwrap().len(), 12);
    assert_eq!(st["plateaux"].as_array().unwrap().len(), 8);
    let bac1_id = st["bacs"][0]["id"].as_i64().unwrap();

    // POST /api/emplacements/zones
    let (status, zone) = send_json(
        &app,
        Method::POST,
        "/api/emplacements/zones",
        Some(json!({
            "bacId": bac1_id,
            "nom": "Zone Test Nord"
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "zone={zone}");
    let zone_id = zone["id"].as_i64().unwrap();

    // PATCH /api/emplacements/zones
    let (status, zone_upd) = send_json(
        &app,
        Method::PATCH,
        "/api/emplacements/zones",
        Some(json!({ "id": zone_id, "nom": "Zone Test Nord Modifiée" })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "zone_upd={zone_upd}");
    assert_eq!(zone_upd["nom"].as_str().unwrap(), "Zone Test Nord Modifiée");

    // DELETE /api/emplacements/zones
    let (status, del) = send_json(
        &app,
        Method::DELETE,
        "/api/emplacements/zones",
        Some(json!({ "id": zone_id })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "del={del}");
    assert_eq!(del["supprime"]["id"].as_i64().unwrap(), zone_id);

    // GET /api/agencement
    let (status, ag) = send_json(&app, Method::GET, "/api/agencement", None).await;
    assert_eq!(status, StatusCode::OK, "ag={ag}");
    assert_eq!(ag["items"].as_array().unwrap().len(), 16);

    // GET /api/occupation
    let (status, occ) = send_json(&app, Method::GET, "/api/occupation", None).await;
    assert_eq!(status, StatusCode::OK, "occ={occ}");
    assert_eq!(occ["bacs"].as_array().unwrap().len(), 3);
    assert_eq!(occ["tours"].as_array().unwrap().len(), 12);
    assert_eq!(occ["stats"]["totalGodets"].as_i64().unwrap(), 108);
    assert_eq!(occ["stats"]["totalPlateaux"].as_i64().unwrap(), 8);
}

#[tokio::test]
async fn test_domaine_3_and_4_full_plant_lifecycle_recoltes_gaspillages() {
    let app = create_test_app();

    // Get culture, create variete + lot
    let (_, cultures) = send_json(&app, Method::GET, "/api/cultures", None).await;
    let cid = cultures["items"][0]["id"].as_i64().unwrap();
    let (_, variete) = send_json(
        &app,
        Method::POST,
        "/api/varietes",
        Some(json!({ "cultureId": cid, "nom": "Laitue Batavia Test" })),
    )
    .await;
    let vid = variete["id"].as_i64().unwrap();

    let (_, fourn) = send_json(
        &app,
        Method::POST,
        "/api/fournisseurs",
        Some(json!({ "nom": "Fournisseur Plant Test" })),
    )
    .await;
    let fid = fourn["id"].as_i64().unwrap();

    let (status, lot) = send_json(
        &app,
        Method::POST,
        "/api/lots-graines",
        Some(json!({
            "varieteId": vid,
            "origine": "achat",
            "fournisseurId": fid,
            "typeSemence": "fertile",
            "quantiteInitiale": 100,
            "unite": "graines",
            "dateAchat": "2026-03-01"
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "lot={lot}");
    let lot_id = lot["id"].as_i64().unwrap();

    // Get 2 alvéoles from plateau 1 & 2 godets
    let (_, plateaux) = send_json(&app, Method::GET, "/api/plateaux", None).await;
    let plateau_id = plateaux["plateaux"][0]["id"].as_i64().unwrap();
    let (_, empls) = send_json(
        &app,
        Method::GET,
        &format!("/api/emplacements?plateauId={plateau_id}"),
        None,
    )
    .await;
    let alveoles = empls["emplacements"].as_array().unwrap();
    let alv1 = alveoles[0]["id"].as_i64().unwrap();
    let alv2 = alveoles[1]["id"].as_i64().unwrap();
    let alv3 = alveoles[2]["id"].as_i64().unwrap();

    let (_, godets_resp) = send_json(&app, Method::GET, "/api/emplacements?type=godet", None).await;
    let godets = godets_resp["emplacements"].as_array().unwrap();
    let godet1 = godets[0]["id"].as_i64().unwrap();
    let godet2 = godets[1]["id"].as_i64().unwrap();

    // 1. Semis plateau (2 alvéoles)
    let (status, semis) = send_json(
        &app,
        Method::POST,
        "/api/plants/semis-plateau",
        Some(json!({
            "varieteId": vid,
            "lotGrainesId": lot_id,
            "alveoleIds": [alv1, alv2],
            "nombreGrainesParPlug": 2,
            "dateSemis": "2026-03-10",
            "placementValide": true
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "semis={semis}");
    let plants = semis["plants"].as_array().unwrap();
    assert_eq!(plants.len(), 2);
    let p1 = plants[0]["id"].as_i64().unwrap();
    let p2 = plants[1]["id"].as_i64().unwrap();
    // Easyplug decremented from 200 -> 198
    assert_eq!(
        semis["consommableEasyplug"]["stock"].as_i64().unwrap(),
        198
    );

    // Check plateau placement suggestion endpoint
    let (status, sug) = send_json(
        &app,
        Method::GET,
        &format!("/api/plateaux/{plateau_id}/placement"),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK, "sug={sug}");
    assert!(sug["suggestion"]["lieu"].is_string());

    // 2. Germination (2 graines germées on p1 -> allows scission)
    let (status, germ) = send_json(
        &app,
        Method::POST,
        &format!("/api/plants/{p1}/germination"),
        Some(json!({ "nombreGrainesGermees": 2, "dateGermination": "2026-03-18" })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "germ={germ}");
    assert_eq!(germ["plant"]["etat"].as_str().unwrap(), "germé");

    let (status, _) = send_json(
        &app,
        Method::POST,
        &format!("/api/plants/{p2}/germination"),
        Some(json!({ "nombreGrainesGermees": 1, "dateGermination": "2026-03-18" })),
    )
    .await;
    assert_eq!(status, StatusCode::OK);

    // 3. Scission of p1 -> creates child plant
    let (status, sciss) = send_json(
        &app,
        Method::POST,
        &format!("/api/plants/{p1}/scinder"),
        Some(json!({ "alveoleDestinationIds": [alv3], "date": "2026-03-25" })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "sciss={sciss}");
    assert_eq!(sciss["plantsCrees"].as_array().unwrap().len(), 1);
    let p1_child = sciss["plantsCrees"][0]["id"].as_i64().unwrap();

    // 4. Repiquage p1 -> godet1
    let (status, rep) = send_json(
        &app,
        Method::POST,
        &format!("/api/plants/{p1}/repiquer"),
        Some(json!({ "emplacementDestinationId": godet1, "dateRepiquage": "2026-04-01" })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "rep={rep}");
    assert_eq!(rep["plant"]["etat"].as_str().unwrap(), "en croissance");

    // Attempting to repiquer p2 into same godet1 -> 409 CAPACITE_DEPASSEE
    let (status, err) = send_json(
        &app,
        Method::POST,
        &format!("/api/plants/{p2}/repiquer"),
        Some(json!({ "emplacementDestinationId": godet1, "dateRepiquage": "2026-04-01" })),
    )
    .await;
    assert_eq!(status, StatusCode::CONFLICT, "err={err}");
    assert_eq!(err["erreur"]["code"].as_str().unwrap(), "CAPACITE_DEPASSEE");

    // Repiquer p2 -> godet2
    let (status, _) = send_json(
        &app,
        Method::POST,
        &format!("/api/plants/{p2}/repiquer"),
        Some(json!({ "emplacementDestinationId": godet2, "dateRepiquage": "2026-04-01" })),
    )
    .await;
    assert_eq!(status, StatusCode::OK);

    // 5. Récolte on p1
    let (status, rec) = send_json(
        &app,
        Method::POST,
        "/api/recoltes",
        Some(json!({
            "plantId": p1,
            "date": "2026-05-10",
            "quantite": 250,
            "type": "successive"
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "rec={rec}");
    assert_eq!(rec["recolte"]["quantite"].as_f64().unwrap(), 250.0);

    // 6. Production de graines on p2 + lot production interne
    let (status, pg) = send_json(
        &app,
        Method::POST,
        &format!("/api/plants/{p2}/production-graines"),
        Some(json!({ "date": "2026-06-01" })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "pg={pg}");

    let (status, lot_prod) = send_json(
        &app,
        Method::POST,
        "/api/lots-graines/production-interne",
        Some(json!({
            "plantId": p2,
            "dateRecolteGraines": "2026-07-01",
            "quantiteInitiale": 40,
            "unite": "graines"
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "lot_prod={lot_prod}");
    assert_eq!(lot_prod["origine"].as_str().unwrap(), "production interne");

    // 7. Arrachage p1
    let (status, arr) = send_json(
        &app,
        Method::POST,
        &format!("/api/plants/{p1}/arracher"),
        Some(json!({ "date": "2026-06-15", "motif": "Fin de cycle" })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "arr={arr}");
    assert_eq!(arr["plant"]["etat"].as_str().unwrap(), "arraché");

    // 8. Gaspillage on variete
    let (_, motifs) = send_json(&app, Method::GET, "/api/motifs-gaspillage", None).await;
    let motif_id = motifs["motifs"][0]["id"].as_i64().unwrap();
    let _ = p1_child;
    let (status, gasp) = send_json(
        &app,
        Method::POST,
        "/api/gaspillages",
        Some(json!({
            "varieteId": vid,
            "motifId": motif_id,
            "date": "2026-04-05",
            "quantite": 150
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "gasp={gasp}");
    assert!(gasp["gaspillage"]["id"].as_i64().is_some());
}

#[tokio::test]
async fn test_domaine_5_taches_rappels_maintenance() {
    let app = create_test_app();

    // GET /api/types-taches
    let (status, types) = send_json(&app, Method::GET, "/api/types-taches", None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(types["items"].as_array().unwrap().len(), 15);
    let type_id = types["items"][0]["id"].as_i64().unwrap();

    // POST /api/taches
    let (status, tache) = send_json(
        &app,
        Method::POST,
        "/api/taches",
        Some(json!({
            "typeId": type_id,
            "cible": "système",
            "datePrevue": "2026-04-10"
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "tache={tache}");
    let tid = tache["id"].as_i64().unwrap();

    // PATCH /api/taches/{id} -> réaliser
    let (status, done) = send_json(
        &app,
        Method::PATCH,
        &format!("/api/taches/{tid}"),
        Some(json!({
            "action": "realiser",
            "dateRealisation": "2026-04-10",
            "observations": "RAS"
        })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "done={done}");
    assert_eq!(done["tache"]["statut"].as_str().unwrap(), "faite");

    // GET /api/rappels
    let (status, rappels) = send_json(&app, Method::GET, "/api/rappels?dateRef=2026-04-10", None).await;
    assert_eq!(status, StatusCode::OK, "rappels={rappels}");
    assert_eq!(rappels["dateRef"].as_str().unwrap(), "2026-04-10");

    // POST /api/maintenance/eau
    let (status, eau) = send_json(
        &app,
        Method::POST,
        "/api/maintenance/eau",
        Some(json!({
            "date": "2026-04-10",
            "parametre": "pH",
            "valeur": 7.0,
            "typeTest": "numérique"
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "eau={eau}");
    assert_eq!(eau["conformite"].as_str().unwrap(), "conforme");
    assert!(!eau["horsCible"].as_bool().unwrap());

    // POST /api/maintenance/sels
    let (status, sel) = send_json(
        &app,
        Method::POST,
        "/api/maintenance/sels",
        Some(json!({
            "date": "2026-04-10",
            "quantiteK": 10.0,
            "quantiteMg": 5.0,
            "quantiteFe": 2.0
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "sel={sel}");
    assert_eq!(sel["quantiteFe"].as_f64().unwrap(), 2.0);

    // POST /api/maintenance/reglages + alimentation
    let (status, reg) = send_json(
        &app,
        Method::POST,
        "/api/maintenance/reglages",
        Some(json!({
            "date": "2026-04-01",
            "valeur": 20.0
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "reg={reg}");
    let reg_id = reg["id"].as_i64().unwrap();

    let (status, alim) = send_json(
        &app,
        Method::POST,
        "/api/maintenance/alimentation",
        Some(json!({
            "date": "2026-04-10",
            "quantiteChargee": 40.0,
            "quantiteDistribuee": 40.0
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "alim={alim}");
    assert_eq!(alim["reglageId"].as_i64().unwrap(), reg_id);

    // GET /api/maintenance
    let (status, maint) = send_json(&app, Method::GET, "/api/maintenance", None).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(maint["ciblesEau"].as_array().unwrap().len(), 5);
}

#[tokio::test]
async fn test_domaine_6_7_8_planification_tracabilite_achats() {
    let app = create_test_app();

    // Campagne
    let (status, camp) = send_json(
        &app,
        Method::POST,
        "/api/campagnes",
        Some(json!({
            "nom": "Campagne Test 2026",
            "dateDebut": "2026-03-01",
            "dateFin": "2026-10-31"
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "camp={camp}");
    let camp_id = camp["id"].as_i64().unwrap();

    // Journal note libre
    let (status, note) = send_json(
        &app,
        Method::POST,
        "/api/journal",
        Some(json!({
            "details": "Note d'observation test",
            "date": "2026-03-15"
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "note={note}");
    assert!(note["id"].as_i64().is_some());

    let (status, journal) = send_json(
        &app,
        Method::GET,
        &format!("/api/journal?campagneId={camp_id}"),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK, "journal={journal}");
    assert!(journal["total"].as_i64().unwrap() >= 1);

    // Planification: plan-semis + plan-occupation + calculer-ia + valider + ecarts
    let (_, cultures) = send_json(&app, Method::GET, "/api/cultures", None).await;
    let cid = cultures["items"][0]["id"].as_i64().unwrap();
    let (_, variete) = send_json(
        &app,
        Method::POST,
        "/api/varietes",
        Some(json!({ "cultureId": cid, "nom": "Variété Planif" })),
    )
    .await;
    let vid = variete["id"].as_i64().unwrap();

    let (_, plateaux) = send_json(&app, Method::GET, "/api/plateaux", None).await;
    let plateau_cible_id = plateaux["plateaux"][0]["id"].as_i64().unwrap();

    let (status, ps) = send_json(
        &app,
        Method::POST,
        "/api/plans-semis",
        Some(json!({
            "varieteId": vid,
            "datePrevue": "2026-04-01",
            "mode": "plateau",
            "plateauCibleId": plateau_cible_id,
            "quantite": 4
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "ps={ps}");
    assert_eq!(ps["quantite"].as_i64().unwrap(), 4);

    let (status, po) = send_json(
        &app,
        Method::POST,
        "/api/plans-occupation",
        Some(json!({
            "instructionsTexte": "Plan Printemps 2026",
            "instructions": [
                {
                    "varieteId": vid,
                    "quantiteCible": 2,
                    "dateDebut": "2026-04-01",
                    "dateFin": "2026-09-30"
                }
            ]
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "po={po}");
    let po_id = po["id"].as_i64().unwrap();

    let (status, ia) = send_json(
        &app,
        Method::POST,
        &format!("/api/plans-occupation/{po_id}/calculer-ia"),
        Some(json!({ "mode": "complet" })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "ia={ia}");
    assert!(ia["affectations"].is_array());

    let (status, val) = send_json(
        &app,
        Method::POST,
        &format!("/api/plans-occupation/{po_id}/valider"),
        Some(json!({ "statutValidation": "validé", "dateValidation": "2026-04-01" })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "val={val}");
    assert_eq!(val["statutValidation"].as_str().unwrap(), "validé");

    let (status, ecarts) = send_json(&app, Method::GET, "/api/planification/ecarts", None).await;
    assert_eq!(status, StatusCode::OK, "ecarts={ecarts}");
    assert!(ecarts["ecartsSemis"].is_array());

    // Domaine 8: Achats (créer graine -> réaliser -> lot créé -> delete refusé)
    let (status, achat) = send_json(
        &app,
        Method::POST,
        "/api/achats",
        Some(json!({
            "varieteId": vid,
            "type": "graine",
            "quantite": 30,
            "unite": "graines",
            "dateCible": "2026-03-20",
            "origine": "manuel"
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "achat={achat}");
    let aid = achat["id"].as_i64().unwrap();

    let (_, fourn) = send_json(
        &app,
        Method::POST,
        "/api/fournisseurs",
        Some(json!({ "nom": "Fournisseur Achat Test" })),
    )
    .await;
    let fid = fourn["id"].as_i64().unwrap();

    let (status, real) = send_json(
        &app,
        Method::POST,
        &format!("/api/achats/{aid}/realiser"),
        Some(json!({ "dateAchat": "2026-03-21", "fournisseurId": fid, "typeSemence": "fertile" })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "real={real}");
    assert_eq!(real["achat"]["statut"].as_str().unwrap(), "acheté");
    assert!(real["lotCree"]["id"].as_i64().is_some());

    // Delete after acheté -> 409
    let (status, _) = send_json(
        &app,
        Method::DELETE,
        &format!("/api/achats/{aid}"),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::CONFLICT);
}

#[tokio::test]
async fn test_existing_sqlite_db_compatibility() {
    let db_path = std::path::Path::new("../app/data/serre.db");
    if !db_path.exists() {
        return;
    }
    let conn = open_db(db_path).expect("open existing app/data/serre.db");
    let app = build_router(AppState::new(conn));
    for uri in [
        "/api/cultures",
        "/api/varietes",
        "/api/fournisseurs",
        "/api/lots-graines",
        "/api/consommables",
        "/api/stocks",
        "/api/structure",
        "/api/emplacements",
        "/api/plateaux",
        "/api/agencement",
        "/api/occupation",
        "/api/plants",
        "/api/groupes",
        "/api/recoltes",
        "/api/gaspillages",
        "/api/motifs-gaspillage",
        "/api/types-taches",
        "/api/taches",
        "/api/rappels",
        "/api/maintenance",
        "/api/plans-semis",
        "/api/plans-occupation",
        "/api/planification/ecarts",
        "/api/planification/successions",
        "/api/journal",
        "/api/campagnes",
        "/api/achats",
    ] {
        let (status, body) = send_json(&app, Method::GET, uri, None).await;
        assert_eq!(status, StatusCode::OK, "GET {uri} failed on existing DB: {body}");
    }
}

#[tokio::test]
async fn test_deplacer_plant_entre_plateaux_f_pl_11() {
    let app = create_test_app();

    // Setup variété + lot de graines
    let (_, cultures) = send_json(&app, Method::GET, "/api/cultures", None).await;
    let cid = cultures["items"][0]["id"].as_i64().unwrap();
    let (_, variete) = send_json(
        &app,
        Method::POST,
        "/api/varietes",
        Some(json!({ "cultureId": cid, "nom": "Tomate Cerise Deplacement" })),
    )
    .await;
    let vid = variete["id"].as_i64().unwrap();

    let (_, fourn) = send_json(
        &app,
        Method::POST,
        "/api/fournisseurs",
        Some(json!({ "nom": "Fournisseur Deplacement" })),
    )
    .await;
    let fid = fourn["id"].as_i64().unwrap();

    let (_, lot) = send_json(
        &app,
        Method::POST,
        "/api/lots-graines",
        Some(json!({
            "varieteId": vid,
            "origine": "achat",
            "fournisseurId": fid,
            "typeSemence": "fertile",
            "quantiteInitiale": 50,
            "unite": "graines",
            "dateAchat": "2026-03-01"
        })),
    )
    .await;
    let lot_id = lot["id"].as_i64().unwrap();

    // Récupérer les alvéoles de P1 et P2 + un godet
    let (_, plateaux) = send_json(&app, Method::GET, "/api/plateaux", None).await;
    let p1_id = plateaux["plateaux"][0]["id"].as_i64().unwrap();
    let p2_id = plateaux["plateaux"][1]["id"].as_i64().unwrap();

    let (_, emp_p1) = send_json(
        &app,
        Method::GET,
        &format!("/api/emplacements?plateauId={p1_id}"),
        None,
    )
    .await;
    let alv_p1_1 = emp_p1["emplacements"][0]["id"].as_i64().unwrap();
    let alv_p1_2 = emp_p1["emplacements"][1]["id"].as_i64().unwrap();

    let (_, emp_p2) = send_json(
        &app,
        Method::GET,
        &format!("/api/emplacements?plateauId={p2_id}"),
        None,
    )
    .await;
    let alv_p2_1 = emp_p2["emplacements"][0]["id"].as_i64().unwrap();
    let alv_p2_2 = emp_p2["emplacements"][1]["id"].as_i64().unwrap();

    let (_, godets_resp) = send_json(&app, Method::GET, "/api/emplacements?type=godet", None).await;
    let godet1 = godets_resp["emplacements"][0]["id"].as_i64().unwrap();

    // Semer 1 plant sur P1 (alv_p1_1) et 1 plant sur P2 (alv_p2_1)
    let (status, semis1) = send_json(
        &app,
        Method::POST,
        "/api/plants/semis-plateau",
        Some(json!({
            "varieteId": vid,
            "lotGrainesId": lot_id,
            "alveoleIds": [alv_p1_1],
            "nombreGrainesParPlug": 1,
            "dateSemis": "2026-03-10"
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "semis1={semis1}");
    let plant1_id = semis1["plants"][0]["id"].as_i64().unwrap();

    let (status, semis2) = send_json(
        &app,
        Method::POST,
        "/api/plants/semis-plateau",
        Some(json!({
            "varieteId": vid,
            "lotGrainesId": lot_id,
            "alveoleIds": [alv_p2_1],
            "nombreGrainesParPlug": 1,
            "dateSemis": "2026-03-10"
        })),
    )
    .await;
    assert_eq!(status, StatusCode::CREATED, "semis2={semis2}");
    let stock_avant = semis2["consommableEasyplug"]["stock"].as_i64().unwrap();

    // Erreur 1 : même alvéole exacte -> 400
    let (status, err_same_alv) = send_json(
        &app,
        Method::POST,
        &format!("/api/plants/{plant1_id}/deplacer-plateau"),
        Some(json!({ "alveoleDestinationId": alv_p1_1, "date": "2026-03-11" })),
    )
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST, "err_same_alv={err_same_alv}");

    // Nominal 1 : déplacer plant1 vers une autre alvéole libre du MÊME plateau (P1·A1 -> P1·A2)
    let (status, dep_same_plateau) = send_json(
        &app,
        Method::POST,
        &format!("/api/plants/{plant1_id}/deplacer-plateau"),
        Some(json!({ "alveoleDestinationId": alv_p1_2, "date": "2026-03-11" })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "dep_same_plateau={dep_same_plateau}");
    assert_eq!(dep_same_plateau["plant"]["etat"].as_str().unwrap(), "semé");
    assert_eq!(dep_same_plateau["plant"]["emplacementId"].as_i64().unwrap(), alv_p1_2);
    assert_eq!(dep_same_plateau["plateauOrigineId"].as_i64().unwrap(), p1_id);
    assert_eq!(dep_same_plateau["plateauDestinationId"].as_i64().unwrap(), p1_id);
    assert_eq!(dep_same_plateau["statutPlateauOrigine"].as_str().unwrap(), "occupé");
    assert_eq!(dep_same_plateau["plateauOrigineLibere"].as_bool().unwrap(), false);

    // Erreur 2 : alvéole déjà occupée sur P2 -> 409 CAPACITE_DEPASSEE
    let (status, err_occ) = send_json(
        &app,
        Method::POST,
        &format!("/api/plants/{plant1_id}/deplacer-plateau"),
        Some(json!({ "alveoleDestinationId": alv_p2_1, "date": "2026-03-12" })),
    )
    .await;
    assert_eq!(status, StatusCode::CONFLICT, "err_occ={err_occ}");
    assert_eq!(err_occ["erreur"]["code"].as_str().unwrap(), "CAPACITE_DEPASSEE");

    // Erreur 3 : destination non alvéole (godet) -> 400
    let (status, err_godet) = send_json(
        &app,
        Method::POST,
        &format!("/api/plants/{plant1_id}/deplacer-plateau"),
        Some(json!({ "alveoleDestinationId": godet1, "date": "2026-03-12" })),
    )
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST, "err_godet={err_godet}");

    // Nominal 2 : déplacer plant1 (état semé) de P1·A2 vers P2·A2 (libre) -> libère P1
    let (status, dep) = send_json(
        &app,
        Method::POST,
        &format!("/api/plants/{plant1_id}/deplacer-plateau"),
        Some(json!({ "alveoleDestinationId": alv_p2_2, "date": "2026-03-12" })),
    )
    .await;
    assert_eq!(status, StatusCode::OK, "dep={dep}");
    assert_eq!(dep["plant"]["etat"].as_str().unwrap(), "semé");
    assert_eq!(dep["plant"]["emplacementId"].as_i64().unwrap(), alv_p2_2);
    assert_eq!(dep["mouvement"]["emplacementOrigineId"].as_i64().unwrap(), alv_p1_2);
    assert_eq!(dep["mouvement"]["emplacementDestinationId"].as_i64().unwrap(), alv_p2_2);
    assert_eq!(dep["plateauOrigineId"].as_i64().unwrap(), p1_id);
    assert_eq!(dep["plateauDestinationId"].as_i64().unwrap(), p2_id);
    assert_eq!(dep["statutPlateauOrigine"].as_str().unwrap(), "disponible");
    assert_eq!(dep["statutPlateauDestination"].as_str().unwrap(), "occupé");
    assert_eq!(dep["plateauOrigineLibere"].as_bool().unwrap(), true);
    assert_eq!(dep["journalEntry"]["typeOperation"].as_str().unwrap(), "déplacement");

    // Aucun Easyplug consommé lors du déplacement
    let (_, consos) = send_json(&app, Method::GET, "/api/consommables", None).await;
    let easyplug_stock = consos["items"]
        .as_array()
        .unwrap()
        .iter()
        .find(|c| c["type"].as_str() == Some("easyplug"))
        .unwrap()["stock"]
        .as_i64()
        .unwrap();
    assert_eq!(easyplug_stock, stock_avant);

    // Vérifier qu'un plant repiqué (en croissance) ne peut plus être déplacé entre plateaux
    let (status, _) = send_json(
        &app,
        Method::POST,
        &format!("/api/plants/{plant1_id}/germination"),
        Some(json!({ "date": "2026-03-15" })),
    )
    .await;
    assert_eq!(status, StatusCode::OK);

    let (status, _) = send_json(
        &app,
        Method::POST,
        &format!("/api/plants/{plant1_id}/repiquer"),
        Some(json!({ "emplacementDestinationId": godet1, "date": "2026-03-20" })),
    )
    .await;
    assert_eq!(status, StatusCode::OK);

    let (status, err_etat) = send_json(
        &app,
        Method::POST,
        &format!("/api/plants/{plant1_id}/deplacer-plateau"),
        Some(json!({ "alveoleDestinationId": alv_p1_1, "date": "2026-03-21" })),
    )
    .await;
    assert_eq!(status, StatusCode::UNPROCESSABLE_ENTITY, "err_etat={err_etat}");
    assert_eq!(err_etat["erreur"]["code"].as_str().unwrap(), "TRANSITION_INTERDITE");
}

#[test]
fn test_migration_journal_deplacement_sur_base_existante() {
    let conn = rusqlite::Connection::open_in_memory().unwrap();
    // Simuler une ancienne table culture + journal_operations sans 'déplacement'
    conn.execute_batch(
        r#"
        CREATE TABLE `culture` (`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL, `nom` text NOT NULL, `unite_recolte` text NOT NULL);
        CREATE TABLE `journal_operations` (
            `id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
            `date` text NOT NULL,
            `type_operation` text NOT NULL,
            `details` text,
            `resultat` text,
            `operation_source` text,
            `created_at` text NOT NULL,
            CONSTRAINT "chk_journal_type_operation" CHECK("type_operation" IN ('semis', 'germination', 'repiquage', 'récolte', 'arrachage', 'production de graines', 'achat', 'maintenance', 'distribution d''alimentation', 'apport de sels minéraux', 'mesure d''eau', 'note libre'))
        );
        INSERT INTO `journal_operations` (`date`, `type_operation`, `details`, `created_at`)
        VALUES ('2026-03-01', 'semis', 'Ancienne entrée', '2026-03-01T10:00:00Z');
        "#,
    )
    .unwrap();

    serre_backend::db::apply_migrations(&conn).expect("migration idempotente OK");
    // Relancer une 2e fois pour vérifier l'idempotence
    serre_backend::db::apply_migrations(&conn).expect("2e passage idempotent OK");

    // L'ancienne ligne est conservée et 'déplacement' est désormais accepté
    conn.execute(
        "INSERT INTO journal_operations (date, type_operation, details, created_at)
         VALUES ('2026-03-12', 'déplacement', 'P1 · A1 → P2 · A2', '2026-03-12T10:00:00Z')",
        [],
    )
    .expect("insertion type_operation='déplacement' autorisée après migration");

    let count: i64 = conn
        .query_row("SELECT COUNT(*) FROM journal_operations", [], |r| r.get(0))
        .unwrap();
    assert_eq!(count, 2);
}
