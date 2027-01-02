# Kodiac: Konzept

Kodiac ist ein selbst gehosteter Media Server für Filme, Serien und Anime. Inhalte und Verwaltung basieren auf Dextinity, die Medienverarbeitung übernimmt ein eigener Dienst in Rust. Musik und Fotos sind nicht vorgesehen.

**Grundsatz:** Die eigene Kodiac-API und Performance stehen an erster Stelle. Site und eigene Apps nutzen immer direkt die Kodiac-API. Datenmodell und Streaming richten sich nicht nach Jellyfin.

## Projektstruktur

| Ordner    | Technik                             | Aufgabe                                                        |
| --------- | ----------------------------------- | -------------------------------------------------------------- |
| `api/`    | NestJS, GraphQL, MikroORM, Postgres | Bibliotheken, Metadaten, User, Rechte, Wiedergabestand, Seiten |
| `admin/`  | React, Dextinity Admin              | Mediathek verwalten, Site bauen                                |
| `site/`   | Next.js                             | Client zum Stöbern und Schauen, inklusive Player               |
| `media/`  | Rust (axum, tokio), ffmpeg          | Dateien scannen, analysieren, streamen, transcodieren          |
| `docker/` | Docker Compose                      | Deployment                                                     |

## Zusammenspiel von API und Media-Dienst

- **Die API besitzt die Datenbank.** Nur sie schreibt in Postgres und verwaltet das Schema. Beim Scan fragt sie den Media-Dienst über eine interne HTTP-API nach den Dateien und lässt nur neue und geänderte analysieren. Der Media-Dienst hat keine Datenbank, er speichert nur einen Cache mit Segmenten.
- **Videodaten laufen nie durch NestJS.** Der Reverse Proxy leitet `/media` direkt an den Media-Dienst.
- **Zugriff über Playback-Token.** Die API stellt ein Token für genau eine Datei und einen Wiedergabeweg aus. Es ist verschlüsselt, nicht nur signiert, weil es den Dateipfad enthält. Der Media-Dienst braucht deshalb weder Datenbank noch Rückfrage bei der API. Das Token gilt 10 Minuten, der Player erneuert es alle 3 Minuten. Ist es abgelaufen, z. B. weil das Gerät geschlafen hat, holt er ein neues und macht an derselben Stelle weiter.
- **Gemeinsamer Vertrag.** Der Media-Dienst erzeugt eine OpenAPI-Beschreibung, daraus entsteht der TypeScript-Client der API. Die CI prüft, ob beide zusammenpassen.
- **Pfade bleiben intern.** Clients sehen nur IDs, nie Dateipfade. Medienordner werden nur lesend eingebunden.

Ablauf beim Abspielen:

1. Der Client meldet der API, welche Container und Codecs das Gerät kann, samt Profil, Bittiefe, Auflösung und Tonkanälen.
2. Die API wählt den besten Wiedergabeweg. Dafür reicht die Analyse aus dem Scan, eine Anfrage an den Media-Dienst ist nicht nötig. Ab Schritt 7 prüft sie hier auch die Rechte.
3. Der Client bekommt eine URL mit Token und lädt das Video direkt vom Media-Dienst.
4. Der Client meldet den Wiedergabestand alle 10 Sekunden, bei Pause, beim Springen und beim Verlassen der Seite an die API. Ab 90 % gilt ein Titel als gesehen.

## Streaming und Transcoding

Wie schnell transcodiert wird, bestimmen ffmpeg und die Hardware, nicht die Programmiersprache. Rust hilft bei vielen gleichzeitigen Streams und einem niedrigen Speicherverbrauch. Am schnellsten ist es, gar nicht zu transcodieren. Deshalb gilt diese Reihenfolge:

1. **Direct Play:** Datei unverändert mit HTTP-Range-Requests ausliefern.
2. **Remux:** Nur den Container wechseln, z. B. MKV zu fMP4. Bild und Ton bleiben gleich.
3. **Nur Ton transcodieren:** Bild kopieren, Ton z. B. zu AAC wandeln.
4. **Voll transcodieren:** Mit der GPU, sonst mit der CPU. Das gibt es ab Schritt 4, bis dahin zeigt der Player, woran die Wiedergabe scheitert.

Diese Entscheidung und der Wiedergabestand liegen in eigenen Services der API, damit später auch der Jellyfin-Adapter sie nutzen kann.

Zielhardware ist eine NVIDIA RTX 3080 Laptop GPU:

- Transcodiert wird zu H.264 oder HEVC. AV1 kann die GPU nur decodieren, nicht encodieren.
- H.264 mit 10 Bit, verbreitet bei älteren Anime-Releases, kann die GPU nicht decodieren. Das übernimmt die CPU, die GPU encodiert.
- Andere GPUs (Quick Sync, VAAPI) werden zunächst nicht unterstützt, die Auswahl des Encoders bleibt aber austauschbar.

Weitere Regeln:

