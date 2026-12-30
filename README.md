# Kodiac

Selbst gehosteter Media Server für Filme, Serien und Anime, auf Basis von [Dextinity](https://github.com/vivid-planet/dextinity) und einem eigenen Media-Dienst in Rust. Bisher steht das Grundgerüst, Medien lassen sich noch nicht abspielen. Aufbau, Entscheidungen und nächste Schritte stehen im [Konzept](docs/konzept.md).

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

`npm run lint` prüft alle Pakete, `npm run test:ci` führt alle Tests aus.

## Deployment

Voraussetzungen auf dem Server:

- Docker mit Compose
- ein Reverse Proxy, der TLS übernimmt und zwei Hostnamen (Site und Admin) an `KODIAC_PORT` weiterleitet. Der `Host`-Header muss erhalten bleiben.
- für GPU-Transcoding der NVIDIA-Treiber und das [NVIDIA Container Toolkit](https://docs.nvidia.com/datacenter/cloud-native/container-toolkit/latest/install-guide.html)

**Kodiac noch nicht im Internet freigeben:** Die Site ist bisher ohne Login erreichbar.

1. In Zitadel eine Web-Anwendung mit Authentifizierungsmethode „Basic“ anlegen. Redirect URI ist `https://<Admin-Host>/oauth2/callback`, Post-Logout-URI `https://<Admin-Host>/oauth2/sign_out?rd=%2F`. In den Token-Einstellungen „User Info inside ID Token“ aktivieren und Refresh Tokens erlauben.
2. Den Ordner `docker/` auf den Server kopieren, dort `.env.example` als `.env` speichern und ausfüllen.
3. Mit `docker login ghcr.io` anmelden, solange die Images privat sind. Das Token braucht `read:packages`.
4. Kodiac starten:

```bash
docker compose up -d
```

Ob die GPU erkannt wurde, zeigt das Dashboard im Admin.

Update auf eine neue Version:

```bash
docker compose pull && docker compose up -d
```

Zu sichern sind die Volumes `kodiac_postgres` und `kodiac_uploads`.

## Release

Ein Tag wie `v0.1.0` auf `main` startet die CI und veröffentlicht danach die Images in der GitHub Container Registry.

## Lizenz

Teile des Codes stammen aus dem Dextinity Starter, siehe [LICENSE.dextinity-starter](LICENSE.dextinity-starter).
