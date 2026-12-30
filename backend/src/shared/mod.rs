pub mod ai;
pub mod constants;
pub mod dates;
pub mod enums;

use serde::{Deserialize, Deserializer};

/// Distinguishes between a missing JSON field (`None`), an explicit `null` (`Some(None)`),
/// and a present value (`Some(Some(T))`).
pub fn double_option<'de, T, D>(de: D) -> Result<Option<Option<T>>, D::Error>
where
    T: Deserialize<'de>,
    D: Deserializer<'de>,
{
    Deserialize::deserialize(de).map(Some)
}