- Auslieferung als HLS mit fMP4-Segmenten. Beim Springen startet ffmpeg an der neuen Stelle neu.
- Ohne Transcoding des Bildes lässt sich nur an Keyframes schneiden. Der Media-Dienst liest deshalb zuerst die Keyframes und legt daraus alle Segmentgrenzen fest. So passen Playlist und Zeitstempel auch nach mehrfachem Springen zusammen.
- H.264-Videos mit Open GOP können nach dem Springen abbrechen, wenn der Browser per Software dekodiert. Dort verweisen Bilder auf frühere Bilder, die nach dem Sprung fehlen. Hardware-Decoder wie D3D11 stört das nicht. Falls es nötig wird, entfernt der Media-Dienst diese Verweise im ersten Segment nach einem Sprung.
- Kann das Gerät keinen Mehrkanalton, wird auf Stereo gemischt. Der Center-Kanal ist dabei lauter, damit Dialoge verständlich bleiben.
- ffmpeg läuft als eigener Prozess und wird beendet, sobald niemand mehr zuschaut.
- ffmpeg pausiert, wenn genug Puffer vorhanden ist. Anzahl der Prozesse und Größe des Caches sind begrenzt.
- Textuntertitel (SRT, ASS, MP4) liefert der Media-Dienst als WebVTT, und der Browser zeigt sie selbst an. So erzwingen sie kein Transcoding. Er lädt sie in Teilen von 5 Minuten. In MKV-Dateien sucht der Media-Dienst sie selbst, weil ffmpeg dafür fast die ganze Datei lesen würde.
- Offen: Bei ASS bleiben nur kursiv, fett, unterstrichen und die Position oben erhalten. Farben, Schriften und Schilder, wie bei Anime üblich, soll später der Client rendern.
- Offen: Untertitel aus Bildern (PGS von Blu-rays, VobSub von DVDs) zeigt der Player noch nicht. Ist eine solche Spur der Standard, nimmt die API einen Text in derselben Sprache.
- Offen: Untertitel in eigenen Dateien neben dem Film werden noch nicht erkannt.
- HDR wird für SDR-Geräte per Tone Mapping umgerechnet.

## Client

- Seiten kommen vorgerendert vom Server, Daten einzelner User werden getrennt geladen und nicht gemeinsam gecacht.
- Poster kommen passend skaliert als AVIF oder WebP über imgproxy, mit Platzhalter bis zum Laden.
- Lange Listen rendern nur sichtbare Einträge.
- Der Player-Code wird erst geladen, wenn er gebraucht wird. HLS spielt der Browser selbst ab, wenn er es kann, sonst hls.js.
- Bis zum Site-Builder zeigen Startseite, Filme, Serien und Anime einfache Übersichten der Bibliotheken.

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
- Die Site ist voreingestellt dunkel, damit die Poster im Mittelpunkt stehen. Mit dem Theme-Umschalter im Header wechseln Zuschauer zum hellen Theme. Der Admin behält die Farben und Rundungen von Dextinity, nur die Primärfarbe ist das Grün des hellen Logos (`#00D956`).
- „Erfolg“ ist in der Site Petrol, damit es sich vom Markengrün unterscheidet.
- Schriften: Outfit für Titel in der Site und die Namen auf den Bibliothekskarten im Admin, Plus Jakarta Sans für alles andere, JetBrains Mono für Codecs und Dateipfade. Sie werden mit ausgeliefert und nicht von Google geladen.
- Die Werte stehen in `site/src/styles/theme.scss` und `admin/src/theme.ts`.
- In der Site kommen Farben, Rundungen, Schatten und Schriftgrößen nur aus dem Theme. Ein weiteres Theme ändert dort nur die Grundwerte, alles andere leitet sich davon ab. Komponenten wissen nie, welches Theme aktiv ist, deshalb ist auch das Layout immer gleich. Der Player und die Angaben auf Postern bleiben in jedem Theme dunkel.
- Im hellen Theme haben die Media-Bar und die Seite eines Titels einen hellen Hintergrund in den Farben des Bilds. Das Bild läuft nur hinter Texten aus, damit es nicht milchig wirkt. Auch hinter dem Header und der Steuerung läuft es aus, damit sie auf dunklen Bildern lesbar sind. Gefüllte Buttons haben das Grün des hellen Logos. Grüne Texte und Icons sind dunkler (`#00753A`), weil sie sonst nicht lesbar sind. Das Logo von Kodiac hat dort dunkle Schrift.
- Die Site ist weich gerundet: Buttons und große Flächen am stärksten, Poster, Karten und Menüs etwas weniger.
- Logos von Titeln sind oft weiß, manche schwarz. Der Browser misst das beim Laden. Im hellen Theme macht er weiße Logos und weiße Wörter neben farbigen schwarz, im dunklen Theme schwarze Logos weiß. Alle anderen Logos bleiben im Original, auch farbige mit weißer oder schwarzer Kontur.
- Offen: Ein eigenes Logo im Header gibt es nur einmal, es muss also zu beiden Themes passen.

## Site-Builder

