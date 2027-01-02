//! Reads title, year, season and episode from the path of a video file.

use std::{
    path::Path,
    sync::LazyLock,
    time::{SystemTime, UNIX_EPOCH},
};

use regex::Regex;
use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

const SECONDS_PER_YEAR: u64 = 31_556_952;
const MAX_EPISODES_PER_FILE: u16 = 20;
/// Start of the words in a file name and the name of the edition. Different spellings have to result in the same edition.
const EDITION_NAMES: [(&str, &str); 14] = [
    ("extended", "Extended Edition"),
    ("langfassung", "Extended Edition"),
    ("director", "Director's Cut"),
    ("theatrical", "Theatrical Cut"),
    ("kino", "Theatrical Cut"),
    ("final", "Final Cut"),
    ("ultimate", "Ultimate Edition"),
    ("special", "Special Edition"),
    ("imax", "IMAX"),
    ("unrated", "Unrated"),
    ("uncut", "Uncut"),
    ("unge", "Uncut"),
    ("rogue", "Rogue Cut"),
    ("snyder", "Snyder Cut"),
];

#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub enum LibraryType {
    Movies,
    Series,
    /// Contains series and movies. Episodes are often numbered without a season.
    Anime,
    /// Contains series and movies. Files without a clear episode number are movies.
    Mixed,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub enum TitleType {
    Movie,
    Series,
}

#[derive(Clone, Debug, PartialEq, Eq, Serialize, ToSchema)]
#[serde(rename_all = "camelCase")]
pub struct Detected {
    #[serde(rename = "type")]
    pub title_type: TitleType,
    pub title: String,
    pub year: Option<u16>,
    /// Title of a series in the name of the file, if the folder of the series has another name
    pub alternative_title: Option<String>,
    pub alternative_year: Option<u16>,
    /// Missing if the path contains no season. The episodes can then be numbered across all seasons.
    pub season: Option<u16>,
    /// Empty for movies
    pub episodes: Vec<u16>,
    /// ID from a tag like `[tmdbid-603]` or `{tmdb-603}`
    pub tmdb_id: Option<u32>,
    /// Cut of a movie, for example `Extended Edition`. Missing for the normal one.
    pub edition: Option<String>,
}

macro_rules! regex {
    ($name:ident, $pattern:literal) => {
        #[allow(clippy::unwrap_used, reason = "The pattern is constant and covered by the tests")]
        static $name: LazyLock<Regex> = LazyLock::new(|| Regex::new($pattern).unwrap());
    };
}

regex!(TMDB_ID, r"(?i)[\[{(]tmdb(?:id)?[-=](\d+)[\]})]");
regex!(BRACKETS, r"\[[^\]]*\]|\{[^}]*\}");
regex!(YEAR_RANGE, r"\(?\b(?:19|20)\d{2}\s*[-–]\s*(?:19|20)\d{2}\b\)?");
regex!(YEAR_IN_PARENTHESES, r"\(((?:19|20)\d{2})\)");
regex!(YEAR, r"\b((?:19|20)\d{2})\b");
regex!(
    RELEASE_INFO,
    r"(?i)\b(?:\d{3,4}[pi]|4k|uhd|blu-?ray|b[dr]-?rip|bd|web-?dl|web-?rip|hdtv|dvd-?rip|dvd|remux|[xh][ .]?26[45]|hevc|avc|av1|10-?bit|hi10p?)\b"
);
regex!(
    TRAILING_RELEASE_WORDS,
    r"(?i)(?:\s+(?:german|english|multi|dual|dl|web|uncut|extended|remastered|repack|proper|complete|internal))+$"
);
regex!(EDITION_TAG, r"(?i)\{edition-([^}]+)\}");
regex!(
    EDITION,
    r"(?i)\b(?:(?:extended|director'?s|theatrical|ultimate|special|imax|unrated|uncut|final|rogue|snyder)[ .-]+(?:cut|edition|version)|kinofassung|kinoversion|langfassung)\b"
);
// Only valid behind the title, because titles can contain these words: `Uncut Gems`
regex!(SHORT_EDITION, r"(?i)\b(?:extended|theatrical|imax|unrated|uncut|ungeschnitten|ungekürzt)\b");
regex!(ARTICLE, r"(?i)^(?:the|an?|der|die|das|ein|eine)?$");
regex!(SEASON_EPISODE, r"(?i)\bs(\d{1,4})[ .-]*e(\d{1,4})((?:-?e\d{1,4}|-\d{1,3})*)(?:v\d)?\b");
regex!(SEASON_X_EPISODE, r"(?i)\b(\d{1,2})x(\d{2,3})\b");
regex!(EPISODE, r"(?i)\b(?:e|ep|episode|folge)[ .-]*(\d{1,4})(?:v\d)?\b");
regex!(LEADING_EPISODE, r"^(\d{1,4})(?:v\d)?\b");
regex!(DASH_EPISODE, r" - (\d{1,4})(?:v\d)?\b");
regex!(TRAILING_EPISODE, r"\s(\d{2,4})(?:v\d)?$");
regex!(SEASON, r"(?i)\b(?:s|season[ .-]*|staffel[ .-]*)(\d{1,4})\b");
regex!(SEASON_FOLDER, r"(?i)^(?:(?:s|season[ .-]*|staffel[ .-]*)\d{1,4}\b.*|specials?)$");
regex!(CATEGORY_FOLDER, r"(?i)^(?:serien?|series|(?:tv[ .-]*)?shows?|tv(?:[ .-]*series)?|animes?)$");
regex!(NUMBER, r"\d+");
regex!(WHITESPACE, r"\s+");

