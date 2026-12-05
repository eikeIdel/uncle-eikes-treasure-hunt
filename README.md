# Unc' Eik's Treasure Hunt

Eine Web-App für Schnitzeljagden mit QR-Codes. Du legst Hinweise an und baust jeden aus Details zusammen: Texte, Fotos
im Skizzen-Stil und handgezeichnete Karten, so viele und in der Reihenfolge, wie du willst. Die Spielenden scannen mit dem Handy die QR-Codes an den Verstecken. Die App achtet auf die
richtige Reihenfolge und zeigt, welche Hinweise schon gefunden wurden.

Das vollständige Konzept steht in [`docs/konzept.md`](docs/konzept.md). Die ursprüngliche Testseite für den
Skizzen-Filter liegt in [`demo/skizzen-filter.html`](demo/skizzen-filter.html). Sie lässt sich direkt im Browser öffnen.

## So funktioniert es

**Für dich (Verwaltung unter `/admin`)**

1. Mit E-Mail und Passwort anmelden. Ein Konto anlegen geht nur über einen Einladungslink (siehe unten).
2. Schnitzeljagd anlegen und Hinweise hinzufügen.
3. Pro Hinweis mit **„+ Detail hinzufügen“** beliebig viele Details anlegen und per Griff ⠿ oder Pfeilen sortieren:
   - **Text** schreiben.
   - **Bild** aufnehmen, hochladen oder per Drag & Drop hineinziehen (auch direkt aus einem anderen Browserfenster;
     dann holt der Server das Bild ab, nur von öffentlichen Adressen). Mit dem Skizzen-Filter einstellen: Tusche, kolorierte Skizze, Bleistift
     oder Schatzkarte, dazu Regler für Entsättigung, Ink, Glätten, Helligkeit, Kontrast und Papier. Gedrückt halten
     zeigt das Original. Das Original wird mitgespeichert, damit du den Filter später neu einstellen kannst.
   - **Karte**: Ort auf OpenStreetMap suchen, Ausschnitt übernehmen, dann
     - automatisch skizzieren lassen (Straßen, Wege, Gebäude, Wasser, Grünflächen, Straßennamen in Handschrift), und/oder
     - von Hand abpausen: Stift, Pfeil, X fürs Ziel, Text (auf eine Straße tippen schlägt ihren Namen vor), Verschieben,
       Radierer (entfernt auch einzelne Details der Automatik), Rückgängig. „Vorlage einblenden“ schaltet die echte
       Karte im Hintergrund ein und aus.
4. Reihenfolge per Drag & Drop ändern, am Griff ⠿, auch per Touch.
5. Unter **QR-Codes** den Druckbogen drucken oder als PDF speichern. Einzelne Codes gibt es auch als PNG.
   - Der **Start-Code** öffnet Hinweis 1. Den gibst du den Spielenden.
   - Den Code für Hinweis *k* hängst du an den Ort, den Hinweis *k−1* beschreibt. Das steht auch auf jedem Kärtchen.

**Sprache:** Oben gibt es einen Umschalter Deutsch/Englisch. Ohne Auswahl richtet sich die App nach der
Browsersprache. Übersetzt wird die Oberfläche, deine Hinweistexte bleiben, wie du sie schreibst. Alle Texte stehen in
`src/i18n/de.ts` und `src/i18n/en.ts`.

**Für die Spielenden (Handy)**

- Start-Code scannen (Handy-Kamera oder der Knopf auf der Startseite). Der Hinweis öffnet sich.
- Unter jedem Hinweis gibt es **„QR-Code scannen“** für den nächsten Code. Über **„← Übersicht“** sieht man alle bisher
  gefundenen Hinweise.
- Wer einen Code zu früh scannt, liest: *„Du bist noch nicht soweit. Erfülle erst deinen anderen Quest.“* Das prüft der
  Server, deshalb lässt sich auch nicht über Links vorspicken.
- Am Ziel lädt die App ein, selbst ein Konto anzulegen und eine eigene Schatzsuche zu bauen. Der Knopf enthält den
  Einladungslink der Person, die die Jagd gebaut hat (wird bei Bedarf automatisch erzeugt).

**Registrierung nur mit Einladung:** Jedes Konto hat unter `/admin` („Leute einladen“) einen eigenen, dauerhaften
Einladungslink (`/register?invite=…`). Er gilt beliebig oft, bis man einen neuen erzeugt; dann ist der alte ungültig.
Ohne gültigen Link zeigt `/register` nur einen Hinweis. Gespeichert wird, wer wen eingeladen hat.
Wer sich registriert, setzt einen Haken für die Einwilligung und bekommt eine Mail mit
Bestätigungslink (24 Stunden gültig). Erst nach dem Klick auf „Konto aktivieren“ entsteht das Konto; Zeitpunkt der
Einwilligung und der Anlage werden gespeichert. Jedes Konto sieht nur seine eigenen Schnitzeljagden.