- Seiten entstehen im Admin über Seitenbaum und Blöcke. Eine eigene Stage gibt es nicht, der Anfang einer Seite ist einfach ihr erster Block, z. B. eine Media-Bar.
- Beim ersten Start wird eine Default-Site mit Startseite, Filmen, Serien und Anime angelegt.
- Erste Blöcke: Media-Bar, Titelreihe, Titel-Raster, Kategorien, Text. Davon fehlen noch die Kategorien.
- Die Media-Bar zeigt groß einen Titel der Mediathek und wechselt zwischen mehreren. Die Titel sind von Hand gewählt oder automatisch: zufällig, neu hinzugefügt oder am besten bewertet, voreingestellt ist zufällig, auf Wunsch nur aus einer Bibliothek oder einem Genre. Zufällige Titel wechseln täglich und sind für alle gleich, auf Wunsch wechseln sie bei jedem Aufruf. Der Block speichert nur die Auswahl, die Titel lädt die Site. Gelöschte und nicht abspielbare Titel fehlen deshalb von selbst.
- Die Titelreihe ist ein Block für alle Reihen. Sie zeigt Titel der Mediathek mit derselben Auswahl wie die Media-Bar, auf Wunsch mit großen Ziffern als Top 10, oder Weiterschauen, Meine Liste, Ähnliches zum zuletzt gesehenen Titel und Bald neue Folgen. Ohne eigene Überschrift zeigt die Site eine automatische, die zum Inhalt passt. Der Admin zeigt sie im leeren Feld. Reihen ohne Titel blendet die Site aus. Der Abstand darunter gehört deshalb zur Reihe und wird dort eingestellt, sonst bliebe er von einer leeren Reihe übrig.
- Das Titel-Raster zeigt alle Titel einer Auswahl, z. B. alle Filme, mit ihrer Anzahl. Eingrenzen lässt es sich nach Typ, Bibliothek und Genre, sortieren nach Name, Datum des Hinzufügens, Bewertung oder Jahr. Die ersten Titel kommen vorgerendert vom Server, weitere lädt der Browser beim Scrollen. Ein Titel aus mehreren Bibliotheken steht nur einmal darin, Titel ohne abspielbare Datei fehlen. Eine eigene Überschrift ist optional, eine automatische gibt es nicht, weil die Seite meist schon eine hat.
- Titelreihe, Titel-Raster, Übersichten und „Meine Liste“ verwenden dieselbe Karte mit Poster. Was sie zeigt, lässt sich in Titelreihe und Titel-Raster je Block einstellen: Bewertung, Genres beim Darüberfahren, Lesezeichen, Fortschritt, Name und Jahr. Die Voreinstellung richtet sich nach dem Zweck: Titelreihe, Startseite und „Meine Liste“ helfen beim Entscheiden und zeigen die Bewertung, aber kein Jahr. Titel-Raster und Übersichten helfen beim Finden und zeigen das Jahr, aber keine Bewertung, damit viele Poster ruhig wirken.
- Weiterschauen, Meine Liste und Ähnliches lädt erst der Browser, weil die Seiten für alle Zuschauer vorab erzeugt werden. Sie gehören bis zum Login dem Standard-User.
- Ein Klick auf eine Karte in Weiterschauen startet das Video. Bleibt die Maus darauf, öffnet sich eine größere Vorschau mit Abspielen, Lesezeichen, Zurücksetzen, Details und dem Stand. Zurücksetzen löscht den Stand und nimmt den Titel aus der Reihe, bis er wieder läuft. Fertig gesehene Folgen bleiben gesehen, damit ein Klick nicht den Stand einer ganzen Serie löscht. Am Handy führt ein eigener Knopf zu den Details. Der Fortschritt steht unter dem Bild, damit er keinen Titel verdeckt.
- Offen: In die Vorschau sollen später auch eine eigene Bewertung und der Trailer.
- Jeder User hat eine eigene Merkliste für Filme und Serien, „Meine Liste“. Die Datenbank speichert je User und Titel einen Eintrag. Wird der Titel gelöscht, verschwindet auch der Eintrag. Mehrere Listen und Favoriten gibt es nicht.
- Gemerkt wird mit einem Lesezeichen auf dem Poster, das beim Hover erscheint und gefüllt sichtbar bleibt, oder mit einem Knopf auf der Detailseite. Ohne Maus gibt es nur den Knopf, auf den Postern stehen dort nur die Lesezeichen gemerkter Titel, weil sie für Finger zu klein sind.
- „Meine Liste“ zeigt zuletzt Gemerktes zuerst, als Titelreihe und auf einer eigenen Seite unter `/watchlist`, zu der die Reihe verlinkt. Die Reihe lädt nach jedem Klick auf ein Lesezeichen neu und fährt beim ersten und letzten Titel weich auf und zu. Auf der eigenen Seite bleibt ein entfernter Titel bis zum nächsten Aufruf stehen, damit ein falscher Klick sich rückgängig machen lässt.
- Titelreihen fliegen beim Hinscrollen herein wie die Texte der Media-Bar, erst die Überschrift, dann eine Karte nach der anderen. Reihen, die erst der Browser lädt, halten bis dahin nur ihren Platz frei. Wer im Betriebssystem weniger Bewegung eingestellt hat, sieht keine Animation.
- „Filme“ und „Serien“ enthalten in der Auswahl keine Anime. Entscheidend ist der Typ der Bibliothek.
- Der Header einer neuen Installation enthält Logo, Menü, Suche, Theme-Umschalter und Sprachauswahl, liegt über dem Bild und bleibt beim Scrollen sichtbar.
- Die Startseite einer neuen Installation beginnt mit einer Media-Bar und allen Reihen. Vorhandene Seiten bleiben, wie sie sind. Sobald eine Seite eine Titelreihe oder ein Titel-Raster enthält, entfällt dort die Übersicht der Bibliotheken.
- Filmreihen als Sammlungen gibt es noch nicht, weil Kodiac die Zugehörigkeit von TMDB noch nicht speichert.
- Ein Badge haben nur wenige Titel, unabhängig von der Auswahl: „Neu hinzugefügt“ die neuesten, „Neue Folgen“ Serien mit Folgen, die später dazukamen, und „Top bewertet“ die besten.
- Der Header ist eine Liste von Blöcken und wird im Admin unter „Site“ zusammengestellt. Erlaubt sind Logo, Menü, Rich Text, Buttons, Linkliste, Sprachauswahl, Theme-Umschalter und Suche. Die Liste steht im Code, und zwar mit denselben Namen in API, Admin und Site. Es gibt einen Header für alle Seiten, nur der Player hat keinen. Ohne Blöcke zeigt die Site keinen Header.
- Das Menü hat keine eigenen Einstellungen. Es zeigt die Seiten aus dem Seitenbaum, neue erscheinen dort von selbst. Jede Seite kann ein Icon aus einer festen Auswahl von [Lucide](https://lucide.dev) haben, die im Code steht. Eigene Icons lassen sich nicht hochladen, weil feste Farben und andere Strichstärken nicht zu beiden Themes passen. Ohne eigenes Bild zeigt der Logo-Block das Logo von Kodiac.
- Die Sprachauswahl hat ebenfalls keine Einstellungen. Sie zeigt alle Sprachen der Site und bleibt beim Wechseln auf derselben Seite. Die Wahl steht nur in der URL und wird nicht gespeichert.
- Am Handy stehen Sprachauswahl und Theme-Umschalter im Menü, weil der Header sonst zweizeilig wird. Nur ohne Menü-Block bleiben sie im Header.
- Auch der Theme-Umschalter hat keine Einstellungen. Die Wahl speichert der Browser, weil alle Zuschauer dieselben vorab erzeugten Seiten bekommen. Die Einstellung des Geräts ändert nichts.
- Der Such-Block zeigt nur eine Lupe. Sie öffnet die Suche als Overlay über der Seite und nicht als eigene Seite, damit sie sofort da ist und man danach dort weitermacht, wo man war. Am Handy füllt sie den ganzen Bildschirm. „/“ und Strg+K öffnen sie ebenfalls. Ohne Eingabe zeigt sie die neuesten Titel. Weitere Treffer lädt sie beim Scrollen nach. Jeder Buchstabe sucht sofort in der API.
- Das Logo wird direkt im Block hochgeladen. Ein SVG wird nur umgewandelt ausgeliefert, weil es Skripte enthalten kann.
- Der Header kann über dem Bild liegen, mit dem eine Seite beginnt, also über einer Media-Bar. Auf allen anderen Seiten steht er auch dann darüber, damit er keinen Inhalt verdeckt.
- Auf Wunsch bleibt der Header beim Scrollen sichtbar. Am Anfang der Seite sieht er aus wie sonst auch. Auf den ersten 200px wird er gleichmäßig mit der Scrollposition niedriger und bekommt einen Hintergrund. Voreingestellt ist das aus.
- Blöcke, die im Header nicht nebeneinander passen, rutschen in die nächste Zeile.
- Der Footer ist genauso aufgebaut und wird an derselben Stelle zusammengestellt. Erlaubt sind Rich Text, Buttons, Linkliste und Abstand. Ein Abstand beginnt eine neue Zeile.
- Offen: Eigene Blöcke nur für Header und Footer kommen später dazu.
- Der Text der Media-Bar steht oben, in der Mitte oder unten, voreingestellt ist unten. Am Handy steht er immer unten, damit er das Bild nicht verdeckt.
- Die Media-Bar wird im Admin selbst auf eine Seite gesetzt. Kodiac ändert dafür keine vorhandene Seite. Die Übersicht der Bibliotheken steht weiterhin unter den Blöcken.
- Fest programmiert sind Detailseite, Player, Meine Liste, Suche und Einstellungen. Ihre Pfade sind im Seitenbaum gesperrt.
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

- Was sich im Betrieb ändern lässt, z. B. das Zugriffstoken für TMDB und der API-Key für MDBList, steht in der Datenbank und wird im Admin unter „Einstellungen“ gepflegt. In der `.env` steht nur, was Kodiac zum Starten braucht, z. B. ob der Blob Storage ein Ordner oder S3 ist.
- Zugangsdaten lassen sich im Admin setzen und entfernen, aber nicht auslesen. In der Datenbank und ihren Backups stehen sie im Klartext.

## Aufgaben

- Was regelmäßig im Hintergrund läuft, ist eine Aufgabe: Bibliotheken scannen, Bewertungen und die Anime-Liste aktualisieren und ungenutzte Bilder löschen. Zeitplan, letzter Lauf und Status stehen in der Datenbank, im Admin lassen sich Aufgaben starten und einstellen.
- Ein Lauf, der seine Arbeit nicht machen kann oder nichts zu tun hat, ist übersprungen und nicht erfolgreich, z. B. weil ein API-Key fehlt oder AniDB die Liste erst am nächsten Tag wieder erlaubt. Der Admin zeigt den Grund. Hat eine Aufgabe alles geprüft und nichts gefunden, ist sie erfolgreich.
- Jeder Lauf hat ein Protokoll, das der Admin anzeigt. Gespeichert werden je Aufgabe die letzten 100 Läufe mit bis zu 1000 Einträgen.
- Der Scan einer einzelnen Bibliothek wird als eigener Lauf der Aufgabe gespeichert. Die Mediathek zeigt seinen Fortschritt, verweist auf das Protokoll und kann ihn stoppen. Läuft er innerhalb der Aufgabe, macht diese mit der nächsten Bibliothek weiter. Der Fortschritt steht nur im Speicher der API.
- Beim Stoppen bricht eine Aufgabe nach dem aktuellen Schritt ab. Es gibt keine Transaktion: Erledigtes bleibt, den Rest macht der nächste Lauf.
- Zeitpläne gelten in der Zeitzone aus den Einstellungen, voreingestellt ist `Europe/Vienna`.
- War Kodiac zur geplanten Zeit aus, läuft die Aufgabe einmal beim nächsten Start.
- Neue regelmäßige Arbeiten werden als Aufgabe ergänzt, nicht mit eigenem Timer.

## Bibliotheken

- Eine Bibliothek hat einen Typ (Filme, Serien, Anime oder Gemischt) und einen oder mehrere Ordner. Der Typ bestimmt, wie die Dateinamen gelesen werden.
- Mehrere Bibliotheken können denselben Ordner verwenden. Jede hat dann ihre eigenen Titel mit eigenen Änderungen und Wiedergabeständen. Wo Titel aus mehreren Bibliotheken zusammen stehen, z. B. in der Media-Bar und ihrer Auswahl, gibt es jeden Film und jede Serie nur einmal: den Titel, der zuerst da war.
- In gemischten Bibliotheken ist eine Datei nur mit klarer Folgennummer eine Folge, z. B. `S01E02`, sonst ein Film. Die Site zeigt ihre Titel unter Filme und Serien.
- Wird der Typ geändert, ordnet der nächste Scan alle Dateien neu zu. Titel, die dabei Film oder Serie bleiben, behalten manuelle Änderungen und Wiedergabestände.
- Im Admin zeigt jede Bibliothek das Hintergrundbild ihres neuesten Titels. Man kann stattdessen einen Titel festlegen, dessen Bild bleibt.
- Die Titel einer Bibliothek gibt es als Tabelle und als Katalog mit derselben Suche und denselben Filtern. Die Tabelle hat Seiten, der Katalog lädt beim Scrollen nach. Sortiert wird nach dem Namen in der Sprache, die angezeigt wird, ohne Artikel am Anfang. Ein eigener Name unter „Sortieren als“ hat Vorrang und gilt für alle Sprachen.
- Eine Datei lässt sich von Hand einem Titel der Bibliothek zuordnen, bei Serien mit Staffel und Folge. Das gilt auch für Dateien, die der Scan nicht erkannt hat. Scans behalten diese Zuordnung, auch nach dem Umbenennen der Datei.
- Ein Titel lässt sich von Hand einem Eintrag von TMDB zuordnen, über den Namen, die ID oder den Link. Bei Anime schlägt auch AniDB Einträge vor, und jeder Vorschlag zeigt, woher er kommt. Aus einem Film kann so eine Folge einer Serie werden und umgekehrt, aber nur bei Titeln mit einer einzigen Datei, weil sonst jede Datei eine eigene Folge braucht. Die Zuordnung lässt sich zurücksetzen, dann erkennt ein Scan den Titel neu.
- Bei Titeln ohne Eintrag merkt sich Kodiac den Grund, z. B. dass TMDB den Namen nur aus einem anderen Jahr kennt.
- Die Suche findet Titel über den deutschen, englischen und originalen Namen und den Namen aus dem Pfad. Akzente, Satzzeichen sowie Groß- und Kleinschreibung sind egal. Die vereinfachten Namen sind dafür in der Datenbank gespeichert, weil die Suche sonst bei jeder Eingabe alle neu berechnen müsste. In der Site kommen zuerst Titel, die genau so heißen, dann solche, die so beginnen, und dann solche mit einem passenden Wort. Bei gleichem Rang entscheidet die Bewertung.
- Die Seite eines Titels ist für Filme und Serien gleich aufgebaut: Banner mit Poster und Eckdaten, darunter Tabs für Dateien oder Folgen und für Details. Die Laufzeit im Kopf kommt von TMDB, die genaue steht bei jeder Datei. Bei Folgen zählt die Länge der Datei, weil TMDB dort oft falsch liegt. TMDB gilt nur, wenn eine Datei mehrere Folgen enthält.
- Eine Datei kann mehrere Folgen enthalten, auch wenn ihr Name nur eine Nummer hat, z. B. wenn TMDB kurze Folgen einzeln zählt, die zu zweit ausgestrahlt wurden. Kodiac erkennt das zuerst an den Folgennamen im Dateinamen, auch bei anderer Schreibweise oder Tippfehlern, sonst an der Länge der Dateien und am Sendedatum. Passt das nicht eindeutig, gilt die Nummer. Folgennamen gelten auch über Staffeln hinweg, weil TMDB manche Folgen in eine andere Staffel einordnet. Zeigen sie, dass TMDB eine andere Reihenfolge hat, stehen Dateien ohne erkannten Namen hinter den bekannten Folgen, damit keine unter einer anderen verschwindet. Dasselbe gilt für Dateien mit dem Namen einer Folge, die schon eine andere Datei hat, weil dann einer der Dateinamen falsch ist. Bleibt in einer Staffel nur eine Datei und eine passende Lücke übrig, gehören sie zusammen. Admin und Site zeigen eine solche Datei als einen Eintrag, der Wiedergabestand gehört zur ersten Folge.
- Ein Film kann mehrere Fassungen haben, z. B. Kinofassung und Extended Edition. Er bleibt ein Titel, die Fassung gehört zur Datei. Kodiac liest sie aus dem Dateinamen, auch aus `{edition-…}`, und im Admin lässt sie sich ändern. Auf der Site wird sie vor dem Abspielen gewählt, und jede hat ihren eigenen Stand. Welche Datei einer Fassung läuft, entscheidet weiterhin das Gerät. Gesehen ist ein Film, sobald eine Fassung gesehen wurde.
- Dateien können durchgezählt sein, obwohl TMDB Staffeln hat, z. B. Folge 300 von Bleach. Kodiac zählt dann über die Staffeln von TMDB hinweg, auch wenn die Dateien in Ordnern für Staffeln liegen. Das gilt nur, wenn die Nummern nicht in die Staffeln von TMDB passen und entweder die letzte Datei genau am Ende einer Staffel liegt oder die Staffeln der Dateien bei denselben Folgen beginnen. Einmal umgerechnete Serien bleiben umgerechnet, damit bei laufenden Serien nichts hin und her springt. Sonst zählen die Dateien vielleicht anders, und eine falsche Folge ist schlimmer als eine unbekannte. Umgekehrt zählt TMDB manche Serien selbst durch, auch das rechnet Kodiac um. Ist dabei nicht sicher, ob die Dateien in jeder Staffel neu beginnen, bleibt die Folge unbekannt, z. B. wenn es nur „Season 2/One Piece - 009“ gibt.
- Nach dem Einordnen prüft Kodiac bei jeder Datei, ob TMDB die Folge kennt und ob sie ungefähr so lang ist. Passt das nicht, sucht Kodiac eine andere Reihenfolge, der die Dateien folgen. TMDB hat davon oft mehrere, z. B. für die internationale Fassung von Dragon Ball Z Kai mit neun zusätzlichen Folgen. Außerdem können doppelt so lange Folgen zwei Nummern haben, z. B. bei Pokémon. Eine Reihenfolge gilt nur, wenn sie genau so lang ist wie die Dateien und mehr von ihnen passen als vorher. Widersprechen sich mehrere, bleibt die bisherige, sonst gilt die häufigste und bei Gleichstand keine. Im Admin steht ihr Name beim Titel.
- Der Admin warnt bei einem Titel, wenn Dateien viel kürzer oder länger sind als ihr Film oder ihre Folge oder wenn TMDB die Folge nicht kennt, und kann nach solchen Titeln filtern. So fallen unvollständige Dateien und eine andere Zählweise auf. Unbekannte Specials zählen nicht, weil bei TMDB viele fehlen, und andere Fassungen eines Films dürfen länger sein. Admins können die Warnung ausblenden. Sie kommt wieder, wenn sich die Datei ändert oder aus einem anderen Grund nicht passt.
- Haben die Dateien mehr Staffeln als TMDB, teilt Kodiac die Staffeln von TMDB wie die Dateien, wenn diese vollständig sind, sonst an den längsten Sendepausen, z. B. bei Anime. Kennt TMDB die neueste Staffel noch nicht, bleibt die Aufteilung der anderen. Passen die Dateien nicht hinein, bleibt es bei der Aufteilung von TMDB. Staffeln und Folgen merken sich ihre Nummer bei TMDB, damit die Bilder stimmen.
- Jede Folge hat eine eigene Seite, die gleich aufgebaut ist, mit einem Szenenbild als Banner. Name und Beschreibung lassen sich dort ändern und bleiben wie bei Titeln beim Scan erhalten. Auch das Szenenbild lässt sich wählen oder hochladen. Poster gibt es pro Staffel, weil TMDB keine für einzelne Folgen hat. Ohne eigenes zeigt die Staffel das der Serie.
- Eine Serie zeigt ihre Staffeln als Poster wie im Katalog. Jede Staffel hat eine eigene Seite mit ihren Folgen, dort lässt sich auch das Poster ändern. Bei nur einer Staffel stehen die Folgen direkt bei der Serie.
- Der Admin zeigt, welche Folgen fehlen: im Katalog, bei der Serie und als Lücke in der Staffel. Dafür speichert Kodiac alle Folgen, die TMDB kennt, auch ohne Datei. Ganz fehlende Staffeln stehen blass dabei. Nicht als fehlend gelten Specials, weil die meisten sie nicht wollen, und Folgen, die noch nicht ausgestrahlt wurden. Die Site zeigt nur Folgen mit Datei.
- Für jede Datei lassen sich im Admin die Standardspuren für Ton und Untertitel festlegen und Spuren im Player ausblenden. Das steht nur in Kodiac, die Datei bleibt unverändert. Verschobene Dateien behalten diese Einstellungen. Ändern sich die Spuren einer Datei, verfallen sie.
- Scans laufen als Aufgabe regelmäßig und lassen sich im Admin starten. Der Scan einer Bibliothek startet auch die Scans der anderen, die denselben Ordner verwenden, damit umbenannte und gelöschte Dateien nirgends stehen bleiben.
- Titel ohne Dateien werden beim Scan entfernt. Fehlt einer der Ordner oder ist er leer, bricht der Scan ab und alle Titel bleiben, weil dann vermutlich ein Laufwerk nicht eingehängt ist.
- Verschobene Dateien behalten ihren Titel samt manuellen Änderungen und Wiedergabestand, solange Name und Jahr im Pfad gleich bleiben.

## Metadaten

- Quelle zum Start ist TMDB. Die Anbindung ist austauschbar, damit z. B. AniList für Anime dazukommen kann. Ohne Zugriffstoken verwendet Kodiac die Namen aus den Dateipfaden.
- Anime erkennt Kodiac über AniDB, weil dort jeder Anime mit Namen in vielen Sprachen und Schreibweisen steht, z. B. „Shingeki no Kyojin“, „Attack on Titan“ und „Ataque a los Titanes“. Staffeln, Bilder und Texte kommen weiter von TMDB. Die Zuordnung zwischen beiden liefert das Projekt [Anime-Lists](https://github.com/Anime-Lists/anime-lists). Das gilt nur für Bibliotheken vom Typ Anime. Was die Liste nicht kennt, sucht Kodiac direkt bei TMDB. Steht ein Name für mehrere Anime, entscheidet die Suche bei TMDB. Steht ein Jahr im Namen, gilt ein Treffer nur, wenn die Serie oder die Staffel bei TMDB aus diesem Jahr ist, mit höchstens einem Jahr Abweichung. Sonst würde eine Neuverfilmung zur alten Serie, z. B. „Cat’s Eye (2025)“. Passt das Jahr genau zu einer späteren Staffel und steht im Namen keine Staffel, ist diese gemeint, z. B. bei „My Hero Academia (2017) - 01“. Kennt TMDB die ID aus der Liste nicht mehr, sucht Kodiac nach dem Namen. Im Admin lässt sich AniDB ausschalten. Schon erkannte Anime bleiben dann, wie sie sind, nur für neue Dateien gelten die Namen und Nummern aus dem Pfad. Nach dem Einschalten prüft der nächste Scan auch sie.
- Die Namen stehen in der Datenbank, weil AniDB keine Suche anbietet. Der erste Scan lädt sie, danach eine Aufgabe einmal am Tag. Nach jeder Aktualisierung sucht der nächste Scan nicht erkannte Anime neu und ordnet alle Dateien neu ein, damit neue Staffeln von selbst richtig werden. Schon zugeordnete Titel behalten ihren Eintrag und ihre Dateien, auch wenn ein anderer Ordner denselben Namen und eine ID im Pfad hat. Zwei Titel mit demselben Eintrag werden nur dann einer, wenn ein Scan sie zugeordnet hat und am Titel nichts von Hand geändert ist. Wiedergabestände und Änderungen an Folgen ziehen mit den Dateien um. AniDB sperrt, wer die Liste öfter als einmal am Tag lädt, deshalb gilt diese Grenze auch nach einem Fehler und beim Start von Hand. Beide Listen werden nur geladen und nicht mitgeliefert, weil Anime-Lists keine Lizenz nennt.
- Kodiac vergleicht den Namen des Ordners und den der Dateien mit der Liste. Der aus den Dateien gilt, wenn nur er bekannt ist oder wenn er genauer ist, z. B. „Digimon Frontier“ im Ordner „Digimon“. AniDB führt jede Staffel als eigenen Anime. Kodiac legt sie zu einer Serie zusammen und rechnet die Nummern der Folgen auf die Staffel von TMDB um. Hat ein Anime, der bei TMDB eine spätere Staffel ist, im Ordner selbst mehrere Staffeln, ist die zweite der nächste Anime der Serie, z. B. bei „Bleach: Thousand-Year Blood War“. Das passiert erst beim Zuordnen und nur, wenn AniDB auf denselben Eintrag zeigt wie der Titel. Bei einem anderen Eintrag, von Hand gewählt oder über die ID im Pfad, bleiben die Nummern aus dem Dateinamen.
- Kodiac merkt sich bei jedem Titel, wie er erkannt wurde: über AniDB, über die Suche bei TMDB, über die ID im Pfad oder von Hand. Der Admin zeigt das und filtert danach.
- Genres sind eine feste Liste, unabhängig von der Sprache. Die Genres von TMDB werden ihr zugeordnet. Kombinierte wie „Sci-Fi & Fantasy“ bei Serien werden dabei zu zwei Genres.
- Texte, Genres und Jahr lassen sich im Admin ändern. Scans überschreiben geänderte Werte nicht, ein geleertes Feld kommt wieder von TMDB.
- Anime ist eine eigene Bibliothek, technisch aber wie Filme und Serien aufgebaut.
- Poster, Hintergrund- und Szenenbilder sowie Vorschaubilder und Titel-Logos werden im Blob Storage gespeichert: das Original und jede angezeigte Größe, die imgproxy daraus erzeugt. Beim ersten Anzeigen reicht die API das Bild sofort von TMDB durch und speichert es im Hintergrund, weil das Skalieren Sekunden dauert. Das lässt sich im Admin ausschalten. Auch das Logo des Headers liegt dort. Bilder, die nichts mehr verwendet, löscht eine Aufgabe, hochgeladene frühestens nach einem Tag, weil der Block dazu vielleicht noch nicht gespeichert ist. Bei ausgeschaltetem Speichern löscht sie alle außer den hochgeladenen. Jede neue Verwendung eines gespeicherten Bildes muss sie berücksichtigen. Browser laden Bilder nur von Kodiac.
- Poster und Hintergrundbild lassen sich im Admin aus den Vorschlägen von TMDB wählen. Angeboten werden Bilder ohne Text, auf Deutsch, Englisch und in der Originalsprache. Eigene Bilder lassen sich hochladen, sie liegen im selben Ordner. Wird ein Titel neu zugeordnet, verfällt die Auswahl, weil sie den alten Eintrag zeigt. Hochgeladene Bilder bleiben.
- Media-Bar und Detailseite zeigen statt des Namens das Logo des Titels. Es kommt von TMDB, pro Sprache eines. Fehlt es, gilt das der anderen Sprache nur, wenn der Titel dort gleich heißt. Schreibweise und Satzzeichen sind dabei egal. SVG-Logos lädt Kodiac als PNG, das TMDB unter demselben Namen anbietet. Im Admin lässt sich ein anderes wählen oder hochladen, wie bei Postern. Es gilt für die gewählte Sprache und für alle anderen, in denen der Titel gleich heißt und kein eigenes gewählt ist, damit man es bei vielen Sprachen nur einmal wählen muss. Ohne Logo zeigt die Site den Namen als Text, bei einem im Admin geänderten Namen auch, außer das Logo ist gewählt. In der Media-Bar lassen sich die Logos ausschalten.
- Karten im Querformat zeigen ein Vorschaubild, in dem der Titel steht, unabhängig vom Hintergrundbild, das ohne Text bleibt. Automatisch ist es das am besten bewertete Querformat-Bild von TMDB mit der Sprache der Site, weil TMDB nur Bildern mit Text eine Sprache gibt. Ob wirklich der Titel darin steht, prüft Kodiac nicht. Für andere Sprachen, eigene Auswahl und geänderte Namen gilt dasselbe wie beim Logo. Ohne Vorschaubild zeigt die Karte das Hintergrundbild mit dem Logo unten links, ohne Logo nur das Hintergrundbild.
- Manuell geänderte Felder und gewählte Bilder werden von späteren Scans nicht überschrieben.
- Offen: TMDB verlangt einen Hinweis und sein Logo in der Anwendung. Beides fehlt noch und soll an eine zentrale Stelle, an der später auch andere Anbieter stehen.
- Offen: TMDB erlaubt, Daten und Bilder höchstens 6 Monate zwischenzuspeichern. Gespeicherte Bilder werden noch nicht erneuert.

## Bewertungen

- Die Bewertung von TMDB kommt mit den Metadaten. Weitere liefert MDBList, wenn im Admin ein API-Key eingetragen ist: IMDb, Rotten Tomatoes (Kritiker und Publikum), Metacritic, Letterboxd, Trakt und MyAnimeList. Ohne Key gibt es nur die von TMDB. Der Anbieter ist austauschbar wie bei den Metadaten.
- MDBList statt OMDb: OMDb liefert seit Ende November 2026 offenbar kein Rotten Tomatoes mehr und hatte es bei Serien schon davor nicht. Außerdem nimmt MDBList viele Titel in einer Anfrage an und kennt MyAnimeList.
- Den kostenlosen Key gibt es nach der Anmeldung auf [mdblist.com](https://mdblist.com/preferences/#api) unter „Preferences“ im Bereich „API“. Er erlaubt 1000 Anfragen pro Tag. Kodiac fragt bis zu 100 Titel auf einmal ab. Offen ist, ob MDBList das als eine Anfrage zählt.
- Zugeordnet wird nur über die IMDb-ID von TMDB. Titel ohne IMDb-ID zeigen nur die Bewertung von TMDB. Wird ein Titel neu zugeordnet, werden seine Bewertungen gelöscht.
- Eine Aufgabe lädt die Bewertungen täglich in die Datenbank, neue Titel zuerst, dann die ältesten. Ist das Tageslimit erreicht, macht der nächste Lauf dort weiter. Site und Admin warten nie auf MDBList.
- MDBList erlaubt, Bewertungen privat bis zu 7 Tage zu speichern. Kodiac erneuert sie nach 6 Tagen. Nach 7 Tagen zeigt es sie nicht mehr an, und die Aufgabe löscht sie. Wird der Key entfernt, werden sie sofort gelöscht.
- Im Admin lässt sich wählen, welche Quelle die Hauptbewertung ist, voreingestellt ist IMDb. Fehlt sie bei einem Titel, gilt TMDB. Die API liefert die Hauptbewertung und alle Quellen fertig aus.
- Sortiert wird nach der Hauptbewertung, umgerechnet auf 10 Punkte. Fehlt sie oder ist sie abgelaufen, gilt auch hier TMDB. So passt die Reihenfolge zur angezeigten Zahl. Auch das Badge „Top bewertet“ richtet sich danach. Titel mit wenigen Stimmen zählen weniger, damit eine einzelne Höchstwertung nicht oben steht. Bei Quellen mit Kritikern genügen dafür weniger Stimmen.
- Die Media-Bar zeigt die Hauptbewertung mit dem Icon der Quelle und dem Anbieter, z. B. „über MDBList“.
- Die Detailseite zeigt alle Bewertungen mit Icon und Namen der Quelle und dem Hinweis „Daten über MDBList“. Die Icons sind für Kodiac gezeichnet, z. B. eine Tomate für Rotten Tomatoes. Die Logos der Quellen verwendet Kodiac nicht, weil z. B. Rotten Tomatoes sie nur auf Antrag freigibt.
- Kostenlos ist MDBList nur für die private Nutzung im eigenen Haushalt. Ist die Site öffentlich, verlangt MDBList einen bezahlten Zugang, und die Regeln der einzelnen Quellen sind zu prüfen.

## Login

- Login über Zitadel per OIDC. Rollen aus Zitadel bestimmen, wer Admin und wer User ist.
- In der Entwicklung läuft ein lokaler Test-Login, damit kein Zugriff auf Zitadel nötig ist.

## Starter: was bleibt, was fliegt

**Bleibt:** API, Admin, Site, Seitenbaum, Menüs, Block-Vorschau, Redirects, Dependencies-Modul, Blob Storage, imgproxy, Benutzerrechte, Healthcheck, Lint und Tests.

**Fliegt raus:** DAM, Accordion, Warnings-Modul, YouTube- und Vimeo-Videos, Jaeger, Valkey, DigitalOcean, Deploy-Preview, Greptile, `create-app`, die Lang-Repos, `@mui/x-data-grid-pro` sowie die mitgelieferten Workflows, Test-User und Zugriffsregeln.

Redirects und Dependencies-Modul bleiben, weil der Seitenbaum in Dextinity sie voraussetzt.

Es gibt kein DAM, weil eine eigene Verwaltung von Assets alles nur komplizierter macht. Bilder werden direkt dort hochgeladen, wo sie gebraucht werden, z. B. beim Logo des Headers oder beim Poster eines Titels. Im Seitenbaukasten gibt es deshalb keine eigenen Bilder, Videos und Datei-Downloads und kein Vorschaubild für Links. Der SEO-Block ist ein eigener, weil der von Dextinity ein Bild aus dem DAM voraussetzt. Die Tabellen des DAM bleiben leer in der Datenbank, weil spätere Migrationen von Dextinity sie ändern können.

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
- Update mit `docker compose pull` und `docker compose up -d`. Datenbank-Migrationen laufen beim Start der API. Sie werden nie rückgängig gemacht und haben deshalb kein `down`.
- Die GPU wird nur in den Media-Container durchgereicht. Auf dem Server sind dafür der NVIDIA-Treiber und das NVIDIA Container Toolkit nötig.
- Dauerhaft gespeichert und zu sichern sind Postgres und der Blob Storage. Der Transcoding-Cache darf jederzeit gelöscht werden.

## Reihenfolge

1. Starter übernehmen und aufräumen, Rust-Dienst als Grundgerüst, CI, Renovate, Docker Compose
2. Bibliotheken scannen und Metadaten laden
3. Direct Play, Remux und Umwandlung des Tons mit Player und Wiedergabestand
4. Transcoding des Bildes mit Hardware, Untertitel, HDR
5. Jellyfin-Adapter, zuerst nur für Swiftfin
6. Site-Builder mit eigenen Blöcken
7. Zitadel-Rollen und Bibliotheksrechte

Umgesetzt sind die Schritte 1 bis 3.

Der Jellyfin-Adapter liegt neben der Kodiac-API und nutzt dieselbe Logik und Datenbank. Das Video kommt direkt vom Media-Dienst. Nur Jellyfin-Apps nutzen ihn, und dort darf es etwas langsamer sein. Offen ist die Anmeldung, weil diese Apps kein Zitadel unterstützen.

Bis Schritt 7 ist Kodiac nicht für den Zugriff aus dem Internet gedacht: Die Site ist ohne Login erreichbar, Admins werden über ihre E-Mail-Adresse festgelegt, und die Benutzerliste im Admin zeigt nur die Test-User. Wiedergabestand und Merkliste gehören bis dahin einem festen Standard-User, alle Zuschauer teilen sie sich.
