use std::path::Path;

use serde::Serialize;
use utoipa::ToSchema;

/// The NVIDIA Container Toolkit also mounts this folder into containers.
const DRIVER_FOLDER: &str = "/proc/driver/nvidia/gpus";

#[derive(Clone, Debug, PartialEq, Eq, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct Gpu {
    /// Stays the same if other GPUs are added or removed
    pub id: String,
    pub name: String,
}

/// Returns nothing if the driver doesn't tell its GPUs. Videos can still be converted with the default GPU then.
pub async fn find() -> Vec<Gpu> {
    find_in(Path::new(DRIVER_FOLDER)).await
}

async fn find_in(folder: &Path) -> Vec<Gpu> {
    let mut gpus = Vec::new();
    let Ok(mut entries) = tokio::fs::read_dir(folder).await else { return gpus };
    while let Ok(Some(entry)) = entries.next_entry().await {
        if let Ok(information) = tokio::fs::read_to_string(entry.path().join("information")).await {
            gpus.extend(parse(&information));
        }
    }
    gpus.sort_by(|a, b| (&a.name, &a.id).cmp(&(&b.name, &b.id)));
    gpus
}

fn parse(information: &str) -> Option<Gpu> {
    let find = |key: &str| {
        information
            .lines()
            .filter_map(|line| line.split_once(':'))
            .find(|(name, _)| name.trim() == key)
            .map(|(_, value)| value.trim().to_owned())
    };
    // Until a GPU is used for the first time, its ID consists of question marks
    let id = find("GPU UUID").filter(|id| id.starts_with("GPU-") && !id.contains('?'))?;
    Some(Gpu { id, name: find("Model")? })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn reads_the_gpus_of_the_driver() {
        let folder = tempfile::tempdir().unwrap();
        for (name, model, id) in [("a", "RTX 3080", "GPU-2"), ("b", "RTX 3050", "GPU-1"), ("c", "RTX 2060", "GPU-????????")] {
            std::fs::create_dir(folder.path().join(name)).unwrap();
            let information = format!("Model: \t\t NVIDIA {model}\nIRQ:   \t\t 158\nGPU UUID: \t {id}\nBus Location: \t 0000:02:00.0\n");
            std::fs::write(folder.path().join(name).join("information"), information).unwrap();
        }

        let gpus = find_in(folder.path()).await;

        assert_eq!(
            gpus,
            [("GPU-1", "NVIDIA RTX 3050"), ("GPU-2", "NVIDIA RTX 3080")].map(|(id, name)| Gpu { id: id.into(), name: name.into() })
        );
        assert_eq!(find_in(Path::new("/does/not/exist")).await, []);
    }
}
