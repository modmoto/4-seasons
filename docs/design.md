# 4 Seasons – Design

Gartenplaner: 2D-Planung, 3D-Begehung, Blüte pro Monat.

## Begriffe

| Begriff (UI/Code) | Bedeutung |
|---|---|
| Garden | ein Grundstück mit allen Objekten |
| Boundary / Plot | die Grundstücksgrenze |
| Item | ein Objekt: House, Building, Garage, Surface, Bed, Plant, Light, Object, NeighbourBuilding, Street |
| Species | Pflanzenart mit Blütemonaten |

## Funktionen

- Gib eine Adresse ein. Die App legt Grundstück, Gebäude, Nachbarn und Straßen an.
- Ziehe Ecken. Doppelklick auf eine Kante erzeugt eine Ecke. Rechtsklick (oder langes Drücken) entfernt sie.
- Es gibt drei Arten zu platzieren:
  - **Ground**: Bodenbelag als Fläche (Lawn, Gravel, Paving, Deck, Water …).
  - **Plants**: einzeln setzen oder als Bed eine Fläche füllen (Trees, Shrubs, Flowers, Ground covers …).
  - **Objects**: Chair, Table, Garden house, Fountain, Light …
- Schalte durch die Monate. Die Jahresleiste zeigt Lücken ohne Blüte.
- Laufe in 3D durch den Garten, bei Tag und Nacht.

## Datenquellen (ohne KI)

| Zweck | Quelle | Lizenz |
|---|---|---|
| Adresse → Koordinate | Nominatim | ODbL |
| Flurstück, Gebäude, Straßen | LGL BW, ALKIS (WFS) | dl-de/by-2-0 |
| Luftbild | LGL BW, DOP20 (WMS) | dl-de/by-2-0 |

- Die Daten decken nur Baden-Württemberg ab. Außerhalb startet der Garten als Rechteck.
- Nutze keine Google-Maps-Screenshots. Google verbietet das Nachzeichnen.

## Technik

- ASP.NET + Blazor WebAssembly, hexagonal, MongoDB, Login über IdentityServer.
- `Domain`: Geometrie, Garden, Species, Monatsbild.
- 2D: SVG (`wwwroot/js/garden-plan.js`). 3D: Three.js (`wwwroot/js/garden-3d.js`, Bibliothek in `wwwroot/lib/three`).
- 3D-Licht (`wwwroot/js/garden-3d-light.js`): eigener Himmel mit Wolken und fernen Hügeln als Umgebungslicht,
  Nachmittagssonne aus Südwest mit weichen Schatten, eigene Umgebungsverdeckung, Glühen heller Stellen (Bloom),
  ACES-Tone-Mapping und leichte Farbkorrektur, ohne Zusatzbibliothek. Gezeichnet wird nur, wenn sich das Bild ändert.
- 3D-Oberflächen (`wwwroot/js/garden-3d-surfaces.js`): CC0-Fotos aus `wwwroot/textures`, eingefärbt auf die Farbe aus
  dem Katalog. Ohne Bild bleibt die einfache Farbe.
- 3D-Pflanzen (`garden-3d-plants.js`): im Code gewachsen. Kronen aus Zweigen, die beim Laden aus CC0-Blattfotos
  gezeichnet werden; Blattform je Art fest (aus Name und Farbe), innen dunkler als außen. Fertige Baum-Modelle sind zu
  schwer für den Browser und zeigen weder Monat noch Blütenfarbe.
- 3D-Rasen (`garden-3d-grass.js`): einzelne Halme auf dem Rasen, höher in der Blumenwiese; keine unter Belägen,
  Beeten, Gebäuden und festen Objekten. Ringsum stehen Bäume in Gruppen, damit der Garten nicht auf leerer Ebene steht.
- 3D-Wind: Blätter und Halme wiegen sich (`garden-3d-wind.js`), höchstens 30 Bilder je Sekunde, nur bei sichtbarer
  Ansicht, nicht bei `prefers-reduced-motion`. Gegen die Sonne scheinen Blätter durch. Ein langsames Gerät rendert mit
  weniger Pixeln.
- 3D-Möbel: glTF (CC0) für Klappstuhl, Klapptisch, Regentonne (`garden-3d-models.js`). Bank, Liege, Sonnenschirm,
  Kugelgrill und Pool sind aus Teilen gebaut (`garden-3d-things.js`). Fehlt ein Modell oder Foto, bleibt der Grundkörper.
