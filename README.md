# Projektdokumentation - Entraik – Smart Energy Cockpit

## Projektübersicht & Zugänge

| Angabe | Inhalt |
|---|---|
| Projekttitel | Entraik – Smart Energy Cockpit |
| Verfasser/in | _[Name, Klasse ergänzen]_ |
| GitHub-Repository | https://github.com/rueeggnic/energyflow |
| Aktuelle App | https://energyflowdashboard.netlify.app/ |
| Getestete Version | _[Commit/Tag & Link nach Evaluation ergänzen]_ |
| Testzugänge | Nicht erforderlich |
| Figma / Referenz-Mockup | [Bildvorlage.png](./Bildvorlage.png) _(ggf. Figma-Link ergänzen)_ |
| Weitere Artefakte [Optional] | [Architektur & Datenmodell](./docs/architektur.md) · [Agenten-Regeln](./AGENTS.md) · [KI-Einsatz-Protokoll](./docs/ki-einsatz.md) |

> **Zugriff:** Das GitHub-Repository und die deployte Web-App unter https://energyflowdashboard.netlify.app/ sind öffentlich zugänglich. Geheimnisse (wie `MONGODB_URI`) sind nicht im Repository enthalten, sondern ausschliesslich als Netlify Environment Variables bzw. lokal in `.env` hinterlegt.

## Inhaltsverzeichnis

