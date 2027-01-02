# Kodiac

Selbst gehosteter Media Server für Filme, Serien und Anime, auf Basis von [Dextinity](https://github.com/vivid-planet/dextinity) und einem eigenen Media-Dienst in Rust. Kodiac scannt Bibliotheken und lädt Titel, Beschreibungen und Poster von TMDB. Anime erkennt es über AniDB an Namen in vielen Sprachen. In der Site lassen sie sich abspielen. Videos liefert Kodiac unverändert aus oder wechselt nur den Container, den Ton wandelt es bei Bedarf um. Videoformate, die das Gerät nicht unterstützt, z. B. HEVC in manchen Browsern, lassen sich noch nicht abspielen. Aufbau, Entscheidungen und nächste Schritte stehen im [Konzept](docs/konzept.md).

## Entwicklung

Voraussetzungen: [nvm](https://github.com/nvm-sh/nvm), [Rust](https://rustup.rs), Docker und ffmpeg.

```bash
./install.sh
```

```bash
npm run dev
```

| Dienst | URL                                            |
| ------ | ---------------------------------------------- |
| Site   | http://localhost:3000                          |
| Admin  | http://localhost:8000 (als „Admin“ einloggen)  |
| API    | http://localhost:8000/api/graphql (nach Login) |

Testvideos gehören in den Ordner `media-library/`. Einen anderen Ordner legst du mit `MEDIA_ROOT` in `.env.local` fest. Lege darin je Bibliothek einen Unterordner an und füge die Bibliotheken im Admin unter „Mediathek“ hinzu. Regelmäßige Scans sind in der Entwicklung ausgeschaltet, dort startest du sie im Admin.

So setzt du alles zurück, während `npm run dev` läuft:

```bash
npm --prefix api run fixtures
```

**Der Befehl löscht die ganze Datenbank**, auch Seiten, eigene Texte und Wiedergabestände. Nur das Token für TMDB und der Key für MDBList bleiben erhalten, Videos ändert er nicht. Danach legt er die Bibliotheken „Filme“, „Serien“, „Anime“ und „Gemischt“ neu an und scannt sie. Die Ordner dafür sucht er direkt in `MEDIA_ROOT` nach ihrem Namen, z. B. `filme` oder `Movies`. Alle Namen stehen in `api/src/db/fixtures/find-libraries.ts`.

Für Titel, Beschreibungen und Poster trägst du im Admin unter „Einstellungen“ im Tab „Metadaten und Bewertungen“ das „API Read Access Token“ aus deinem [TMDB-Konto](https://www.themoviedb.org/settings/api) ein.

Bewertungen von IMDb, Rotten Tomatoes und weiteren Quellen sind optional. Den kostenlosen API-Key dafür gibt es nach der Anmeldung bei [MDBList](https://mdblist.com/preferences/#api) unter „Preferences“ im Bereich „API“. Trage ihn im Admin unter „Einstellungen“ im Tab „Metadaten und Bewertungen“ ein, danach lädt die Aufgabe „Bewertungen aktualisieren“ sie. Ohne Key zeigt die Site die Bewertung von TMDB. Titel, die schon in der Mediathek waren, bekommen Bewertungen erst nach dem nächsten Scan. Der kostenlose Key gilt nur für private Nutzung.

Umgewandelte Videos liegen in `.media-cache/`. Einen anderen Ordner legst du mit `MEDIA_CACHE_PATH` fest. Öffnest du die Site auf einem anderen Gerät, muss es auch den Media-Dienst unter `MEDIA_PUBLIC_URL` erreichen.

`npm run lint` prüft alle Pakete, `npm run test:ci` führt alle Tests aus.

## Medien ablegen

Alle Medien liegen auf dem Server unter einem gemeinsamen Ordner. Jede Bibliothek verwendet darin einen eigenen Unterordner:

```
filme/
    Matrix (1999)/Matrix (1999).mkv
    Das Boot (1981).mkv
serien/
    Dark (2017)/Staffel 01/Dark S01E01.mkv
anime/
    Frieren/Frieren - 29.mkv
    Your Name. (2016).mkv
```

- Das Jahr im Namen hilft, den richtigen Titel zu finden. Mit `[tmdbid-603]` im Namen ist die Zuordnung eindeutig.
- Bei Serien liegt der Ordner der Serie direkt im Ordner der Bibliothek.
- Folgen ohne Staffel, wie bei Anime üblich, werden durchgezählt und der passenden Staffel zugeordnet.
- Disc-Images und Ordnerstrukturen von DVDs und Blu-rays werden nicht unterstützt.

Dateien, die Kodiac nicht zuordnen oder lesen kann, meldet der Admin in der Bibliothek über der Liste. Falsch zugeordnete Filme und Serien lassen sich dort unter „Zuordnung“ korrigieren.

## Deployment

Voraussetzungen auf dem Server:

- Docker mit Compose
- ein Reverse Proxy, der TLS übernimmt und zwei Hostnamen (Site und Admin) an `KODIAC_PORT` weiterleitet. Der `Host`-Header muss erhalten bleiben. Antworten unter `/media` auf dem Host der Site darf er nicht zwischenspeichern oder puffern, bei nginx z. B. mit `proxy_buffering off`.
- ein Ordner mit den Medien, den alle Benutzer lesen dürfen. Der Media-Dienst läuft als `nobody`.
- für Transcoding mit einer GPU, auch mit mehreren zugleich:
    - NVIDIA: der NVIDIA-Treiber und das [NVIDIA Container Toolkit](https://docs.nvidia.com/datacenter/cloud-native/container-toolkit/latest/install-guide.html)
    - AMD und Intel: ein Linux-Server, auf dem es `/dev/dri/renderD128` gibt. Die Treiber sind im Image enthalten. In der `.env` kommt `:compose.vaapi.yaml` zu `COMPOSE_FILE`, und `RENDER_GROUP_ID` bekommt die Nummer, die `stat -c %g /dev/dri/renderD128` ausgibt.

**Kodiac noch nicht im Internet freigeben:** Die Site ist bisher ohne Login erreichbar.

1. In Zitadel eine Web-Anwendung mit Authentifizierungsmethode „Basic“ anlegen. Redirect URI ist `https://<Admin-Host>/oauth2/callback`, Post-Logout-URI `https://<Admin-Host>/oauth2/sign_out?rd=%2F`. In den Token-Einstellungen „User Info inside ID Token“ aktivieren und Refresh Tokens erlauben.
2. Den Ordner `docker/` auf den Server kopieren, dort `.env.example` als `.env` speichern und ausfüllen.
3. Mit `docker login ghcr.io` anmelden, solange die Images privat sind. Das Token braucht `read:packages`.
4. Kodiac starten:

```bash
docker compose up -d
```

5. Im Admin unter „Einstellungen“ das kostenlose „API Read Access Token“ von [TMDB](https://www.themoviedb.org/settings/api) eintragen und unter „Mediathek“ die Bibliotheken anlegen. Für Bewertungen von IMDb und Rotten Tomatoes dort auch den API-Key von [MDBList](https://mdblist.com/preferences/#api) eintragen.

Den Media-Dienst begrenzen zwei Variablen in der `.env`: `MEDIA_CACHE_MAX_GB` für den Speicherplatz umgewandelter Videos und `MEDIA_MAX_STREAMS` für die Anzahl gleichzeitiger ffmpeg-Prozesse.

Ob die GPU erkannt wurde, zeigt das Dashboard im Admin. GPU, Qualität und Anzahl gleichzeitiger Umwandlungen stehen dort unter „Einstellungen“ im Tab „Transcoding“.

Update auf eine neue Version:

```bash
docker compose pull && docker compose up -d
```

Zu sichern sind die Volumes `kodiac_postgres` und `kodiac_uploads`. Das Volume `kodiac_media-cache` darf jederzeit gelöscht werden.

## Release

Ein Tag wie `v0.1.0` auf `main` startet die CI und veröffentlicht danach die Images in der GitHub Container Registry.

## Lizenz

Dieses Produkt nutzt die TMDB-API, wird aber von TMDB weder unterstützt noch zertifiziert.

Teile des Codes stammen aus dem Dextinity Starter, siehe [LICENSE.dextinity-starter](LICENSE.dextinity-starter).
