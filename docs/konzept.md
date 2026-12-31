# Kodiac: Konzept

Kodiac ist ein selbst gehosteter Media Server für Filme, Serien und Anime. Inhalte und Verwaltung basieren auf Dextinity, die Medienverarbeitung übernimmt ein eigener Dienst in Rust. Musik und Fotos sind nicht vorgesehen.

## Projektstruktur

| Ordner    | Technik                             | Aufgabe                                                        |
| --------- | ----------------------------------- | -------------------------------------------------------------- |
| `api/`    | NestJS, GraphQL, MikroORM, Postgres | Bibliotheken, Metadaten, User, Rechte, Wiedergabestand, Seiten |
| `admin/`  | React, Dextinity Admin              | Mediathek verwalten, Site bauen                                |
| `site/`   | Next.js                             | Client zum Stöbern und Schauen, inklusive Player               |
| `media/`  | Rust (axum, tokio), ffmpeg          | Dateien scannen, analysieren, streamen, transcodieren          |
| `docker/` | Docker Compose                      | Deployment                                                     |

## Zusammenspiel von API und Media-Dienst

- **Die API besitzt die Datenbank.** Nur sie schreibt in Postgres und verwaltet das Schema. Beim Scan fragt sie den Media-Dienst über eine interne HTTP-API nach den Dateien und lässt nur neue und geänderte analysieren. Der Media-Dienst selbst speichert nichts.
- **Videodaten laufen nie durch NestJS.** Der Reverse Proxy leitet `/media` direkt an den Media-Dienst.
- **Zugriff über Playback-Token.** Die API prüft die Rechte und stellt ein kurzlebiges, signiertes Token für genau eine Datei aus. Der Media-Dienst prüft nur die Signatur und braucht dafür keine Datenbankabfrage.
- **Gemeinsamer Vertrag.** Der Media-Dienst erzeugt eine OpenAPI-Beschreibung, daraus entsteht der TypeScript-Client der API. Die CI prüft, ob beide zusammenpassen.
- **Pfade bleiben intern.** Clients sehen nur IDs, nie Dateipfade. Medienordner werden nur lesend eingebunden.

Ablauf beim Abspielen:

1. Der Client meldet der API, welche Codecs und Container das Gerät kann.
2. Die API prüft die Rechte und fragt den Media-Dienst nach dem besten Wiedergabeweg.
3. Der Client bekommt eine URL mit Token und lädt das Video direkt vom Media-Dienst.
4. Der Client meldet den Wiedergabestand regelmäßig an die API.

## Streaming und Transcoding

Wie schnell transcodiert wird, bestimmen ffmpeg und die Hardware, nicht die Programmiersprache. Rust hilft bei vielen gleichzeitigen Streams und einem niedrigen Speicherverbrauch. Am schnellsten ist es, gar nicht zu transcodieren. Deshalb gilt diese Reihenfolge:

1. **Direct Play:** Datei unverändert mit HTTP-Range-Requests ausliefern.
2. **Remux:** Nur den Container wechseln, z. B. MKV zu fMP4. Bild und Ton bleiben gleich.
3. **Nur Ton transcodieren:** Bild kopieren, Ton z. B. zu AAC wandeln.
4. **Voll transcodieren:** Mit der GPU, sonst mit der CPU.

Zielhardware ist eine NVIDIA RTX 3080 Laptop GPU:

- Transcodiert wird zu H.264 oder HEVC. AV1 kann die GPU nur decodieren, nicht encodieren.
- H.264 mit 10 Bit, verbreitet bei älteren Anime-Releases, kann die GPU nicht decodieren. Das übernimmt die CPU, die GPU encodiert.
- Andere GPUs (Quick Sync, VAAPI) werden zunächst nicht unterstützt, die Auswahl des Encoders bleibt aber austauschbar.

Weitere Regeln:

- Auslieferung als HLS mit fMP4-Segmenten. Beim Springen startet ffmpeg an der neuen Stelle neu.
- ffmpeg läuft als eigener Prozess und wird beendet, sobald niemand mehr zuschaut.
- Transcoding pausiert, wenn genug Puffer vorhanden ist. Anzahl gleichzeitiger Transcodes und Cache-Größe sind begrenzt.
- ASS-Untertitel, wie bei Anime üblich, rendert der Client. So erzwingen sie kein Transcoding.
- HDR wird für SDR-Geräte per Tone Mapping umgerechnet.

## Client