/// `path` is relative to the folder of the library. Returns nothing if the file cannot be assigned to a movie or an episode.
pub fn detect(path: &Path, library_type: LibraryType) -> Option<Detected> {
    let stem = path.file_stem()?.to_str()?.replace('_', " ");
    let folders: Vec<String> = path.parent()?.components().map(|folder| folder.as_os_str().to_string_lossy().replace('_', " ")).collect();

    let detected = match library_type {
        LibraryType::Mixed if is_clearly_episode(&stem, &folders) => detect_episode(&stem, below_category(&folders), false),
        LibraryType::Movies | LibraryType::Mixed => detect_movie(&stem, &folders),
        LibraryType::Series => detect_episode(&stem, &folders, false),
        LibraryType::Anime => detect_episode(&stem, &folders, true).or_else(|| detect_movie(&stem, &folders)),
    }?;

    let tmdb_id = folders.iter().chain([&stem]).find_map(|name| TMDB_ID.captures(name)?[1].parse().ok());
    Some(Detected { tmdb_id, ..detected })
}

fn detect_movie(stem: &str, folders: &[String]) -> Option<Detected> {
    let from_file = parse_name(stem);
    let from_folder = folders.last().map(|folder| parse_name(folder)).filter(|name| name.year.is_some() && !name.title.is_empty());

    let edition = from_file.edition.clone().or_else(|| from_folder.as_ref()?.edition.clone());
    let name = if from_file.year.is_some() && !from_file.title.is_empty() { from_file } else { from_folder.unwrap_or(from_file) };
    (!name.title.is_empty()).then_some(Detected {
        title_type: TitleType::Movie,
        title: name.title,
        year: name.year,
        alternative_title: None,
        alternative_year: None,
        season: None,
        episodes: Vec::new(),
        tmdb_id: None,
        edition,
    })
}

fn detect_episode(stem: &str, folders: &[String], is_anime: bool) -> Option<Detected> {
    let without_brackets = BRACKETS.replace_all(stem, " ");
    let stem = without_brackets.trim();
    let position = find_episode(stem, !folders.is_empty(), is_anime)?;

    let from_file = parse_name(&stem[..position.start]);
    let from_folder = folders.first().filter(|folder| !SEASON_FOLDER.is_match(folder)).map(|folder| parse_name(folder));
    let season = position.season.or_else(|| folders.iter().rev().find_map(|folder| season_of_folder(folder))).or(from_file.season);

    let (name, alternative) = match from_folder.filter(|name| !name.title.is_empty()) {
        Some(name) => {
            // The folder of a single episode is often easier to read than its file: `Show.E01.1080p-GROUP/group-show.e01.mkv`
            let from_inner_folder = folders[1..].iter().rev().find_map(|folder| title_of_episode_folder(folder));
            let alternative = from_inner_folder.unwrap_or(from_file);
            let is_different = !alternative.title.is_empty() && alternative.title.to_lowercase() != name.title.to_lowercase();
            (name, is_different.then_some(alternative))
        }
        None => (from_file, None),
    };
    let (alternative_title, alternative_year) = alternative.map_or((None, None), |name| (Some(name.title), name.year));
    (!name.title.is_empty()).then_some(Detected {
        title_type: TitleType::Series,
        title: name.title,
        year: name.year,
        alternative_title,
        alternative_year,
        season,
        episodes: position.episodes,
        tmdb_id: None,
        edition: None,
    })
}

