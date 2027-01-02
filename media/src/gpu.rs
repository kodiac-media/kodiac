//! Finds the GPUs that can convert video: NVIDIA with CUDA, AMD and Intel with VAAPI.

use std::path::{Path, PathBuf};

use serde::Serialize;
use utoipa::ToSchema;

use crate::playback::{convert, token::CPU_DEVICE};

/// The NVIDIA Container Toolkit also mounts this folder into containers.
const NVIDIA_FOLDER: &str = "/proc/driver/nvidia/gpus";
const RENDER_FOLDER: &str = "/dev/dri";
const SYSTEM_FOLDER: &str = "/sys/class/drm";
/// Names of all PCI devices
const PCI_IDS: &str = "/usr/share/misc/pci.ids";
const NVIDIA_VENDOR: &str = "10de";

#[derive(Clone, Debug, PartialEq, Eq, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct Gpu {
    /// Stays the same if other GPUs are added or removed
    pub id: String,
    pub name: String,
}

/// Converts a video
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum Device {
    Cpu,
    /// Without an ID, CUDA picks the GPU.
    Nvidia {
        id: Option<String>,
    },
    /// AMD or Intel
    Vaapi {
        path: PathBuf,
        /// Some Intel GPUs only have an encoder of this kind.
        is_low_power: bool,
    },
}

#[derive(Debug)]
pub struct Devices {
    gpus: Vec<(Gpu, Device)>,
    default: Device,
}

impl Devices {
    /// Tests every GPU, because a driver can be incomplete.
    pub async fn detect(ffmpeg_path: &Path) -> Self {
        let (nvidia, vaapi) = tokio::join!(detect_nvidia(ffmpeg_path), detect_vaapi(ffmpeg_path));
        let (default_nvidia, nvidia_gpus) = nvidia.map_or((None, Vec::new()), |(device, gpus)| (Some(device), gpus));
        // An NVIDIA GPU is usually faster than the one of the processor
        let default = default_nvidia.or_else(|| vaapi.first().map(|(_, device)| device.clone())).unwrap_or(Device::Cpu);
        Self { gpus: nvidia_gpus.into_iter().chain(vaapi).collect(), default }
    }

    #[cfg(test)]
    pub fn new(gpus: Vec<(Gpu, Device)>, default: Device) -> Self {
        Self { gpus, default }
    }

    pub fn gpus(&self) -> Vec<Gpu> {
        self.gpus.iter().map(|(gpu, _)| gpu.clone()).collect()
    }

    #[cfg(test)]
    pub fn all(&self) -> impl Iterator<Item = &Device> {
        self.gpus.iter().map(|(_, device)| device)
    }

    /// `selected` is `cpu` or the ID of a GPU. Uses the CPU if that GPU is missing.
    pub fn pick(&self, selected: Option<&str>) -> Device {
        match selected {
            None => self.default.clone(),
            Some(CPU_DEVICE) => Device::Cpu,
            Some(id) => self.gpus.iter().find(|(gpu, _)| gpu.id == id).map_or(Device::Cpu, |(_, device)| device.clone()),
        }
    }
}

/// The list is empty if the driver doesn't tell its GPUs. Videos can still be converted with the default GPU then.
async fn detect_nvidia(ffmpeg_path: &Path) -> Option<(Device, Vec<(Gpu, Device)>)> {
    let default = Device::Nvidia { id: None };
    if let Err(reason) = convert::test(ffmpeg_path, &default).await {
        tracing::info!(reason, "Cannot convert video with an NVIDIA GPU");
        return None;
    }
    let gpus = find_nvidia(Path::new(NVIDIA_FOLDER)).await;
    Some((default, gpus.into_iter().map(|gpu| (gpu.clone(), Device::Nvidia { id: Some(gpu.id) })).collect()))
}

async fn find_nvidia(folder: &Path) -> Vec<Gpu> {
    let mut gpus = Vec::new();
    let Ok(mut entries) = tokio::fs::read_dir(folder).await else { return gpus };
    while let Ok(Some(entry)) = entries.next_entry().await {
        if let Ok(information) = tokio::fs::read_to_string(entry.path().join("information")).await {
            gpus.extend(parse_nvidia(&information));
        }
    }
    gpus.sort_by(|a, b| (&a.name, &a.id).cmp(&(&b.name, &b.id)));
    gpus
}