- Seiten kommen vorgerendert vom Server, Daten einzelner User werden getrennt geladen und nicht gemeinsam gecacht.
- Poster kommen passend skaliert als AVIF oder WebP über imgproxy, mit Platzhalter bis zum Laden.
- Lange Listen rendern nur sichtbare Einträge.
- Der Player-Code wird erst geladen, wenn er gebraucht wird.

Ziele, gemessen im Heimnetz:

| Messwert                                       | Ziel               |
| ---------------------------------------------- | ------------------ |
| Start bei Direct Play                          | unter 1 Sekunde    |
| Start mit Hardware-Transcoding                 | unter 3 Sekunden   |
| Springen bei Direct Play                       | unter 0,5 Sekunden |
| Größter sichtbarer Inhalt der Startseite (LCP) | unter 1,5 Sekunden |

TV- und Handy-Apps sind später geplant. Damit sie ohne Umbau dazukommen können, gilt von Anfang an:

- Alles, was der Client braucht, läuft über die GraphQL-API und den Media-Dienst, nicht über Next.js-interne Schnittstellen.
- API und Media-Dienst akzeptieren Tokens und setzen keine Browser-Cookies voraus.
- Welche Formate ein Gerät abspielen kann, meldet der Client selbst.

## Gestaltung

- Markenfarbe ist Grün (`#00FF66`), ohne Verläufe und Leuchteffekte. Gefüllte Buttons haben dunkle Schrift, weil Weiß darauf nicht lesbar ist.
- Die Site ist immer dunkel, damit die Poster im Mittelpunkt stehen. Der Admin ist hell und behält die Grautöne und Rundungen von Dextinity. Kopfleiste und Titel von Widgets und Dialogen sind neutral dunkelgrau, nicht grünlich. Texte, Links und Icons sind dort im Grün des hellen Logos (`#00D956`).
- „Erfolg“ ist Petrol, damit es sich vom Markengrün unterscheidet.
- Schriften: Outfit für Titel in der Site, Plus Jakarta Sans für alles andere, JetBrains Mono für Codecs und Dateipfade. Sie werden mit ausgeliefert und nicht von Google geladen.
- Die Werte stehen in `site/src/styles/theme.scss` und `admin/src/theme.ts`.

## Site-Builder

- Seiten entstehen im Admin über Seitenbaum und Blöcke.
- Beim ersten Start wird eine Default-Site mit Startseite, Filmen, Serien und Anime angelegt.
- Erste Blöcke: Hero, Medienreihe, Kategorien, Medien-Grid, Text, Bild.
- Fest programmiert sind Detailseite, Player, Suche und Einstellungen. Ihre Pfade sind im Seitenbaum gesperrt.
- Es gibt genau eine Site. Unterschiedliche Ansichten, z. B. für Kinder, kommen später über Profile.
- Content Scopes werden nicht verwendet. Dextinity kommt aber nicht ganz ohne aus: Seitenbaum und Redirects laden nur, wenn der `PageTreeNode` einen Scope hat. Deshalb gibt es einen festen, rein technischen Scope. Er steht in `api/src/dextinity-config.json` und ist im Admin nur noch in der URL und in der Benutzerverwaltung von Dextinity zu sehen.
- Welche Medien ein User sehen darf, regeln eigene Bibliotheksrechte.

## Sprachen

- Unterstützt werden Deutsch und Englisch.
- Texte der Oberfläche liegen als `de.json` und `en.json` im Projekt, auch die der Dextinity-Pakete. Externe Sprach-Repos werden nicht verwendet.
- Neue Texte werden in derselben Änderung übersetzt. Die CI meldet fehlende Einträge.
- Eigene Texte in Blöcken haben je ein Feld für Deutsch und Englisch.
- Titel und Beschreibung werden pro Sprache gespeichert. Fallback: gewählte Sprache, Englisch, Originaltitel.
- Bevorzugte Ton- und Untertitelsprache stellt jeder User selbst ein.

## Einstellungen

- Was sich im Betrieb ändern lässt, z. B. das Zugriffstoken für TMDB, steht in der Datenbank und wird im Admin unter „Einstellungen“ gepflegt. In der `.env` steht nur, was Kodiac zum Starten braucht.
- Zugangsdaten lassen sich im Admin setzen und entfernen, aber nicht auslesen. In der Datenbank und ihren Backups stehen sie im Klartext.

## Bibliotheken