fn title_of_episode_folder(folder: &str) -> Option<Name> {
    if SEASON_FOLDER.is_match(folder) {
        return None;
    }
    let folder = BRACKETS.replace_all(folder, " ");
    let folder = folder.trim();
    let name = parse_name(&folder[..find_episode(folder, false, false)?.start]);
    (!name.title.is_empty()).then_some(name)
}

fn is_clearly_episode(stem: &str, folders: &[String]) -> bool {
    let stem = BRACKETS.replace_all(stem, " ");
    SEASON_EPISODE.is_match(&stem)
        || SEASON_X_EPISODE.is_match(&stem)
        || folders.iter().any(|folder| SEASON_FOLDER.is_match(folder))
        // Excludes movies like `Star Wars Episode 4 (1977)`
        || (EPISODE.is_match(&stem) && parse_name(&stem).year.is_none())
}

/// Leaves out folders like `Serien` above the folder of the series.
fn below_category(folders: &[String]) -> &[String] {
    let category = folders.iter().rposition(|folder| CATEGORY_FOLDER.is_match(folder));
    category.map_or(folders, |index| &folders[index + 1..])
}

struct EpisodePosition {
    /// Where the episode number starts. The title is in front of it.
    start: usize,
    season: Option<u16>,
    episodes: Vec<u16>,
}

fn find_episode(stem: &str, is_in_folder: bool, is_anime: bool) -> Option<EpisodePosition> {
    if let Some(captures) = SEASON_EPISODE.captures(stem) {
        let first = captures[2].parse().ok()?;
        let last = NUMBER.find_iter(&captures[3]).last().and_then(|number| number.as_str().parse().ok()).unwrap_or(first);
        let is_range = last > first && last - first < MAX_EPISODES_PER_FILE;
        return Some(EpisodePosition {
            start: captures.get_match().start(),
            season: captures[1].parse().ok(),
            episodes: if is_range { (first..=last).collect() } else { vec![first] },
        });
    }
    if let Some(captures) = SEASON_X_EPISODE.captures(stem) {
        return Some(EpisodePosition {
            start: captures.get_match().start(),
            season: captures[1].parse().ok(),
            episodes: vec![captures[2].parse().ok()?],
        });
    }

    let release_info = RELEASE_INFO.find(stem).map_or(stem.len(), |found| found.start());
    let name = stem[..release_info].trim_end_matches([' ', '(', '-', '.']);
    let captures = EPISODE
        .captures(name)
        .or_else(|| DASH_EPISODE.captures(name))
        .or_else(|| LEADING_EPISODE.captures(name).filter(|_| is_in_folder))
        .or_else(|| TRAILING_EPISODE.captures(name).filter(|_| is_anime))?;
    Some(EpisodePosition { start: captures.get_match().start(), season: None, episodes: vec![captures[1].parse().ok()?] })
}

fn season_of_folder(folder: &str) -> Option<u16> {
    if folder.eq_ignore_ascii_case("specials") || folder.eq_ignore_ascii_case("special") {
        return Some(0);
    }
    SEASON.captures(folder)?[1].parse().ok()
}

struct Name {
    title: String,
    year: Option<u16>,
    season: Option<u16>,
    edition: Option<String>,
}

