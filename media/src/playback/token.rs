//! Tokens that allow a client to load one file.
//!
//! The API creates them and the clients pass them on, so they are encrypted: clients must not see file paths. The
//! authentication tag of AES-GCM also works as signature.

use std::time::{Duration, SystemTime, UNIX_EPOCH};

use aes_gcm::{
    Aes256Gcm, Key, KeyInit, Nonce,
    aead::{Aead, Payload},
};
use base64::{Engine, engine::general_purpose::URL_SAFE_NO_PAD};
use hmac::{Hmac, Mac};
use serde::{Deserialize, Serialize};
use sha2::Sha256;
use utoipa::ToSchema;

const KEY_LABEL: &[u8] = b"kodiac-playback-token";
const VERSION: u8 = 1;
const NONCE_LENGTH: usize = 12;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub enum AudioMode {
    /// Keeps the audio as it is
    Copy,
    /// Converts the audio to AAC with two channels
    Stereo,
    /// Converts the audio to AAC with 5.1 channels
    Surround,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct AudioSelection {
    /// Index of the stream in the file
    pub index: u32,
    pub mode: AudioMode,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub enum ConversionQuality {
    DataSaver,
    Balanced,
    High,
}

/// Value of `VideoConversion.device` that avoids the GPU
pub const CPU_DEVICE: &str = "cpu";

/// Converts the video to H.264 with 8 bit
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct VideoConversion {
    /// Larger videos are scaled down. Applies to the width of portrait videos.
    pub max_height: u32,
    pub quality: ConversionQuality,
    /// `cpu` or the ID of a GPU. Without it, the CPU is only used if there is no GPU.
    pub device: Option<String>,
    /// Number of videos that are converted at the same time, for all clients. Missing if only the number of all
    /// processes is limited.
    pub max_conversions: Option<usize>,
}

/// Streams for the delivery with HLS
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct HlsSelection {
    /// Index of the video stream in the file
    pub video_index: u32,
    /// Name of the codec in ffmpeg
    pub video_codec: String,
    /// Missing if the video is copied
    pub video_conversion: Option<VideoConversion>,
    pub audio: Option<AudioSelection>,
}

/// Content of a playback token
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct PlaybackClaims {
    /// Identifies one playback. Renewed tokens keep it.
    pub session: String,
    /// Seconds since 1970
    pub expires_at: u64,
    /// Relative to the media root
    pub path: String,
    /// Missing if the file is delivered unchanged
    pub hls: Option<HlsSelection>,
}

pub struct TokenKey(Aes256Gcm);

impl TokenKey {
    /// Derives the key from the token that the API and the media service share, so that it needs no second secret.
    pub fn derive(service_token: &str) -> anyhow::Result<Self> {
        let mut mac = Hmac::<Sha256>::new_from_slice(service_token.as_bytes())?;
        mac.update(KEY_LABEL);
        let key: [u8; 32] = mac.finalize().into_bytes().into();
        Ok(Self(Aes256Gcm::new(&Key::<Aes256Gcm>::from(key))))
    }

    /// Returns nothing if the token is damaged or was not created by the API. Does not check whether it has expired.
    pub fn open(&self, token: &str) -> Option<PlaybackClaims> {
        let token = URL_SAFE_NO_PAD.decode(token).ok()?;
        let (version, token) = token.split_first()?;
        let (nonce, encrypted) = token.split_at_checked(NONCE_LENGTH)?;
        let nonce: [u8; NONCE_LENGTH] = nonce.try_into().ok()?;
        if *version != VERSION {
            return None;
        }
        let claims = self.0.decrypt(&Nonce::from(nonce), Payload { msg: encrypted, aad: &[VERSION] }).ok()?;
        serde_json::from_slice(&claims).ok()
    }

    #[cfg(test)]
    pub fn seal(&self, claims: &PlaybackClaims) -> String {
        use std::sync::atomic::{AtomicU64, Ordering};

        static COUNTER: AtomicU64 = AtomicU64::new(0);
        let mut nonce = [0; NONCE_LENGTH];
        nonce[..8].copy_from_slice(&COUNTER.fetch_add(1, Ordering::Relaxed).to_be_bytes());
        let claims = serde_json::to_vec(claims).unwrap();
        let encrypted = self.0.encrypt(&Nonce::from(nonce), Payload { msg: &claims, aad: &[VERSION] }).unwrap();
        URL_SAFE_NO_PAD.encode([&[VERSION], nonce.as_slice(), &encrypted].concat())
    }
}

pub fn now() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).unwrap_or(Duration::ZERO).as_secs()
}

#[cfg(test)]
mod tests {
    use super::*;

    const SERVICE_TOKEN: &str = "test-token-with-enough-characters";

    fn claims() -> PlaybackClaims {
        PlaybackClaims {
            session: "0b0f4b1e-7c39-4f0c-9d57-0f6f3f1f8f0a".into(),
            expires_at: 1_800_000_000,
            path: "movies/Amélie (2001).mkv".into(),
            hls: Some(HlsSelection {
                video_index: 0,
                video_codec: "hevc".into(),
                video_conversion: Some(VideoConversion {
                    max_height: 720,
                    quality: ConversionQuality::High,
                    device: Some(CPU_DEVICE.into()),
                    max_conversions: Some(3),
                }),
                audio: Some(AudioSelection { index: 2, mode: AudioMode::Stereo }),
            }),
        }
    }

    #[test]
    fn opens_a_token_of_the_api() {
        // Also used in `playback-token.spec.ts` of the API, so that both sides stay compatible
        let token = include_str!("../../tests/playback-token.txt").trim();

        assert_eq!(TokenKey::derive(SERVICE_TOKEN).unwrap().open(token), Some(claims()));
    }

    #[test]
    fn hides_the_path() {
        let token = TokenKey::derive(SERVICE_TOKEN).unwrap().seal(&claims());

        let bytes = URL_SAFE_NO_PAD.decode(token).unwrap();
        assert!(!bytes.windows(6).any(|window| window == b"movies"));
    }

    #[test]
    fn rejects_forged_tokens() {
        let key = TokenKey::derive(SERVICE_TOKEN).unwrap();
        let token = key.seal(&claims());
        assert_eq!(key.open(&token), Some(claims()));

        for position in 0..token.len() {
            let mut forged = token.clone().into_bytes();
            forged[position] = if forged[position] == b'B' { b'C' } else { b'B' };
            // The last character can contain unused bits
            let forged = String::from_utf8(forged).unwrap();
            assert_eq!(key.open(&forged), None, "{position}");
        }
        assert_eq!(TokenKey::derive("another-token-with-enough-characters").unwrap().open(&token), None);
        for invalid in ["", "AQ", "not a token", &token[..20]] {
            assert_eq!(key.open(invalid), None);
        }
    }
}