[Projektübersicht & Zugänge](#projektübersicht--zugänge)

1. [Ausgangslage](#1-ausgangslage)
2. [Lösungsidee](#2-lösungsidee)
3. [Vorgehen & Artefakte](#3-vorgehen--artefakte)
    1. [Understand & Define](#31-understand--define)
    2. [Sketch](#32-sketch)
    3. [Decide](#33-decide)
    4. [Prototype](#34-prototype)
    5. [Validate](#35-validate)
4. [Erweiterungen [Optional]](#4-erweiterungen-optional)
5. [Projektorganisation [Optional]](#5-projektorganisation-optional)
6. [KI-Deklaration](#6-ki-deklaration)
7. [Anhang [Optional]](#7-anhang-optional)

---

## 1. Ausgangslage

Eigenheimbesitzende und Interessierte an Photovoltaik-, Batteriespeicher- und E-Mobilitätslösungen stehen oft vor der Herausforderung, das Zusammenspiel aus Solarproduktion, Haushaltsverbrauch, Speichergrösse und Wallbox realistisch einzuschätzen. Abstrakte Datenblätter oder statische Tabellen machen Energieflüsse im Alltag kaum greifbar.

- **Problem:** Ohne interaktive Visualisierung bleibt unklar, wie sich Anlagenparameter (z. B. PV-Grösse in kWp oder Batteriespeicher in kWh) sowie typische Alltagsverbraucher (Kochen, Waschmaschine, E-Auto) unmittelbar auf Eigenverbrauch, Batterieladung und Netzbezug auswirken. Zudem lassen sich verschiedene Anlagen-Szenarien ohne Persistenz nicht systematisch speichern und vergleichen.
- **Ziele:**
  - Interaktive, unmittelbar verständliche Live-Simulation der Energieflüsse in einem Smart Home.
  - Durchgängiger End-to-End-Workflow: Anlagen-Szenario konfigurieren, live durchsimulieren, validieren, in MongoDB persistieren sowie später wieder laden, bearbeiten oder löschen.
- **Primäre Zielgruppe:** Eigenheimbesitzende, PV-Interessierte und Energieberatende, die verschiedene Anlagen- und Verbrauchs-Szenarien schnell durchspielen und festhalten möchten.
- **Weitere Stakeholder [Optional]:** Installierende und Vertriebs-/Beratungsteams (z. B. für Kundengespräche mit gespeicherten Beispiel-Szenarien).

---

## 2. Lösungsidee

**Entraik – Smart Energy Cockpit** bietet ein interaktives Web-Cockpit, das die Energieflüsse zwischen Photovoltaik, Hausverbrauch, Batteriespeicher, E-Auto-Wallbox und Stromnetz in Echtzeit visualisiert und mit einer MongoDB-basierten Szenarien-Verwaltung verbindet.

- **Kernfunktionalität (End-to-End-Workflow «Start» bis «erledigt»):**
  1. **Konfigurieren & Simulieren (`/` bzw. `/szenarien/neu`):** Über 3 farbcodierte Schieberegler (*Solarleistung PV* `0–20 kWp`, *Batteriespeicher* `0–20 kWh`, *Grundverbrauch Haushalt* `0–5 kW`) und 4 interaktive Verbraucher-Kacheln (*Licht* `0.3 kW` in saisonalen Dunkelstunden, *Kochen* `2.2 kW` getrennt für Mittag & Abend, *Waschmaschine* `1.8 kW` `13:00–15:00`, *E-Auto laden* `0–11 kW` mit konfigurierbarem 24h-Zeitfenster) werden der Live-Energiefluss sowie der **24-Stunden-Saisonvergleich** (Winter, Frühling, Sommer, Herbst für *Sonnig*, *Wechselhaft* und *Bewölkt*) sofort on-demand neu berechnet.
  2. **Validieren & Persistieren (MongoDB):** Nutzer vergeben einen Szenario-Namen, Standort, Status (`Entwurf`, `Gespeichert`, `Abgeschlossen`) und optional eine Notiz. Client- und Server-Validierung sowie Plausibilitätshinweise prüfen die Angaben, bevor das Szenario inkl. serverseitig berechneter Kennzahlen in MongoDB gespeichert wird.
  3. **Verwalten, Laden & Bearbeiten (`/szenarien` & `/szenarien/[id]/bearbeiten`):** Alle gespeicherten Szenarien werden aus MongoDB geladen, mit ihren wichtigsten Kennzahlen dargestellt und können direkt wieder ins Cockpit geladen, bearbeitet oder mit Bestätigung gelöscht werden.
- **Annahmen [Optional]:**
  - Eine grafische 5-Knoten-Darstellung um ein zentrales Haus-Symbol erhöht das Verständnis von Netzbezug, Einspeisung und Batterienutzung deutlich gegenüber reinen Zahlentabellen.
- **Abgrenzung [Optional]:**
  - Keine reale Hardware-/Wechselrichter-Anbindung (reiner Simulationsmodus).
  - Keine Benutzerauthentifizierung im Mindestumfang.
  - Die Live-PV-Leistungsberechnung berücksichtigt die aktuelle Globalstrahlung (`shortwave_radiation`) und Tageszeit (`is_day`) über Open-Meteo mit vereinfachter System-Performance-Ratio (`0.85`); detaillierte Anlagenparameter wie Dachneigung, Ausrichtung, Verschattung oder Modultemperatur sind bewusst abgegrenzt (bei API-Ausfall greift ein statischer Fallback-Faktor `0.22`).

---

## 3. Vorgehen & Artefakte

### 3.1 Understand & Define
- **Zielgruppenverständnis:** _[Eigene Problemraumanalyse, Recherche und (Proto-)Personas ergänzen]_
- **Wesentliche Erkenntnisse:**
  - Nutzer möchten Auswirkungen einzelner Grossverbraucher (insbesondere Wallbox mit `11.0 kW` und Kochen mit `2.2 kW`) unmittelbar sehen.
  - Klare Farbcodierung (Solar = Amber/Gelb, Batterie = Grün, Verbrauch/Wallbox = Blau, Netz = Grau/Rot) erleichtert die schnelle Orientierung.

### 3.2 Sketch
- **Variantenüberblick:** _[Eigene Skizzen-Varianten kurz ergänzen]_
- **Skizzen:** _[Bilder/Links zu eigenen Skizzen ergänzen]_

### 3.3 Decide
- **Gewählte Variante & Begründung:** Zweispaltiges Dashboard-Layout mit klarer Trennung von Konfiguration links (*Anlage & Wetter*) und direktem visuellem Feedback rechts (*Interaktives Energie-Cockpit* + *Verbraucher interaktiv steuern*), ergänzt um eine dedizierte MongoDB-Übersichtsseite (`/szenarien`) für den vollständigen CRUD-Workflow.
- **End-to-End-Ablauf:**
  1. Start auf `/` (Live-Cockpit) oder `/szenarien/neu`.
  2. Anlagenparameter über Schieberegler und Verbraucher-Buttons einstellen.
  3. Live-Auswirkung im Energiefluss-Diagramm prüfen (inkl. Autarkie & Plausibilitätshinweise).
  4. Szenario benennen, Status wählen und in MongoDB speichern (inkl. Toast-/Banner-Feedback).
  5. Gespeicherte Szenarien unter `/szenarien` einsehen, ins Cockpit laden (`/?szenario=<id>`), bearbeiten (`/szenarien/[id]/bearbeiten`) oder löschen.
- **Mockup:** Referenz-Vorlage siehe [Bildvorlage.png](./Bildvorlage.png) (sowie Link in der [Projektübersicht](#projektübersicht--zugänge)).

### 3.4 Prototype

#### 3.4.1. Entwurf (Design)
- **Informationsarchitektur:**
  - Globale Top-Navigation (`Entraik | Smart Home Energy`) mit direktem Wechsel zwischen **Cockpit** (`/`), **Szenarien** (`/szenarien`) und **+ Neues Szenario** (`/szenarien/neu`) sowie Status-Badges (`Simulationsmodus`, `Demo-Anlage · Zürich`).
  - Bearbeitungsroute `/szenarien/[id]/bearbeiten` für gespeicherte Datensätze sowie Fehlerseite (`+error.svelte`) für 404/503-Fälle.
- **User Interface Design:**
  - Ausgerichtet an [Bildvorlage.png](./Bildvorlage.png): Heller, ruhiger Hintergrund (`slate-50`), weisse abgerundete Karten mit einheitlichem Rahmen und Schatten (`rounded-2xl border-slate-200/80 shadow-xs`) sowie konsistente Farbcodierung für Energieflüsse (Amber = Solar, Emerald = Batterie, Blau = Verbrauch/Wallbox, Slate/Rose = Stromnetz).
  - **Klare Titel- & Card-Hierarchie:** Alle 5 Hauptabschnitte (*Anlage & Wetter*, *Interaktives Energie-Cockpit*, *Verbraucher interaktiv steuern*, *24-Stunden-Saisonvergleich*, *Szenario speichern*) stehen einheitlich als grössere `<h2>`-Überschrift (`18 px`, bold) ausserhalb über den Cards, während die internen Card-Titel als kleinere `<h3>`-Überschrift (`15 px`, semibold) eine ruhige, schnell erfassbare Struktur schaffen.
  - _[Aktuelle Screenshots des laufenden Prototyps nach Schritt 6 ergänzen]_
- **Designentscheidungen:**
  - **Sofortige Rückmeldung:** Jeder Regler- und Toggle-Klick aktualisiert das Diagramm ohne Seitenreload.
  - **Fehlerprävention & Transparenz:** Inline-Validierung mit Zeichenzählern, nicht-blockierende Plausibilitätshinweise (z. B. hoher Netzbezug), globale Navigations-Ladeanzeige, DB-Statuszeile sowie Inline-Löschbestätigung anstelle nativer Browser-Popups.

#### 3.4.2. Umsetzung (Technik)
- **Technologie-Stack:**
  - **Framework:** SvelteKit 3 (`@sveltejs/kit ^3.2`, Svelte 5 Runes-Mode, Vite 8, TypeScript) – verbindliche Vorgabe.
  - **Styling:** Tailwind CSS v4 (`@tailwindcss/vite`).
  - **Datenbank:** MongoDB Atlas (`mongodb` Node-Treiber v7, Collection `scenarios`).
  - **Deployment:** Netlify über `@sveltejs/adapter-netlify` (Node.js Serverless Functions, konfiguriert in [vite.config.ts](./vite.config.ts) und [netlify.toml](./netlify.toml)).
- **Tooling:** Node.js, npm, Git/GitHub, MongoDB Atlas, Netlify, `svelte-check` (TypeScript- & Svelte-Prüfung). Details zum KI-Einsatz siehe [Kapitel 6](#6-ki-deklaration).
- **Vorgehen bei der Implementierung:**
  - Schrittweise Umsetzung in 6 Phasen entlang des Plans (1. Grundgerüst & DB-Helper -> 2. Architektur & Datenmodell -> 3. Vertikaler Slice End-to-End -> 4. Validierungen, Toasts & Statusanzeigen -> 5. Dokumentation & Netlify-Deployment -> 6. UI-Feinschliff).
  - Jede Phase wurde zunächst geplant, geprüft, mit `npm run check` und `npm run build` verifiziert und anschliessend gegen MongoDB Atlas getestet. Die Aufgabenteilung mit dem KI-Agenten ist detailliert in [Kapitel 6](#6-ki-deklaration) dokumentiert.
- **Struktur & Komponenten** *(vollständiger Plan siehe [docs/architektur.md](./docs/architektur.md))*:
  - **Routen (`src/routes/`):**
    - [`+layout.svelte`](./src/routes/+layout.svelte) (Header + globaler Ladebalken) & [`+error.svelte`](./src/routes/+error.svelte)
    - [`/`](./src/routes/+page.svelte) + [`+page.server.ts`](./src/routes/+page.server.ts) (Live-Cockpit, `?szenario=<id>`, `?/save`)
    - [`/szenarien`](./src/routes/szenarien/+page.svelte) + [`+page.server.ts`](./src/routes/szenarien/+page.server.ts) (MongoDB-Übersicht, `?/delete`)
    - [`/szenarien/neu`](./src/routes/szenarien/neu/+page.svelte) + [`+page.server.ts`](./src/routes/szenarien/neu/+page.server.ts) (Erfassen, `?/create`)
    - [`/szenarien/[id]/bearbeiten`](./src/routes/szenarien/%5Bid%5D/bearbeiten/+page.svelte) + [`+page.server.ts`](./src/routes/szenarien/%5Bid%5D/bearbeiten/+page.server.ts) (Bearbeiten, `?/update`)
    - [`/api/health`](./src/routes/api/health/+server.ts) (JSON-Health-Check für MongoDB)
    - [`/api/weather`](./src/routes/api/weather/+server.ts) (Live-Wetter- & Globalstrahlungs-Endpunkt nach Koordinaten oder Ortsname)
    - [`/api/geocoding`](./src/routes/api/geocoding/+server.ts) (Standort- & PLZ-Suche für Autocomplete via Open-Meteo Geocoding)
  - **Wiederverwendbare Komponenten (`src/lib/components/`):** `AppHeader.svelte`, `WeatherCard.svelte`, `SystemSliders.svelte`, `EnergyFlowDiagram.svelte`, `ConsumerToggleCard.svelte`, `SeasonalEnergyCharts.svelte`, `ScenarioSavePanel.svelte`, `ScenarioWorkspace.svelte`, `ScenarioCard.svelte`, `FeedbackBanner.svelte`, `ToastNotification.svelte`.
  - **Domänenlogik (`src/lib/energy/`):** `types.ts`, `calculator.ts` (isomorphe Energiefluss- & strahlungsbasierte PV-Berechnung), `seasonalSimulation.ts` (On-Demand 24h-Saisonsimulation für 4 Jahreszeiten und 3 Wetter-Tagestypen im 15-Minuten-Raster inkl. Live-Snapshot-Extraktion), `validation.ts` (Client-/Server-Validierung & Plausibilitätshinweise).
- **Daten & Schnittstellen:**
  - Server-only MongoDB-Client mit Connection-Caching in [`src/lib/server/db.ts`](./src/lib/server/db.ts), CRUD-Repository in [`src/lib/server/scenarios.ts`](./src/lib/server/scenarios.ts) sowie Open-Meteo Wetter-/Geocoding-Service in [`src/lib/server/weather.ts`](./src/lib/server/weather.ts).
  - Typsichere Umgebungsvariablen gemäss SvelteKit-3-Standard in [`src/env.ts`](./src/env.ts) (`defineEnvVars` -> `$app/env/private`).
  - Bei jedem Speichern/Aktualisieren berechnet der Server `summary` über `calculateEnergyFlow()` neu (Single Source of Truth).
- **Lokales Setup & Entwicklung:**
  ```bash
  # 1. Abhängigkeiten installieren
  npm install

  # 2. Umgebungsvariablen anlegen (.env wird von Git ignoriert)
  cp .env.example .env
  # -> MONGODB_URI und optional MONGODB_DB_NAME in .env eintragen

  # 3. Entwicklungsserver starten
  npm run dev

  # 4. Typprüfung und Produktions-Build testen
  npm run check
  npm run build
  ```
- **Deployment:**
  - Live-URL siehe «Aktuelle App» in der [Projektübersicht](#projektübersicht--zugänge) (https://energyflowdashboard.netlify.app/).
  - Auf Netlify sind die Environment Variables `MONGODB_URI` und `MONGODB_DB_NAME` (z. B. `entraik_energyflow`) hinterlegt; in MongoDB Atlas ist der Netzwerkzugriff für Netlify Functions freigegeben. Der Verbindungsstatus lässt sich jederzeit über `/api/health` prüfen.
- **Besondere Entscheidungen:**
  - **Kapselung der PV-Ertragsberechnung:** Die PV-Leistungsberechnung wurde von Beginn an sauber in `estimateSolarOutputKw(pvKwp, weather)` bzw. `calculateSolarYieldFactor()` ([`calculator.ts`](./src/lib/energy/calculator.ts)) isoliert. Dadurch konnte der ursprüngliche statische Prototyp-Faktor (`0.22`) nahtlos durch ein strahlungsbasiertes Modell (`shortwave_radiation` / STC `1000 W/m²` × Performance Ratio `0.85`, nachts zwingend `0.0 kW`) ersetzt werden, ohne UI-Struktur oder Datenbankschema umzubauen.
  - **On-Demand-Saisonsimulation statt 5-Minuten-Hintergrund-Telemetrie:** Eine zwischenzeitlich umgesetzte 5-Minuten-Telemetrie-Aufzeichnung in MongoDB wurde bewusst zugunsten einer zustandslosen On-Demand-24h-Saisonsimulation ([`seasonalSimulation.ts`](./src/lib/energy/seasonalSimulation.ts)) zurückgebaut. Dadurch wächst die Datenbank nicht endlos, das System skaliert problemlos für viele Anlagen/Szenarien, und Nutzer können sofort zwischen allen vier Jahreszeiten und drei Wetter-Tagestypen vergleichen.
  - **Wiederverwendbarer `ScenarioWorkspace`:** Cockpit (`/`), Erfassen (`/szenarien/neu`) und Bearbeiten (`/szenarien/[id]/bearbeiten`) teilen sich eine gemeinsame Workspace-Komponente, um konsistentes Verhalten sicherzustellen.

### 3.5 Validate

> **Hinweis:** Dieser Abschnitt wird nach der durchgeführten Nutzerevaluation vollständig befüllt und mit anonymisierten Nachweisen verlinkt.

- **Getestete Version:** Separat deployt; Link und Commit/Tag siehe «Getestete Version» in der [Projektübersicht](#projektübersicht--zugänge).
- **Ziele der Prüfung:** _[z. B. Verständlichkeit des Energiefluss-Diagramms, Erfolgsquote beim Erfassen/Speichern/Bearbeiten eines Szenarios]_
- **Vorgehen:** _[moderiert/unmoderiert; remote/on-site]_
- **Stichprobe:** _[Profil & Anzahl Testpersonen]_
- **Aufgaben/Szenarien:** _[Ausformulierte Testaufgaben]_
- **Kennzahlen & Beobachtungen:** _[Erfolgsquote, Zeitbedarf, qualitative Findings]_
- **Nachweise:** _[Links auf anonymisierte Testprotokolle / Auswertungen]_
- **Zusammenfassung der Resultate:** _[Wichtigste Erkenntnisse in 2–4 Sätzen]_
- **Abgeleitete Verbesserungen:** _[Priorisierte Verbesserungen]_

---

## 4. Erweiterungen [Optional]

### 4.1 Software-Erweiterungen

#### 4.1.1 Live-Wetterdaten über Open-Meteo API
- **Beschreibung & Nutzen:** Das Smart Energy Cockpit ruft reale, aktuelle Wetterdaten (Temperatur, Wetterzustand nach WMO-Code, Bewölkungsgrad, Globalstrahlung in `W/m²`, Tages-/Nachtstatus und dynamisches Wetter-Icon inkl. Mond-Symbol bei klarer Nacht) über die kostenlose Open-Meteo API ab (Standard: Zürich, Schweiz).
- **Abgrenzung zum Mindestumfang:** Der verbindliche Mindestumfang erfordert lediglich statische Demo-Wetterwerte. Die serverseitige Anbindung einer externen REST-API inkl. 10-Minuten-Cache, Timeout-Absicherung, manuellem Refresh-Endpunkt (`/api/weather`) sowie automatischem Offline-Fallback geht darüber hinaus.
- **Umsetzung:**
  - Serverseitiger Weather-Service in [`src/lib/server/weather.ts`](./src/lib/server/weather.ts) (`getCurrentWeather`, `resolveCoordinates`, `mapWmoWeatherCode`, Caching & Fallback).
  - API-Endpunkt [`src/routes/api/weather/+server.ts`](./src/routes/api/weather/+server.ts) für koordinaten- oder ortsbasierte Aktualisierung aus der UI.
  - Einbindung in die Server-Loads von [`/`](./src/routes/+page.server.ts), [`/szenarien/neu`](./src/routes/szenarien/neu/+page.server.ts) und [`/szenarien/[id]/bearbeiten`](./src/routes/szenarien/%5Bid%5D/bearbeiten/+page.server.ts) sowie Darstellung mit dynamischen Wetter-Icons und `Live-Wetter`/`Fallback`-Badge in [`src/lib/components/WeatherCard.svelte`](./src/lib/components/WeatherCard.svelte).
- **Nachweise:** Relevante Codestellen siehe oben ([`weather.ts`](./src/lib/server/weather.ts), [`+server.ts`](./src/routes/api/weather/+server.ts), [`WeatherCard.svelte`](./src/lib/components/WeatherCard.svelte)); Live-Verifikation über `/api/weather` auf https://energyflowdashboard.netlify.app/api/weather. _(Screenshot der Live-Wetterkarte nach Deploy ergänzen.)_
- **Bezug zur Evaluation:** Nein.

#### 4.1.2 Dynamische Standortwahl (Geocoding & `localStorage`) und strahlungsbasierte PV-Berechnung
- **Beschreibung & Nutzen:** In der Karte *«Dein Standort»* können Nutzer direkt per Klick auf den Ortsnamen (mit dezentem Stift-Icon) beliebige Orte oder Postleitzahlen weltweit suchen und per Autocomplete-Vorschlagsliste auswählen. Nach der Auswahl werden sofort die lokalen Wetter- und Globalstrahlungsdaten (`shortwave_radiation_instant` / `shortwave_radiation`) abgerufen, die **Aktuelle Solarleistung** sowie der gesamte Energiefluss im Cockpit neu berechnet und der gewählte Standort im `localStorage` persistiert. Insbesondere wird nachts (`is_day === 0` bzw. `0 W/m²`) realistisch `0.0 kW` Solarleistung berechnet statt eines statischen Demo-Werts.
- **Abgrenzung zum Mindestumfang:** Der Mindestumfang sieht einen fixen Demo-Standort (`Zürich, Schweiz`) und einen statischen Solarfaktor vor. Interaktives Inline-Geocoding mit Autocomplete, Tastaturnavigation, clientseitiger `localStorage`-Persistenz, koordinatenbasiertem «Aktualisieren»-Button sowie physikalisch angenäherter Globalstrahlungs-Berechnung sind vollwertige Erweiterungen.
- **Umsetzung:**
  - Geocoding-Endpunkt [`src/routes/api/geocoding/+server.ts`](./src/routes/api/geocoding/+server.ts) und Suchfunktion `searchLocations()` in [`src/lib/server/weather.ts`](./src/lib/server/weather.ts) über die Open-Meteo Geocoding API (Ortsnamen & PLZ, Sprache `de`, bis zu 5 deduplizierte Vorschläge als `Stadt, Land` inkl. Region).
  - Strahlungsbasierte Ertragsberechnung `calculateSolarYieldFactor()` in [`src/lib/energy/calculator.ts`](./src/lib/energy/calculator.ts) (Referenz `STC = 1000 W/m²`, Performance Ratio `0.85`, nachts zwingend `0`; Fallback auf Bewölkung/Standardwert bei fehlenden Strahlungsdaten).
  - Interaktive Inline-Bearbeitung mit debounced Autocomplete, Tastatursteuerung (`↑`/`↓`/`Enter`/`Esc`), dezenter Fehleranzeige bei unbekanntem Ort (ohne bestehende Wetterdaten zu überschreiben) und Strahlungs-/Nachtanzeige in [`src/lib/components/WeatherCard.svelte`](./src/lib/components/WeatherCard.svelte).
  - `localStorage`-Persistenz (`entraik_selected_location`, Fallback `Zürich, Schweiz`), sofortiges Wetter-/PV-Update und koordinatenbasierter Refresh in [`src/lib/components/ScenarioWorkspace.svelte`](./src/lib/components/ScenarioWorkspace.svelte).
- **Nachweise:** Relevante Codestellen siehe [`api/geocoding/+server.ts`](./src/routes/api/geocoding/+server.ts), [`weather.ts`](./src/lib/server/weather.ts), [`calculator.ts`](./src/lib/energy/calculator.ts), [`WeatherCard.svelte`](./src/lib/components/WeatherCard.svelte) und [`ScenarioWorkspace.svelte`](./src/lib/components/ScenarioWorkspace.svelte); Live-Verifikation über `/api/geocoding?q=Bern` und `/api/weather?lat=...&lon=...`.
- **Bezug zur Evaluation:** Nein.

#### 4.1.3 On-Demand 24-Stunden-Saisonvergleich (4 Jahreszeiten & 3 Wetter-Tagestypen)
- **Beschreibung & Nutzen:** Unterhalb der Verbrauchersteuerung berechnet das Cockpit verzögerungsfrei vier repräsentative 24-Stunden-Verläufe (**Winter**, **Frühling**, **Sommer**, **Herbst**) im 15-Minuten-Raster und stellt sie in einem responsiven 2×2-Raster (mobil untereinander) mit Dual-Y-Achsen (`kW` links für Solar & Gesamtverbrauch, `kWh` rechts für den Batteriespeicher), Tages-KPIs (Solar/Tag, Verbrauch/Tag, Netzbezug, Netzeinspeisung, Autarkiegrad), interaktivem Hover-Tooltip und aktueller Live-Uhrzeit-Markierung (`Europe/Zurich`) dar.
- **Drei realitätsnahe Wetter-Tagestypen (`Sonnig` · `Wechselhaft` · `Bewölkt`):**
  - Über einen 3-Wege-Umschalter im Header der Saison-Card lässt sich das simulierte Tageswetter direkt wechseln – alle vier Saison-Diagramme und der Live-Energiefluss im Cockpit aktualisieren sich synchron:
    - **Sonnig (`sunny`):** Klare Clear-Sky-Glockenkurve (`100 %` des saisonalen Solarertrags).
    - **Wechselhaft (`partly_cloudy`):** Deterministische Wolkenzug-Modulation über den Tagesverlauf (~`61–62 %` Tagesertrag mit sichtbaren Wolkeneinbrüchen und Sonnenfenstern, sodass das Speicher-Puffern unmittelbar sichtbar wird).
    - **Bewölkt (`cloudy`):** Flachere Diffuslicht-Kurve (~`22 %` im Winter bei Hochnebel bzw. ~`26 %` in den übrigen Jahreszeiten).
  - **Stabile Vergleichsskala:** Die Y-Achse bleibt am sonnigen Peak-Potenzial verankert (`getSeasonalSunnyPeakKw()`), sodass beim Wechsel auf *Wechselhaft* oder *Bewölkt* nicht künstlich hineingezoomt wird und der Ertragsrückgang proportional sichtbar bleibt.
- **Zeitabhängige Tages-Verbraucherprofile & Cockpit-Synchronisation:**
  - *Licht* (`0.3 kW`) schaltet sich automatisch in den saisonalen Dunkelstunden ein, *Kochen* (`2.2 kW`) lässt sich getrennt für Mittag (`12:00–12:45`) und Abend (`18:00–19:00`) steuern, *Waschmaschine* (`1.8 kW`) läuft `13:00–15:00`, und das *E-Auto* bietet sowohl einen Leistungsregler (`0–11 kW`) als auch einen 24h-Zeitspannen-Dual-Slider (Default `18:00–21:00`).
  - Zwei vorgeschaltete Einschwing-Tage sorgen für realistische Start- und End-Ladestände um `00:00`/`24:00`. Der gewählte Saison- und Wetter-Stand zur aktuellen Schweizer Uhrzeit wird über `extractLiveEnergyFlowFromSeason()` direkt im oberen Energie-Cockpit angezeigt.
- **Abgrenzung & Architekturentscheidung:** Im Rahmen der iterativen Weiterentwicklung wurde eine frühere 5-Minuten-MongoDB-Telemetrie-Aufzeichnung bewusst zurückgebaut und durch diese zustandslose On-Demand-Simulation ersetzt. Dadurch entstehen keine unbegrenzt wachsenden Zeitreihen-Collections, MongoDB speichert schlank ausschliesslich die `scenarios`-Collection, und die Simulation skaliert ohne Zusatzlast auf beliebig viele Anlagen und Szenarien.
- **Umsetzung:** [`src/lib/energy/seasonalSimulation.ts`](./src/lib/energy/seasonalSimulation.ts), [`src/lib/components/SeasonalEnergyCharts.svelte`](./src/lib/components/SeasonalEnergyCharts.svelte), [`src/lib/components/ConsumerToggleCard.svelte`](./src/lib/components/ConsumerToggleCard.svelte), [`src/lib/components/EnergyFlowDiagram.svelte`](./src/lib/components/EnergyFlowDiagram.svelte) und [`src/lib/components/ScenarioWorkspace.svelte`](./src/lib/components/ScenarioWorkspace.svelte).
- **Bezug zur Evaluation:** Nein.

---

## 5. Projektorganisation [Optional]

- **Repository & Struktur:** Repository-Link siehe [Projektübersicht](#projektübersicht--zugänge).
  - `src/lib/energy/` – Isomorphe Typen, Berechnungs- und Validierungslogik
  - `src/lib/server/` – Server-only MongoDB-Verbindung, Szenarien-Repository & Open-Meteo Wetter-/Geocoding-Service
  - `src/lib/components/` – Wiederverwendbare Svelte-5-UI-Komponenten
  - `src/routes/` – SvelteKit-3-Seiten, Server Actions sowie `/api/health`, `/api/weather` und `/api/geocoding`
  - `docs/` – Architektur- und KI-Protokoll (`architektur.md`, `ki-einsatz.md`)
- **Commit-Praxis:** Sprechende, kleinschrittige Commits entlang der 6 Umsetzungsphasen (`chore:`, `docs:`, `feat:`) nach manueller Prüfung und lokalem Build-Check.

---

## 6. KI-Deklaration

In diesem Projekt wurde KI gezielt als Coding-Assistent im Rahmen eines strukturierten, phasenbasierten Arbeitsablaufs eingesetzt. Das fortlaufende Protokoll liegt im Repository unter [docs/ki-einsatz.md](./docs/ki-einsatz.md).

### 6.1 KI-Tools
- **Eingesetzte Tools:** Antigravity Coding-Agent (Gemini-basiert) in der lokalen Entwicklungsumgebung.
- **Zweck & Umfang:** Schrittweise Unterstützung bei Projekt-Scaffolding (SvelteKit 3 + Tailwind CSS v4), Ausarbeitung der Architektur- und Datenmodelldokumentation, Implementierung von Svelte-5-Komponenten, Form Actions, MongoDB-CRUD-Logik, Client-/Server-Validierungen, Fehler- und Statusanzeigen sowie Aufbereitung der Dokumentation (`README.md`, `AGENTS.md`, `docs/*`).
- **Eigene Leistung (Abgrenzung):** Eigenständige Produktidee («Entraik – Smart Energy Cockpit»), Bereitstellung der visuellen UI-Vorlage ([Bildvorlage.png](./Bildvorlage.png)), Vorgabe der Anforderungen und des 6-stufigen Arbeitsplans, inhaltliche Steuerung und Freigabe vor jedem Schritt, fachliche Kritik am vereinfachten Solar-Faktor (inkl. Korrekturvorgabe zur Einbindung der Globalstrahlung und Nacht-Berechnung `0.0 kW`), Architekturentscheidung zum Wechsel von 5-Minuten-Telemetrie auf den On-Demand-24h-Saisonvergleich mit drei Wetter-Tagestypen (*Sonnig*, *Wechselhaft*, *Bewölkt*), gestalterisches Review zur einheitlichen Card- und H2/H3-Hierarchie, Einrichtung von MongoDB Atlas (`cluster0`) inkl. `.env`, eigenständiges Testen aller Workflows, Git-Management/Pushes sowie Einrichtung des Netlify-Deployments.

### 6.2 Vorgehen mit KI
- **Arbeitsablauf & Aufgabenverteilung:** Strikte **Plan-first-Arbeitsweise** in 6 klar getrennten Schritten. Vor jeder grösseren Änderung erstellte der Agent einen kompakten Plan inkl. betroffener Dateien; die Umsetzung erfolgte erst nach expliziter Prüfung und Freigabe. Produktive Zugangsdaten, MongoDB-Atlas-Konfiguration, Git-Pushes und Netlify-Deployment blieben in eigener Hand.
- **Prompt-Vorgehen & Kontext:** Zu Beginn wurden Zielbild, Tech-Stack, Pflicht-Workflows, Phasenplan und die visuelle Referenz ([Bildvorlage.png](./Bildvorlage.png)) strukturiert vorgegeben. Im Verlauf wurden konkrete Rückmeldungen (z. B. fachliche Bewertung des Solar-Berechnungsmodells, Freigaben und Deployment-URL) präzise nachgesteuert.
- **Konfiguration & Werkzeuge:** Projektspezifische Leitplanken wurden im Repository verbindlich hinterlegt und laufend gepflegt:
  - [AGENTS.md](./AGENTS.md) (Architektur-, Sicherheits-, Sprach- und Prozessregeln)
  - [docs/architektur.md](./docs/architektur.md) (Routen, MongoDB-Schema, Berechnungslogik, Komponentenplan)
  - [docs/ki-einsatz.md](./docs/ki-einsatz.md) (fortlaufendes KI-Einsatzprotokoll je Schritt)
  - [VORLAGE_README.md](./VORLAGE_README.md) (vorgegebene Dokumentationsstruktur)
- **Prüfung & Überarbeitung:** Jede Ausbaustufe wurde automatisch über `npm run check` (`svelte-check`) und `npm run build` auf Typ- und Build-Fehler geprüft (u. a. wurden SvelteKit-3-Spezifika wie `src/env.ts` / `$app/env/private` und `#lib/*`-Imports direkt erkannt und korrigiert). Anschliessend erfolgte jeweils ein manueller End-to-End-Test im Browser gegen MongoDB Atlas sowie ein Review vor dem Git-Push.

### 6.3 Reflexion
- **Nutzen:** Die Kombination aus klarer `AGENTS.md`, Plan-first-Vorgehen und phasenweiser Umsetzung ermöglichte sehr schnelle Fortschritte bei sauberer Trennung von Domänenlogik, Server-Datenzugriff und UI-Komponenten. Besonders hilfreich war die schnelle Anpassung an neue SvelteKit-3-Konventionen (`defineEnvVars`, `vite.config.ts`-Adapter-Konfiguration, Svelte-5-Runes).
- **Grenzen & Risiken:** Ein KI-Agent neigt bei Domänenmodellen zu vereinfachten Annahmen (z. B. statischer Ertragsfaktor für PV-Leistung statt physikalischem Wettermodell) und kennt ohne Prüfung keine lokalen Secrets oder Cloud-Konfigurationen. Zudem können fehlende Dateien (wie beim versehentlichen Entfernen von `.env.example`) nur durch konsequente Checks (`git status`, lokale Tests) zuverlässig bemerkt werden.
- **Qualitätssicherung:** Durch feste Stopppunkte nach jedem Schritt, reproduzierbare Build-/Typechecks, serverseitige Neuberechnung sicherheitsrelevanter Kennzahlen und eigenes End-to-End-Testen liessen sich Qualität und Kontrolle über den Code durchgehend sicherstellen.

---

## 7. Anhang [Optional]

- **Quellen & verwendete Bibliotheken (Urheberrecht / Lizenzen):**
  - **SvelteKit (`@sveltejs/kit`), Svelte 5 (`svelte`), `@sveltejs/adapter-netlify`:** MIT-Lizenz – https://svelte.dev/
  - **Tailwind CSS (`tailwindcss`, `@tailwindcss/vite`):** MIT-Lizenz – https://tailwindcss.com/
  - **MongoDB Node.js Driver (`mongodb`):** Apache-2.0-Lizenz – https://www.mongodb.com/docs/drivers/node/
  - **Vite (`vite`):** MIT-Lizenz – https://vite.dev/
  - **Open-Meteo Weather & Geocoding API:** CC-BY 4.0 (nicht-kommerzielle Nutzung) – https://open-meteo.com/
  - **Icons & Haus-Illustration:** Eigene minimale Inline-SVGs im Projektcode (keine externen Icon-Pakete oder fremden Bilddateien ausser der eigenen Referenz `Bildvorlage.png`).
  - **Dokumentationsvorlage:** [VORLAGE_README.md](./VORLAGE_README.md) (Modul Prototyping, ZHAW).