- 3D-Gebäude (`garden-3d-house.js`): Sockel, Dach mit Überstand, Traufe, Dachrinne und Fallrohr, Fenster mit Rahmen und
  Sims, Haustür mit Lampe zum Garten, Garagentor zur Straße. Nachts leuchten die meisten Fenster.
- .NET hält das Modell. JavaScript zeichnet und meldet Änderungen.
- Koordinaten: Meter ab einem Ursprung pro Garden, x = Ost, y = Nord.
- Mit Login gehören Gärten einem User. Gartendaten liegen nur in der Datenbank, nie im Repo.
- Sync-Prozess: aktualisiert monatlich Nachbargebäude und Straßen.
- Zugang haben nur Premium-User (`premium-four-seasons`) und Admins (`admin-four-seasons`). Die Rollen vergibt der Identity Provider.
- Login ist an. Jeder User sieht nur die eigenen Gärten und kann mehrere anlegen. `AUTH_OPEN=true` schaltet ihn ab (nur lokal nutzen).
- Oberfläche: grünes Garten-Design. Plan mit Tool-Fenster rechts (Tools, Palette, Properties, Layers).
- **Zaun**: eine Art je Garten (Holz, Bretter, Kreuzmuster, Metall) oder kein Zaun. Varianten speichern sie mit.
- **Tore**: Metalltor, Flügeltor, Lattentür, Holztür und Tür mit Fenster sind Objekte, offen oder zu. Nah an der Grenze rasten sie ein, der Zaun lässt dort eine Lücke.
- **Am Haus**: Balkon, Veranda, Überhang und Wintergarten sind gezeichnete Flächen mit Unterkante und Höhe.
- **Ideen** (`/ideas`, auch am Handy): Fotos von Dingen, die gefallen, mit Notiz. Das Original bleibt unverkleinert; die KI bekommt eine Kopie ohne Aufnahmeort. Die KI ordnet sie über MCP zu (oder der User von Hand), dann lassen sie sich im Planer setzen.
- **Fenster und Türen**: Ohne eigene Angaben hat ein Haus Fensterreihen und eine Tür zum Garten. Die erste Änderung speichert alle Öffnungen am Haus. Arten: Fenster, Tür, Schiebetür, Glasfront. Nachbarhäuser sind nicht editierbar, das Garagentor bleibt automatisch.
- **Gelände**: Hügel und Senken sind runde Stellen mit Durchmesser und Höhe. Die Höhen rechnet die Domain, die 3D-Ansicht legt Boden und Dinge darauf.
- **Kalender unten**: erst Blüte, dann Aufgaben, je ein Schalter, beide an.
- **Gruppen**: Shift-Klick oder Shift-Rahmen wählt mehrere Dinge. Gruppierte Dinge verschiebt der User zusammen.
- **Varianten**: Der User speichert den Plan unter einem Namen. Eine Variante ist das „Vorher“. Laden ersetzt den Plan.
- Der Standardboden auf dem Grundstück ist Rasen. Er ist nicht wählbar.
- Sträucher und Stauden gibt es als Kreis oder als Freiform-Fläche.
- **KI-Assistent**: MCP-Server unter `/mcp` (`Adapters.Mcp`). Anmeldung per OAuth beim Identity Provider. Claude und ChatGPT registrieren sich dort selbst (`/connect/register`) und erhalten den gemeinsamen Client `four-seasons-ai`, niemand tippt eine Client ID; eigener Scope `four-seasons-mcp`; das Token gilt nur für `/mcp`. Was die KI anlegt, ist ein Vorschlag. Offen: andere KI-Apps (Client ID Metadata Documents), Fotos je Pflanze.
- **Impressum und Datenschutz**: `/imprint` und `/privacy`, unten auf jeder Seite verlinkt, ohne Anmeldung lesbar. Die Anschrift kommt aus den Variablen `OPERATOR_…` (Gruppe `operator`), weil das Repo öffentlich ist.
- **Angemeldet bleiben**: Ohne „Stay signed in“ enthält das ID-Token `session_only`. Die App speichert die Anmeldung dann in `sessionStorage`, sie endet mit dem Tab.
- **Pflegekalender**: Jede Species bringt Aufgaben mit (`Domain/Care`), der User ändert sie je Pflanze. Abo als iCal unter `/calendar/<token>.ics`, für alle Gärten des Users, ohne Adresse. Google ignoriert laut Nutzerberichten Erinnerungen aus Abos.
- **Erkennung** ohne KI: Farbe, Vegetationsindex (Infrarot-Luftbild CIR) und Rauigkeit ergeben Bodenbeläge und Bäume (`Domain/Detection`). Läuft beim Anlegen und auf Knopfdruck. Nur ein Vorschlag.
- **Mein Standort** füllt das Adressfeld aus dem Standort des Geräts. Der User prüft die Hausnummer und legt den Garten an.
- **Pflanzen von Mauk Gartenwelt**: `Adapters.Mauk` liest das Pflanzenlexikon (Stauden, Zwiebel- und Knollenpflanzen, Beet- und Balkonpflanzen, Kletterpflanzen, Kräuter, Gräser, Rosen, Laub- und Nadelgehölze, Obst, Heide, Farne; rund 4.000 Seiten). Das Lesen hat eine Version: Ändert sich die Leselogik, holt der nächste Lauf alle Pflanzen neu. Die Palette zeigt nur Mauk-Pflanzen, gefiltert nach Art (Blumen, Zwiebelblumen, Bodendecker, Kräuter, Gräser, Kletterpflanzen, Sträucher, Bäume, Nadelbäume); die handgebauten Arten bleiben nur für alte Gärten und die Bodenerkennung. Der Hangfire-Job `sync-plants` läuft jede Nacht um 03:00 UTC (Admin: „Jetzt synchronisieren“). Neue Pflanzen holt er sofort, bekannte nach sieben Tagen erneut. Ein Lauf geht alles durch; der erste dauert bei einer halben Sekunde Pause je Seite über eine Stunde. Eine Pflanze, die Mauk entfernt, bleibt im Katalog (Gärten verweisen auf sie), wird aber nicht mehr angeboten. Die Daten liegen in MongoDB (`plants`); `Species.Import` macht sie in API und App bekannt. Je Pflanze: Bild (direkt von Mauk, nicht kopiert), Standort, Wasser, Wuchs, Blüte, Pflanzzeit, Boden, Link zu Mauk und Suchlink zu Hornbach.
- Die Oberfläche ist deutsch.
- Zielgerät ist der Desktop, höchstens ein Tablet. Das Handy ist egal.