**Passwort vergessen:** Auf der Login-Seite führt „Passwort vergessen?“ zu `/admin/reset`. Gibt es ein Konto zur
Adresse, kommt eine Mail mit einem Link (1 Stunde gültig, nur einmal nutzbar). Danach sind alle bisherigen Anmeldungen
beendet. Die Seite antwortet immer gleich, damit sich nicht prüfen lässt, welche Adressen ein Konto haben.

**Konto löschen:** Unten im Verwaltungsbereich unter „Konto“. Nach Eingabe des Passworts werden das Konto, alle
seine Schnitzeljagden, Hinweise und Bilder endgültig gelöscht; der Einladungslink wird ungültig. Eingeladene Konten
bleiben bestehen. Hinweis: Das Konto aus `ADMIN_EMAIL`/`ADMIN_PASSWORD` legt die App beim nächsten Start wieder an,
solange diese Variablen gesetzt sind.

**Wichtig beim Umsortieren:** Jeder Hinweis, dessen Position sich ändert, bekommt einen neuen Code. Schon gedruckte
Codes dieser Hinweise funktionieren danach nicht mehr. So kann es keine Verwechslung geben. Die App zeigt dann
„QR-Codes neu drucken“ an.

## Technik

- Next.js 16 (App Router) und TypeScript, Tailwind CSS
- SQLite (`better-sqlite3`) mit Drizzle ORM. Die Tabellen werden beim ersten Zugriff automatisch angelegt, ältere
  Datenbanken beim Start automatisch umgestellt (z. B. Hinweise mit festen Feldern → Details).
- Mail-Versand per SMTP mit `nodemailer`
- Skizzen-Filter als WebGL-Shader im Browser (`src/lib/sketch.ts`). Der Ink-Effekt folgt glfx.js (MIT).
- Karten: Leaflet, OpenStreetMap-Kacheln, Nominatim (Suche), Overpass (Vektordaten), Rough.js, perfect-freehand
- QR: `qrcode` (Erzeugen) und `qr-scanner` (Scannen im Browser, braucht HTTPS)
- Schriften selbst gehostet in `public/fonts`: Patrick Hand, Caveat, Karla (SIL Open Font License)

## Lokal starten

```bash
npm install
cp .env.example .env.local   # Werte anpassen
npm run dev
```

Dann <http://localhost:3000/admin> öffnen und mit `ADMIN_EMAIL` / `ADMIN_PASSWORD` anmelden.
Die Daten landen in `./data` (Datenbank `treasure.db` und Ordner `uploads/`).

## Deployment mit Coolify (netcup)

1. In Coolify **New Resource → Application** wählen, das GitHub-Repo auswählen, als Build Pack **Dockerfile**.
2. **Port:** `3000`.
3. **Persistent Storage:** ein Volume mit Ziel `/data` anlegen. Dort liegen Datenbank und Bilder. Ohne Volume sind die
   Daten nach jedem Deployment weg.
4. **Umgebungsvariablen:**

   | Variable | Beispiel | Wozu |
   | --- | --- | --- |
   | `ADMIN_EMAIL` | `du@example.com` | erster Login, wird beim Start angelegt |
   | `ADMIN_PASSWORD` | langes Passwort | Passwort dafür; nachträgliches Ändern der Variable ändert ein bestehendes Konto nicht |
   | `PUBLIC_URL` | `https://schatz.example.com` | Adresse in den QR-Codes und Bestätigungs-Mails, **unbedingt setzen** |
   | `SMTP_URL` | `smtps://user:pass@smtp.example.com:465` | Mail-Versand für die Registrierung; ohne ist sie abgeschaltet |
   | `MAIL_FROM` | `Unc' Eik's Treasure Hunt <schatz@example.com>` | Absender der Bestätigungs-Mails |

5. Domain eintragen. Coolify holt das HTTPS-Zertifikat (Let's Encrypt). HTTPS ist Pflicht, sonst erlaubt das Handy
   keinen Kamerazugriff.
6. Deployen und `https://<deine-domain>/admin` öffnen.

**Backup:** Es reicht, das Volume `/data` zu sichern.

## Hinweise zu OpenStreetMap

- Die Karten-Skizzen beruhen auf OpenStreetMap-Daten (ODbL). Deshalb steht unten auf jeder Karte „© OpenStreetMap-Mitwirkende“.
- Google Maps ist bewusst nicht eingebaut, weil die Nutzungsbedingungen Abpausen und Umwandeln von Karteninhalten verbieten.
- Kacheln, Nominatim und Overpass sind öffentliche Dienste. Sie werden nur im Editor beim Anlegen einer Karte abgefragt.
  Spielende laden nur das fertige Bild. Ist Overpass gerade überlastet, kann man trotzdem abpausen und es später noch
  einmal versuchen.

## Prüfen

```bash
npm run lint
npm run build
```