- Eine Bibliothek hat einen Typ (Filme, Serien oder Anime) und einen Ordner.
- Scans laufen regelmäßig und lassen sich im Admin starten.
- Titel ohne Dateien werden beim Scan entfernt. Fehlt der Ordner oder ist er leer, bricht der Scan ab und alle Titel bleiben, weil dann vermutlich ein Laufwerk nicht eingehängt ist.
- Verschobene Dateien behalten ihren Titel samt manuellen Änderungen, solange Name und Jahr im Pfad gleich bleiben.

## Metadaten

- Quelle zum Start ist TMDB. Die Anbindung ist austauschbar, damit z. B. AniList für Anime dazukommen kann. Ohne Zugriffstoken verwendet Kodiac die Namen aus den Dateipfaden.
- Anime ist eine eigene Bibliothek, technisch aber wie Filme und Serien aufgebaut.
- Poster bleiben bei TMDB und werden über imgproxy skaliert. Browser laden sie nur von Kodiac.
- Manuell geänderte Felder werden von späteren Scans nicht überschrieben.

## Login

- Login über Zitadel per OIDC. Rollen aus Zitadel bestimmen, wer Admin und wer User ist.
- In der Entwicklung läuft ein lokaler Test-Login, damit kein Zugriff auf Zitadel nötig ist.

## Starter: was bleibt, was fliegt

**Bleibt:** API, Admin, Site, Seitenbaum, Menüs, Block-Vorschau, Redirects, Dependencies-Modul, DAM, Blob Storage, imgproxy, Benutzerrechte, Healthcheck, Lint und Tests.

**Fliegt raus:** Accordion, CTA- und Link-Listen, Footer, Warnings-Modul, YouTube- und Vimeo-Videos, Jaeger, Valkey, DigitalOcean, Deploy-Preview, Greptile, `create-app`, die Lang-Repos, `@mui/x-data-grid-pro` sowie die mitgelieferten Workflows, Test-User und Zugriffsregeln.

Redirects und Dependencies-Modul bleiben, weil Seitenbaum und DAM in Dextinity sie voraussetzen.

Das DAM enthält nur Bilder für die Site, z. B. Logo und Hero. Filmdateien und Poster liegen nicht im DAM.

## CI/CD

GitHub Actions, bei jedem Pull Request und auf `main`:

- **TypeScript:** ESLint, Prettier, Typprüfung, knip, Tests, Build
- **Rust:** `cargo fmt`, Clippy ohne Warnungen, Tests, Build
- **Medien:** Wiedergabewege mit kurzen, in der CI erzeugten Testvideos
- **Allgemein:** fehlende Übersetzungen, API-Vertrag, Datenbank-Migrationen, Build der Docker-Images

Teile, die eine Änderung nicht betrifft, werden übersprungen. Ein Versions-Tag veröffentlicht die Images in der GitHub Container Registry.

Renovate aktualisiert npm, Cargo, Dockerfiles, Compose und GitHub Actions. Patch-Updates werden nach erfolgreicher CI automatisch gemergt, alles andere wird manuell geprüft. Dextinity-Pakete werden gemeinsam und immer manuell aktualisiert, weil ihre Übersetzungen im Projekt liegen und mitgezogen werden müssen.

## Deployment

- Docker Compose auf einem Server, kein Kubernetes.
- TLS übernimmt ein vorhandener Reverse Proxy vor Kodiac.
- Dienste: interner Reverse Proxy, API, Admin, Site, Media, Postgres, imgproxy, oauth2-proxy.
- Update mit `docker compose pull` und `docker compose up -d`. Datenbank-Migrationen laufen beim Start der API.
- Die GPU wird nur in den Media-Container durchgereicht. Auf dem Server sind dafür der NVIDIA-Treiber und das NVIDIA Container Toolkit nötig.
- Dauerhaft gespeichert und zu sichern sind Postgres und der Blob Storage. Der Transcoding-Cache darf jederzeit gelöscht werden.

## Reihenfolge

1. Starter übernehmen und aufräumen, Rust-Dienst als Grundgerüst, CI, Renovate, Docker Compose
2. Bibliotheken scannen und Metadaten laden
3. Direct Play und Remux mit Player und Wiedergabestand
4. Transcoding mit Hardware, Untertitel, HDR
5. Site-Builder mit eigenen Blöcken
6. Zitadel-Rollen und Bibliotheksrechte

Bis Schritt 6 ist Kodiac nicht für den Zugriff aus dem Internet gedacht: Die Site ist ohne Login erreichbar, Admins werden über ihre E-Mail-Adresse festgelegt, und die Benutzerliste im Admin zeigt nur die Test-User.