- **Pflanzen stöbern**: Im Pflanzenmenü gibt es Suche und Chips (Favoriten, Blüht jetzt, Pflegeleicht, Sonne). „Erweiterte Suche“ öffnet eine Vollbildseite mit Filtern für Höhe, Standort, Pflege, Farbe und Blütezeit. Mehrere Monate wählt man per Ziehen oder Umschalt-Klick; die Pflanze muss dann in allen gewählten Monaten blühen. Ein Klick auf eine Pflanze zeigt die Karte, mit Pfeilen (auch Pfeiltasten) blättert man durch die Treffer. Favoriten (`Garden.Favorites`) stehen oben und sind je Garten gespeichert. Die Filterlogik liegt in `Domain/Plants/PlantFilter`. Verworfen: Wisch-Modus („Inspiration“); das Blättern in der Detailansicht ersetzt ihn.

## Offene Punkte

- Preise und Angebote: Das Mauk-Lexikon zeigt keine Preise, der Online-Shop verkauft nur Zwiebeln und Saatgut. Eine zweite Quelle mit Preisen ist offen (Pflanzen-Kölle liefert sie auf der Produktseite).
- Hornbach hat einen Bot-Schutz. Wir greifen dort nichts ab und verlinken nur die Suche. Eine Erlaubnis oder ein Datenfeed von Hornbach würde das ändern.
- Nutzungsbedingungen von Mauk zum automatischen Abruf prüfen.
- Pflegekalender-Vorgaben gibt es nur für die handgebauten Arten; für Mauk-Pflanzen fehlen sie (Vorgaben nach Art wären ein Weg).
- Gruppieren nach Gattung (eine Kachel je Gattung, dann Sorte wählen) fehlt noch.

- Gärten mit anderen Usern teilen.
- Adress-Autocomplete (zurückgestellt).
- Gelände (DGM1) und echte Gebäudehöhen (LoD2) fehlen. 3D ist flach, Höhen sind Schätzwerte.
- Eigene Species anlegen.
- Fotos pro Pflanze.
- Platzhalter-Icons ersetzen.
- 3D-Optik: Gartenhaus, Gewächshaus, Trampolin, Schaukel und Brunnen sind noch Grundkörper.
- 3D-Flüssigkeit auf echtem Tablet prüfen.