fn parse_nvidia(information: &str) -> Option<Gpu> {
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

async fn detect_vaapi(ffmpeg_path: &Path) -> Vec<(Gpu, Device)> {
    let mut gpus = Vec::new();
    for (gpu, path) in find_vaapi(Path::new(RENDER_FOLDER), Path::new(SYSTEM_FOLDER), Path::new(PCI_IDS)).await {
        let mut reasons = Vec::new();
        for is_low_power in [false, true] {
            let device = Device::Vaapi { path: path.clone(), is_low_power };
            match convert::test(ffmpeg_path, &device).await {
                Ok(()) => {
                    gpus.push((gpu.clone(), device));
                    break;
                }
                Err(reason) => reasons.push(reason),
            }
        }
        if reasons.len() > 1 {
            tracing::warn!(name = gpu.name, path = %path.display(), ?reasons, "Cannot convert video with a GPU");
        }
    }
    gpus
}

/// Returns the GPUs of all vendors except for NVIDIA, with the file that gives access to them.
async fn find_vaapi(render_folder: &Path, system_folder: &Path, pci_ids: &Path) -> Vec<(Gpu, PathBuf)> {
    let mut gpus = Vec::new();
    let Ok(mut entries) = tokio::fs::read_dir(render_folder).await else { return gpus };
    while let Ok(Some(entry)) = entries.next_entry().await {
        let file_name = entry.file_name();
        if !file_name.to_string_lossy().starts_with("renderD") {
            continue;
        }
        let device = system_folder.join(&file_name).join("device");
        let read = async |name: &str| {
            let content = tokio::fs::read_to_string(device.join(name)).await.ok()?;
            Some(content.trim().trim_start_matches("0x").to_owned())
        };
        let (Some(vendor), Some(model)) = (read("vendor").await, read("device").await) else { continue };
        // The folder of the device is named after its slot
        let Some(slot) = tokio::fs::canonicalize(&device).await.ok().and_then(|path| Some(path.file_name()?.to_str()?.to_owned())) else {
            continue;
        };
        if vendor != NVIDIA_VENDOR {
            let names = tokio::fs::read_to_string(pci_ids).await.unwrap_or_default();
            let name = find_pci_name(&names, &vendor, &model).unwrap_or_else(|| format!("GPU {slot}"));
            gpus.push((Gpu { id: format!("pci-{slot}"), name }, entry.path()));
        }
    }
    gpus.sort_by(|(a, _), (b, _)| a.id.cmp(&b.id));
    gpus
}

/// Returns for example `Intel Iris Xe Graphics`.
fn find_pci_name(pci_ids: &str, vendor: &str, model: &str) -> Option<String> {
    let mut lines = pci_ids.lines().skip_while(|line| !line.starts_with(vendor)).skip(1);
    // The models of a vendor are indented once, their variants twice
    let model = lines
        .by_ref()
        .take_while(|line| line.starts_with('\t') || line.starts_with('#'))
        .find_map(|line| line.strip_prefix('\t')?.strip_prefix(model)?.strip_prefix("  "))?;
    // The name for customers is in brackets behind the name of the chip
    let name = model.split_once('[').map_or(model, |(_, name)| name.trim_end_matches(']'));
    let vendor = match vendor {
        "8086" => "Intel",
        "1002" => "AMD",
        _ => "",
    };
    Some(if name.starts_with(vendor) { name.to_owned() } else { format!("{vendor} {name}") })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn reads_the_gpus_of_the_nvidia_driver() {
        let folder = tempfile::tempdir().unwrap();
        for (name, model, id) in [("a", "RTX 3080", "GPU-2"), ("b", "RTX 3050", "GPU-1"), ("c", "RTX 2060", "GPU-????????")] {
            std::fs::create_dir(folder.path().join(name)).unwrap();
            let information = format!("Model: \t\t NVIDIA {model}\nIRQ:   \t\t 158\nGPU UUID: \t {id}\nBus Location: \t 0000:02:00.0\n");
            std::fs::write(folder.path().join(name).join("information"), information).unwrap();
        }

        let gpus = find_nvidia(folder.path()).await;

        assert_eq!(
            gpus,
            [("GPU-1", "NVIDIA RTX 3050"), ("GPU-2", "NVIDIA RTX 3080")].map(|(id, name)| Gpu { id: id.into(), name: name.into() })
        );
        assert_eq!(find_nvidia(Path::new("/does/not/exist")).await, []);
    }

    #[cfg(unix)]
    #[tokio::test]
    async fn finds_the_gpus_of_amd_and_intel() {
        let folder = tempfile::tempdir().unwrap();
        let [render, system, pci] = ["dri", "drm", "pci"].map(|name| folder.path().join(name));
        std::fs::create_dir_all(render.join("by-path")).unwrap();
        for (name, slot, vendor, model) in [
            ("renderD128", "0000:03:00.0", "0x1002", "0x73ff"),
            ("renderD129", "0000:02:00.0", "0x10de", "0x25a2"),
            ("renderD130", "0000:00:02.0", "0x8086", "0x9a49"),
            ("renderD131", "0000:04:00.0", "0x8086", "0xffff"),
        ] {
            std::fs::write(render.join(name), "").unwrap();
            std::fs::create_dir_all(pci.join(slot)).unwrap();
            std::fs::create_dir_all(system.join(name)).unwrap();
            std::fs::write(pci.join(slot).join("vendor"), format!("{vendor}\n")).unwrap();
            std::fs::write(pci.join(slot).join("device"), format!("{model}\n")).unwrap();
            std::os::unix::fs::symlink(pci.join(slot), system.join(name).join("device")).unwrap();
        }
        let names = folder.path().join("pci.ids");
        let content = "# Comment\n1002  Advanced Micro Devices, Inc. [AMD/ATI]\n\t73ff  Navi 23 [Radeon RX 6600]\n\t\t1002 73ff  Variant\n\
                       8086  Intel Corporation\n\t9a49  TigerLake-LP GT2 [Iris Xe Graphics]\n";
        std::fs::write(&names, content).unwrap();

        let gpus = find_vaapi(&render, &system, &names).await;

        let expected = [
            ("pci-0000:00:02.0", "Intel Iris Xe Graphics", "renderD130"),
            ("pci-0000:03:00.0", "AMD Radeon RX 6600", "renderD128"),
            ("pci-0000:04:00.0", "GPU 0000:04:00.0", "renderD131"),
        ];
        assert_eq!(gpus, expected.map(|(id, name, file)| (Gpu { id: id.into(), name: name.into() }, render.join(file))));
    }

    #[test]
    fn picks_the_selected_gpu() {
        let nvidia = Device::Nvidia { id: Some("GPU-1".into()) };
        let devices = Devices::new(vec![(Gpu { id: "GPU-1".into(), name: "NVIDIA".into() }, nvidia.clone())], Device::Nvidia { id: None });

        assert_eq!(devices.pick(None), Device::Nvidia { id: None });
        assert_eq!(devices.pick(Some("GPU-1")), nvidia);
        assert_eq!(devices.pick(Some("GPU-2")), Device::Cpu);
        assert_eq!(devices.pick(Some(CPU_DEVICE)), Device::Cpu);
    }
}