fn parse_name(name: &str) -> Name {
    let original = name;
    let name = TMDB_ID.replace_all(name, " ");
    let name = BRACKETS.replace_all(&name, " ");
    let name = YEAR_RANGE.replace_all(&name, " ");
    let name = name.trim();

    // Without parentheses, the last year is the release year: `Blade.Runner.2049.2017.1080p`
    let year = YEAR_IN_PARENTHESES
        .captures_iter(name)
        .last()
        .or_else(|| YEAR.captures_iter(name).filter(|captures| captures.get_match().start() > 0 && is_possible_year(&captures[1])).last());
    let release_info = RELEASE_INFO.find(name).filter(|found| found.start() > 0);
    let season = SEASON.captures(name).filter(|captures| captures.get_match().start() > 0);

    let end = [
        year.as_ref().map(|captures| captures.get_match().start()),
        release_info.map(|found| found.start()),
        season.as_ref().map(|captures| captures.get_match().start()),
    ]
    .into_iter()
    .flatten()
    .min()
    .unwrap_or(name.len());

    let title = &name[..end];
    let title = if title.trim().contains(' ') { title.to_owned() } else { title.replace('.', " ") };
    let title = WHITESPACE.replace_all(title.trim_matches([' ', '-', '(', '.']), " ");
    let without_release_words = if release_info.is_some() { TRAILING_RELEASE_WORDS.replace(&title, "") } else { title.clone() };
    let title_end = EDITION.find(&without_release_words).map_or(without_release_words.len(), |found| found.start());
    let without_edition = without_release_words[..title_end].trim_end_matches([' ', '-', '(', '.']);
    let without_article = without_edition.strip_suffix(" the").or_else(|| without_edition.strip_suffix(" The"));
    let without_edition = without_article.map_or(without_edition, |title| title.trim_end_matches([' ', '-', '(', '.']));
    // `The Final Cut` is a title and not an edition of `The`
    let clean_title = if ARTICLE.is_match(without_edition) { &without_release_words } else { without_edition };

    Name {
        edition: find_edition(original, &title[clean_title.len()..], &name[end..]),
        title: clean_title.to_owned(),
        year: year.and_then(|captures| captures[1].parse().ok()),
        season: season.and_then(|captures| captures[1].parse().ok()),
    }
}

/// Text in brackets is always behind the title.
fn find_edition(name: &str, end_of_title: &str, rest: &str) -> Option<String> {
    if let Some(captures) = EDITION_TAG.captures(name) {
        let edition = captures[1].trim();
        let is_known =
            [&*EDITION, &*SHORT_EDITION].iter().any(|regex| regex.find(edition).is_some_and(|found| found.len() == edition.len()));
        return if is_known { get_edition_name(edition).map(str::to_owned) } else { Some(edition.to_owned()) };
    }
    let brackets = BRACKETS.find_iter(name).map(|found| found.as_str());
    let texts: Vec<&str> = [end_of_title, rest].into_iter().chain(brackets).collect();
    let found = texts.iter().find_map(|text| EDITION.find(text)).or_else(|| texts.iter().find_map(|text| SHORT_EDITION.find(text)))?;
    get_edition_name(found.as_str()).map(str::to_owned)
}

fn get_edition_name(text: &str) -> Option<&'static str> {
    let text = text.to_lowercase();
    EDITION_NAMES.iter().find(|(start, _)| text.starts_with(start)).map(|(_, name)| *name)
}

