pub mod db;
pub mod error;
pub mod modules;
pub mod routes;
pub mod shared;

pub use db::AppState;
pub use routes::build_router;

pub fn version() -> &'static str {
    env!("CARGO_PKG_VERSION")
}
