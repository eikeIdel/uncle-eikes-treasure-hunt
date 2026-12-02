# Konzept: Uncle Eikes Treasure Hunt (QR-Schnitzeljagd)

## Kontext
Neue Web-App von Grund auf. Pflegende legen Schnitzeljagden an. Jeder Hinweis besteht aus Text, einem Foto im Skizzen-Stil und optional einer Karten-Skizze, alles im handgezeichneten Look. Spielende scannen QR-Codes an den Orten mit dem Handy. Die App achtet auf die richtige Reihenfolge und zeigt bereits gefundene Hinweise an. Gehostet wird auf einem netcup-Server mit **Coolify**. Code und Konzept liegen in einem privaten GitHub-Repo, damit sie vom Büro und von zu Hause erreichbar sind. Das Repo legt der Nutzer an und nennt mir den Namen.

**Annahmen, weil die Fragen offen blieben (leicht änderbar):**
- Mehrere Schnitzeljagden, Login für Pflegende mit E-Mail und Passwort. Der erste Admin wird über Umgebungsvariablen angelegt.
- Karten-Skizzen: siehe Abschnitt „Karten-Skizzen“. Grundlage ist OpenStreetMap statt Google Maps.

## Technik
- **Next.js (App Router) + TypeScript** für Frontend und API in einer App. Für Coolify gibt es ein einziges Dockerfile.
- **SQLite + Drizzle ORM**. DB-Datei und Bilder liegen auf einem persistenten Coolify-Volume (`/data`).
- **QR scannen:** `qr-scanner` (nimiq), läuft im Handy-Browser über die Kamera (HTTPS nötig, macht Coolify per Let's Encrypt).
- **QR erzeugen:** `qrcode`, als PNG oder SVG für Download und Druck.
- **Reihenfolge per Drag & Drop:** `@dnd-kit/sortable`, funktioniert auch per Touch.
- **Handschrift-Schrift:** z. B. „Patrick Hand“ für den Text und „Caveat“ für Überschriften, selbst gehostet über `next/font`.
- **Skizzen-Filter:** im Browser per Canvas, ohne Server-Rechenlast (Details unten).
- **Auth:** Session-Cookie, Passwort-Hash mit `argon2` oder `bcrypt`.

## Datenmodell
- `users`: id, email, password_hash
- `hunts`: id, owner_id, title, created_at
- `hints`: id, hunt_id, position, token (zufällig, nanoid 16), text, photo_path, photo_original_path, filter_settings (JSON), map_path, is_last
- Das Original-Foto wird mitgespeichert, damit der Filter später neu eingestellt werden kann.

## Spiellogik und Tokens
- Jeder Hinweis hat einen geheimen Token. Seine URL lautet `/h/<token>`.
- **QR-Codes:** Der QR-Code für Hinweis 1 ist der Startcode zum Ausdrucken. Der QR-Code für Hinweis *k* (k ≥ 2) hängt an dem Ort, den Hinweis *k−1* beschreibt.
- **Ergänzung, die nötig ist:** Neben dem Start-QR braucht es einen **Druckbogen mit allen QR-Codes**, jeweils beschriftet mit „aufhängen an Ort von Hinweis k−1: <Textanfang>“. Sonst lassen sich die Orte nicht bestücken.
- **Umsortieren:** Die Positionen werden neu vergeben, und die Tokens aller verschobenen Hinweise werden **neu erzeugt**. Alte, schon gedruckte Codes werden dadurch ungültig, und es gibt keine Verwechslung. Die Übersicht zeigt danach an: „QR-Codes neu drucken“.
- **`is_last`:** Wird automatisch für den Hinweis an der letzten Position gesetzt (die Nutzer-Anforderung „als letzter markiert“). Er zeigt zusätzlich „Ziel erreicht!“.
- **Reihenfolge erzwingen, auch serverseitig:** Der Fortschritt der Spielenden liegt im `localStorage` (gefundene Tokens je Jagd). Beim Scan schickt der Client die gefundenen Tokens mit. Der Server gibt den Inhalt nur heraus, wenn Position 1 vorliegt oder der Token von Position k−1 dabei ist. Sonst antwortet er mit „Du bist noch nicht soweit. Erfülle erst deinen anderen Quest.“ So lässt sich auch nicht über die API vorspicken.

## Seiten

**Spielende (Handy-optimiert)**
- `/h/[token]`: Zeigt den Hinweis (Text, Skizzen-Foto, Karte), einen großen Button **„QR-Code scannen“** und einen Zurück-Pfeil zur Übersicht.
- `/play/[huntId]`: Übersicht der bereits gefundenen Hinweise. Jeder lässt sich antippen und ansehen.
- Scanner-Overlay: Kamera-Vorschau. Nach dem Scan geht es zur App-URL, Fremd-URLs werden abgelehnt.

**Pflegende**
- `/admin/login` und `/admin`: Liste der Jagden, neue Jagd anlegen.
- `/admin/hunts/[id]`: Übersicht der Hinweise als sortierbare Karten mit zweizeiliger Textvorschau (`line-clamp-2`), Vorschaubild, „Letzter“-Markierung und Button „Neuer Hinweis“.
- `/admin/hunts/[id]/hints/[hintId]`: Editor mit Text, Foto (Kamera oder Upload) und Skizzen-Filter mit Live-Vorschau sowie einer Karten-Skizze (Zeichenfläche oder Upload).
- `/admin/hunts/[id]/qr`: Start-QR und Druckbogen aller QR-Codes, mit Download (PNG/PDF) und Drucken (Print-CSS).

## Skizzen-Filter (WebGL, `lib/sketch.ts`)
Feedback des Nutzers: Der reine Bleistift-Filter reicht nicht. Gewünscht ist eine **Kombination aus „Ink“ und Entsättigung**, wie in der glfx.js-Demo.

Pipeline, als WebGL-Shader im Browser:
1. **Entsättigung:** regelbar von 0 bis 100 %. Bei 100 % ist das Bild schwarz-weiß, darunter bleiben blasse Farben wie bei einer kolorierten Skizze.
2. **Ink:** der Tinten-Effekt aus glfx.js (MIT-Lizenz), als eigener kleiner Shader nachgebaut statt als veraltete Abhängigkeit. Er dunkelt Kanten anhand der lokalen Helligkeitsunterschiede ab.
3. **Helligkeit/Kontrast:** hellt Flächen auf, damit es wie Papier wirkt und nicht wie ein Foto.
4. **Papier-Ton:** weiß, Pergament/Sepia oder kariert als Overlay.

Die Reihenfolge der Schritte (erst entsättigen, dann Ink, oder umgekehrt) wird in der Demo ausprobiert. Optional bleibt der Bleistift-Modus mit „Color Dodge“ als zweiter Stil wählbar.

Regler: **Entsättigung, Ink-Stärke, Helligkeit/Kontrast, Papier-Ton**, dazu der Stil-Umschalter Ink/Bleistift.

Gespeichert wird das gefilterte Ergebnis als JPEG/WebP. Die Einstellungen kommen als JSON in `filter_settings`.

## Karten-Skizzen (`components/MapSketch/…`)
Wunsch des Nutzers: Ort zuerst auf einer echten Karte suchen und dann in den Handschrift-Stil umwandeln, entweder vollautomatisch oder per Abpausen. Beim Abpausen sollen sich Straßennamen klein dazuschreiben lassen.

**Warum OpenStreetMap statt Google Maps:** Laut den Nutzungsbedingungen der Google Maps Platform dürfen Karteninhalte nicht abgepaust oder in eigene Karten umgewandelt werden. Bei OpenStreetMap (ODbL-Lizenz) ist genau das erlaubt, mit dem Vermerk „© OpenStreetMap-Mitwirkende“. Die Daten sind in Deutschland meist mindestens so detailliert wie bei Google.

**Schritt 1: Ort wählen.** Eine Leaflet-Karte mit OSM-Kacheln, dazu eine Adresssuche (Nominatim). Den Ausschnitt legt man per Zoom und Verschieben fest.

**Schritt 2a: Vollautomatisch.**
- Die Straßen, Wege, Gebäude, Gewässer und Grünflächen im gewählten Ausschnitt werden als Vektordaten über die Overpass API geladen.
- **Rough.js** zeichnet sie im Skizzen-Stil: wackelige Linien, Schraffur für Gebäude und Grün. Die Straßennamen kommen in Handschrift-Schrift entlang der Straße.
- Regler für Rauheit, Detailgrad (nur Hauptstraßen oder alles) und ob Gebäude angezeigt werden.
- Das Ziel wird per Tippen als „X“ markiert, optional mit einem Start-Pfeil.

**Schritt 2b: Abpausen.**
- Die OSM-Karte liegt blass als Vorlage im Hintergrund. Darüber zeichnet man mit Freihand-Stift (**perfect-freehand**) und hat dazu folgende Werkzeuge:
  - Stift für zwei Strichstärken
  - Pfeil
  - X für das Ziel
  - Radierer und Rückgängig
  - **Text-Werkzeug**: Tippen setzt einen kleinen Text in Handschrift-Schrift, der sich drehen und verschieben lässt
- **Straßennamen-Hilfe:** Tippt man im Text-Werkzeug auf eine Straße, wird ihr Name aus den OSM-Daten vorgeschlagen und muss nicht abgetippt werden.
- „Vorlage ausblenden“ zeigt, wie die fertige Skizze aussieht.

**Kombinierbar:** Die automatische Skizze kann als Startpunkt dienen. Danach lässt sie sich im Abpaus-Modus ergänzen und korrigieren, mit Text, Pfeilen und Weglassen von Details.

**Speichern:** Als SVG (bleibt editierbar, mit allen Ebenen als JSON) und als PNG für die Anzeige. Unten klein steht „© OpenStreetMap“.

**Betrieb:** Die öffentlichen OSM-Kacheln, Nominatim und Overpass reichen für die Nutzung im Editor, also für wenige Abrufe beim Anlegen eines Hinweises. Spielende laden nur das fertige PNG, nie die Live-Karte. Bei Bedarf lässt sich später ein Kachel-Anbieter mit Gratis-Kontingent (z. B. MapTiler) eintragen.

Neue Abhängigkeiten: `leaflet`, `roughjs`, `perfect-freehand`. Feld in `hints`: `map_data` (JSON der Ebenen) neben `map_path`.

## Projektstruktur (geplant)
- `docs/konzept.md`: Konzept, der erste Commit
- `src/app/...`: Seiten wie oben
- `src/app/api/...`: Routes für Hinweise, Upload, Umsortieren, Scan-Prüfung
- `src/db/schema.ts`, `src/db/index.ts`: Drizzle mit SQLite
- `src/lib/sketch.ts`, `src/lib/tokens.ts`, `src/lib/auth.ts`
- `src/components/QrScanner.tsx`, `SketchEditor.tsx`, `MapCanvas.tsx`, `SortableHintList.tsx`
- `Dockerfile` (Next.js standalone) und `README.md` mit Anleitung für das Coolify-Deployment (Volume `/data`, Env-Variablen)

## Umsetzungsschritte
0. **Filter-Demo vorab:** Eine kleine interaktive Testseite als Artifact. Dort lädt der Nutzer ein eigenes Foto hoch, kombiniert Ink und Entsättigung, probiert die Regler aus und sieht den Handschrift-Font auf Papier-Hintergrund. So lässt sich der Look abstimmen, bevor die App gebaut wird. Der Filter-Code wird danach in `src/lib/sketch.ts` übernommen. Eine zweite Demo zeigt die automatische Karten-Skizze für eine eingegebene Adresse.
1. Das Repo anhängen und `docs/konzept.md` aus diesem Plan schreiben, dann committen und pushen.
2. Next.js-Grundgerüst mit Schriften, Papier-Look (CSS) und Drizzle/SQLite aufsetzen.
3. Admin: Login, Jagden, Hinweis-Editor (ohne Filter), Bild-Upload.
4. Skizzen-Filter mit Reglern bauen.
4b. Karten-Skizze bauen: Ortswahl (Leaflet und Nominatim), Automatik-Modus (Overpass und Rough.js), Abpaus-Modus mit Text-Werkzeug und Straßennamen-Hilfe.
5. Übersicht mit Drag & Drop, Token-Neuvergabe und Markierung des letzten Hinweises.
6. Spielerseite: Hinweis-Ansicht, Scanner, Reihenfolge-Prüfung, Fortschrittsübersicht.
7. QR-Seite: Start-QR, Druckbogen, Download und Druck.
8. Dockerfile, README für Coolify, Push.

## Prüfung
- `npm run build` und `npm run lint` laufen fehlerfrei.
- Playwright-Durchlauf im Container mit Handy-Emulation:
  - Jagd mit drei Hinweisen anlegen und Hinweis 3 vor Hinweis 2 aufrufen. Erwartet wird die Meldung „Du bist noch nicht soweit…“.
  - Hinweise der Reihe nach aufrufen. Die Übersicht zeigt die gefundenen Hinweise.
  - Umsortieren. Die alten Tokens sind danach ungültig.
- Screenshots von Editor, Filter und Spielerseite zur Sichtprüfung.
- Den Kamera-Scan echt am Handy testen, nach dem Deployment auf Coolify unter HTTPS.