/// Excludes titles like `Blade Runner 2049`
fn is_possible_year(year: &str) -> bool {
    let seconds = SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |duration| duration.as_secs());
    year.parse().is_ok_and(|year: u64| year <= 1970 + seconds / SECONDS_PER_YEAR + 1)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn movie(path: &str) -> (String, Option<u16>) {
        let detected = detect(Path::new(path), LibraryType::Movies).unwrap();
        assert_eq!(detected.title_type, TitleType::Movie);
        (detected.title, detected.year)
    }

    fn episode(path: &str, library_type: LibraryType) -> (String, Option<u16>, Vec<u16>) {
        let detected = detect(Path::new(path), library_type).unwrap();
        assert_eq!(detected.title_type, TitleType::Series, "{path}");
        (detected.title, detected.season, detected.episodes)
    }

    #[test]
    fn detects_movies() {
        for (path, title, year) in [
            ("Heat (1995).mkv", "Heat", Some(1995)),
            ("Heat (1995)/Heat (1995) - 4K.mkv", "Heat", Some(1995)),
            ("The.Matrix.1999.German.DL.1080p.BluRay.x264-GROUP.mkv", "The Matrix", Some(1999)),
            ("The Matrix (1999)/group-matrix-1080p.mkv", "The Matrix", Some(1999)),
            ("Matrix Collection (1999-2003)/The Matrix.mkv", "The Matrix", None),
            ("Blade Runner 2049.mkv", "Blade Runner 2049", None),
            ("Blade.Runner.2049.2017.2160p.mkv", "Blade Runner 2049", Some(2017)),
            ("2012 (2009).mkv", "2012", Some(2009)),
            ("1917.mkv", "1917", None),
            ("Dr. No (1962).mkv", "Dr. No", Some(1962)),
            ("Das.Boot.German.1080p.mkv", "Das Boot", None),
            ("Charlotte's Web (2006).mkv", "Charlotte's Web", Some(2006)),
            ("Der_Untergang_(2004).mkv", "Der Untergang", Some(2004)),
        ] {
            assert_eq!(movie(path), (title.to_owned(), year), "{path}");
        }
    }

    #[test]
    fn detects_editions_of_movies() {
        for (path, title, edition) in [
            ("Heat (1995).mkv", "Heat", None),
            ("Heat (1995) - Extended Edition.mkv", "Heat", Some("Extended Edition")),
            ("Heat (1995)/Heat (1995) - Extended Cut 4K.mkv", "Heat", Some("Extended Edition")),
            ("Heat (1995) [Extended].mkv", "Heat", Some("Extended Edition")),
            ("Heat Extended Edition (1995).mkv", "Heat", Some("Extended Edition")),
            ("Heat - The Director's Cut (1995).mkv", "Heat", Some("Director's Cut")),
            ("Heat.Directors.Cut.1995.German.1080p.mkv", "Heat", Some("Director's Cut")),
            ("Heat.1995.UNCUT.German.DL.1080p.mkv", "Heat", Some("Uncut")),
            ("Heat.Extended.German.1080p.mkv", "Heat", Some("Extended Edition")),
            ("Heat.Extended.Cut.German.1080p.mkv", "Heat", Some("Extended Edition")),
            ("Heat (1995) {edition-Langfassung}.mkv", "Heat", Some("Extended Edition")),
            ("Heat (1995) {edition-Final Battle}.mkv", "Heat", Some("Final Battle")),
            ("Heat (1995) Kinofassung/heat-1080p.mkv", "Heat", Some("Theatrical Cut")),
            ("Heat (1995) Extended/Heat (1995) Kinofassung.mkv", "Heat", Some("Theatrical Cut")),
            ("Uncut Gems (2019).mkv", "Uncut Gems", None),
            ("Uncut.Gems.2019.1080p.mkv", "Uncut Gems", None),
            ("Uncut Gems (2019)/Uncut Gems.mkv", "Uncut Gems", None),
            ("The Final Cut (2004).mkv", "The Final Cut", None),
            ("Final Cut (2022).mkv", "Final Cut", None),
            ("Blade Runner - The Final Cut (1982).mkv", "Blade Runner", Some("Final Cut")),
        ] {
            let detected = detect(Path::new(path), LibraryType::Movies).unwrap();
            assert_eq!((detected.title.as_str(), detected.edition.as_deref()), (title, edition), "{path}");
        }
        assert_eq!(detect(Path::new("Dark/Dark S01E02 Extended.mkv"), LibraryType::Series).unwrap().edition, None);
    }

    #[test]
    fn detects_episodes_of_series() {
        for (path, title, season, episodes) in [
            ("Dark (2017)/Season 01/Dark S01E02.mkv", "Dark", Some(1), vec![2]),
            ("Dark/Staffel 2/03 - Geister.mkv", "Dark", Some(2), vec![3]),
            ("Dark/Season 1/Folge 4.mkv", "Dark", Some(1), vec![4]),
            ("Dark/Specials/Dark - 01.mkv", "Dark", Some(0), vec![1]),
            ("Breaking.Bad.S01.German.1080p/Breaking.Bad.S01E01E02.mkv", "Breaking Bad", Some(1), vec![1, 2]),
            ("Breaking Bad/Breaking Bad S02E03-E05.mkv", "Breaking Bad", Some(2), vec![3, 4, 5]),
            ("Breaking Bad/Breaking Bad S02E03-720p.mkv", "Breaking Bad", Some(2), vec![3]),
            ("The.Office.US.S03E10.720p.WEB-DL.mkv", "The Office US", Some(3), vec![10]),
            ("Season 1/Friends 1x07.mkv", "Friends", Some(1), vec![7]),
        ] {
            assert_eq!(episode(path, LibraryType::Series), (title.to_owned(), season, episodes), "{path}");
        }
    }

    #[test]
    fn detects_anime() {
        for (path, title, season, episodes) in [
            ("[Group] Sousou no Frieren - 05 (1080p) [ABCD1234].mkv", "Sousou no Frieren", None, vec![5]),
            ("[Group] Sousou no Frieren S2 - 05v2 (1080p).mkv", "Sousou no Frieren", Some(2), vec![5]),
            ("One Piece/[Group] One Piece - 1071 [1080p].mkv", "One Piece", None, vec![1071]),
            ("[Group] Mob Psycho 100 (BD 1080p)/[Group] Mob Psycho 100 - 03.mkv", "Mob Psycho 100", None, vec![3]),
            ("[Group] Monster 12 [DVD].mkv", "Monster", None, vec![12]),
            ("Attack on Titan (2013)/Season 04/Attack on Titan S04E28.mkv", "Attack on Titan", Some(4), vec![28]),
        ] {
            assert_eq!(episode(path, LibraryType::Anime), (title.to_owned(), season, episodes), "{path}");
        }

        let detected = detect(Path::new("Your Name. (2016)/Your Name. (2016).mkv"), LibraryType::Anime).unwrap();
        assert_eq!((detected.title_type, detected.title.as_str(), detected.year), (TitleType::Movie, "Your Name", Some(2016)));
    }

    #[test]
    fn reads_another_title_from_the_file() {
        for (path, title, alternative) in [
            ("Deathnote/Staffel 1/Death.Note.E01.German.1080p.mkv", "Deathnote", Some(("Death Note", None))),
            ("Racal/Rascal.Does.Not.Dream.2018.S01E01.German.1080p.mkv", "Racal", Some(("Rascal Does Not Dream", Some(2018)))),
            ("Dragonball Classic/Dragonball.E001.Son.Goku.1080p-A/a-db.r.e001.1080p.mkv", "Dragonball Classic", Some(("Dragonball", None))),
            ("Dragonball Kai/01 Saiyan Saga/Dragon Ball Kai - E001.mkv", "Dragonball Kai", Some(("Dragon Ball Kai", None))),
            ("Naruto/Season 01/naruto.E001.mkv", "Naruto", None),
            ("Naruto/Season 01/05 - Name.mkv", "Naruto", None),
            ("[Group] Naruto - 05.mkv", "Naruto", None),
        ] {
            let detected = detect(Path::new(path), LibraryType::Anime).unwrap();
            assert_eq!(detected.title, title, "{path}");
            assert_eq!(detected.alternative_title.as_deref().map(|name| (name, detected.alternative_year)), alternative, "{path}");
        }
    }

    #[test]
    fn detects_series_and_movies_in_mixed_libraries() {
        for (path, title, season, episodes) in [
            ("Dark (2017)/Season 01/Dark S01E02.mkv", "Dark", Some(1), vec![2]),
            ("Dark/Staffel 2/03 - Geister.mkv", "Dark", Some(2), vec![3]),
            ("Dark/Folge 4.mkv", "Dark", None, vec![4]),
            ("Friends 1x07.mkv", "Friends", Some(1), vec![7]),
            ("Serien/Dark (2017)/Staffel 1/Dark S01E02.mkv", "Dark", Some(1), vec![2]),
            ("disk1/TV Shows/Friends 1x07.mkv", "Friends", Some(1), vec![7]),
        ] {
            assert_eq!(episode(path, LibraryType::Mixed), (title.to_owned(), season, episodes), "{path}");
        }

        for (path, title, year) in [
            ("Heat (1995).mkv", "Heat", Some(1995)),
            ("Apollo 13.mkv", "Apollo 13", None),
            ("Space/Apollo 13 (1995).mkv", "Apollo 13", Some(1995)),
            ("1917.mkv", "1917", None),
            ("Star Wars Episode 4 (1977).mkv", "Star Wars Episode 4", Some(1977)),
        ] {
            let detected = detect(Path::new(path), LibraryType::Mixed).unwrap();
            assert_eq!((detected.title_type, detected.title.as_str(), detected.year), (TitleType::Movie, title, year), "{path}");
        }

        assert_eq!(detect(Path::new("Dark/Season 1/Making of.mkv"), LibraryType::Mixed), None);
    }

    #[test]
    fn reads_the_tmdb_id() {
        for path in ["Heat (1995) [tmdbid-949]/Heat.mkv", "Heat {tmdb-949}.mkv"] {
            let detected = detect(Path::new(path), LibraryType::Movies).unwrap();
            assert_eq!((detected.title.as_str(), detected.tmdb_id), ("Heat", Some(949)), "{path}");
        }
    }

    #[test]
    fn detects_nothing_in_unrelated_files_of_a_series() {
        assert_eq!(detect(Path::new("Dark/Making of.mkv"), LibraryType::Series), None);
    }
}
