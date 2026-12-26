# KI-Einsatz-Protokoll – Entraik Smart Energy Cockpit

> Dieses Dokument protokolliert fortlaufend den KI-Einsatz im Projekt. Es dient als Grundlage für **Kapitel 6 (KI-Deklaration)** in `README.md` (gemäss `VORLAGE_README.md`).

---

## 6.1 KI-Tools (Überblick)

- **Eingesetzte Tools:** Antigravity Coding-Agent (Gemini-basiert) in der lokalen Entwicklungsumgebung.
- **Zweck & Umfang:** Schrittweise Unterstützung bei Projektsetup, Architektur- und Datenmodellplanung, SvelteKit-Komponentenentwicklung, MongoDB-Anbindung, Validierungen, Dokumentation und UI-Feinschliff.
- **Eigene Leistung (Abgrenzung):** Produktidee («Entraik – Smart Energy Cockpit»), UI-Vorlage (`Bildvorlage.png`), Anforderungsdefinition, Phasenplan, fachliche Prüfung jedes Schrittes (Plan-Freigabe), Tests, MongoDB-Konfiguration/Deployment und finale Überarbeitung der Projektdokumentation.

---

## 6.2 Vorgehen mit KI (Konfiguration & Arbeitsweise)

- **Arbeitsablauf:** Strikte Plan-first-Arbeitsweise in 6 definierten Schritten. Vor jeder Code-Änderung legt der Agent einen Plan vor; Umsetzung erfolgt erst nach expliziter Freigabe.
- **Konfiguration & Kontextdateien:**
  - `AGENTS.md` (Projektregeln, Tech-Stack, Architektur- und UX-Leitplanken)
  - `VORLAGE_README.md` (vorgegebene Struktur für die Projektdokumentation)
  - `Bildvorlage.png` (visuelle Referenz für das Smart Energy Cockpit)
- **Prüfung & Überarbeitung:** Nach jedem Schritt werden Build/Typecheck (`npm run check`, `npm run build`), Funktionalität sowie Git-Commits gezielt geprüft.

---

## 6.3 Laufendes Entscheidungs- & Einsatzprotokoll

### Schritt 1 – Projektgrundgerüst, MongoDB-Setup & Doku-Dateien (2026-12-01)
- **Anlass / Ziel:** Initialisierung des SvelteKit-Grundgerüsts mit Tailwind CSS und TypeScript, Vorbereitung des serverseitigen MongoDB-Helpers, Einrichtung von Git (`https://github.com/rueeggnic/energyflow`), Anlage von `AGENTS.md` und `docs/ki-einsatz.md`.
- **KI-Unterstützung:** Erstellung des Plans, Scaffolding-Konfiguration, Schreiben von `src/lib/server/db.ts`, `src/routes/api/health/+server.ts`, `.env.example`, `AGENTS.md` und `docs/ki-einsatz.md`.
- **Eigene Steuerung / Prüfung:** Bereitstellung von `Bildvorlage.png` im Workspace, Bestätigung von Schritt 1 sowie Vorgabe des Ziel-Repositories (`https://github.com/rueeggnic/energyflow`).
- **Besondere Entscheidungen:**
  - Server-only MongoDB-Client unter `src/lib/server/db.ts` mit Connection-Caching für Dev-Mode und Serverless-Deployments (z. B. Netlify).
  - Typsichere Umgebungsvariablen über SvelteKit 3 `src/env.ts` (`defineEnvVars` -> `$app/env/private`).
  - TypeScript + Tailwind CSS gewählt für typsichere Energiefluss-Berechnungen und saubere spätere Anpassung an `Bildvorlage.png`.
  - Trennung von `.env.example` (versioniert) und `.env` (in `.gitignore`, nicht versioniert).

### Schritt 2 – Informationsarchitektur, Datenmodell & Komponentenplan (2026-12-01)
- **Anlass / Ziel:** Verbindliche Definition von Routen, MongoDB-Dokumentstruktur (`scenarios`), isomorpher Energiefluss-Berechnungslogik und wiederverwendbarer Svelte-Komponenten vor der Umsetzung des vertikalen Durchstichs.
- **KI-Unterstützung:** Ausarbeitung von `docs/architektur.md` (Routenmatrix, TypeScript-Datenmodell, Berechnungsformeln abgestimmt auf `Bildvorlage.png`, Komponentenplan) sowie Aktualisierung von `AGENTS.md` und `docs/ki-einsatz.md`.
- **Eigene Steuerung / Prüfung:** Freigabe von Schritt 1, Commit & Push auf GitHub, Auftrag zur Ausarbeitung von Schritt 2 vor der Implementierung.
- **Besondere Entscheidungen:**
  - Isomorphe Berechnungslogik (`src/lib/energy/calculator.ts`): Client berechnet live, Server berechnet `summary` beim Speichern verbindlich neu (Single Source of Truth).
  - Berechnungsfaktor `0.22` (Bewölkt · 17°C in Zürich) und Batterie-Start-SoC `64%` reproduzieren exakt die Ausgangswerte aus `Bildvorlage.png` (`10 kWp -> 2.2 kW`, `1.2 kW Verbrauch`, `1.0 kW` Batterieladung, `0.0 kW` Ausgeglichen).
  - Wiederverwendbarer `ScenarioWorkspace` für `/`, `/szenarien/neu` und `/szenarien/[id]/bearbeiten`, um Code-Duplikation zu vermeiden.

### Schritt 3 – Vertikaler Slice (Hauptworkflow End-to-End mit MongoDB) (2026-12-01)
- **Anlass / Ziel:** Vollständiger funktionaler Durchstich von der Live-Simulation im Cockpit über das Speichern, Laden, Bearbeiten und Löschen von Szenarien in MongoDB.
- **KI-Unterstützung:** Implementierung der Domänenlogik (`src/lib/energy/types.ts`, `calculator.ts`, `validation.ts`), des MongoDB-CRUD-Repositories (`src/lib/server/scenarios.ts`), aller 9 wiederverwendbaren Svelte-5-Komponenten (`src/lib/components/*`) sowie der Routen `/`, `/szenarien`, `/szenarien/neu` und `/szenarien/[id]/bearbeiten`.
- **Eigene Steuerung / Prüfung:** Abnahme von Schritt 2, Commit & Push auf GitHub sowie fachlicher Hinweis, dass der statische Solar-Faktor nur eine Prototyp-Vereinfachung ist und langfristig durch ein wetterbasiertes Berechnungsmodell ersetzt werden muss.
- **Besondere Entscheidungen:**
  - Kapselung der PV-Ertragsschätzung in `estimateSolarOutputKw(pvKwp, weather)` inkl. `WeatherProfile`-Schnittstelle als klarer Erweiterungspunkt für ein künftiges wetterbasiertes Berechnungsmodell.
  - Serverseitige Neuberechnung von `summary` bei jedem Create/Update in `src/lib/server/scenarios.ts`.
  - Verwendung von `{#key ...}` beim Laden/Wechseln von Szenarien, damit Svelte-5-State beim Wechsel zwischen Szenarien und Demo-Ansicht sauber zurückgesetzt wird.

### Schritt 4 – Validierungen, Fehlermeldungen & Statusanzeigen (2026-12-01)
- **Anlass / Ziel:** Erhöhung der Robustheit und Nutzerführung durch konsistente Client-/Server-Validierung, Plausibilitätshinweise, Toast-Meldungen, Ladeindikatoren und Fehlerseite.
- **KI-Unterstützung:** Ausbau von `src/lib/energy/validation.ts` (`validateScenarioInput`, `getConfigurationWarnings`), Erstellung von `ToastNotification.svelte` und `src/routes/+error.svelte`, Inline-Validierung in `ScenarioSavePanel.svelte`, Inline-Löschbestätigung in `ScenarioCard.svelte` sowie globaler Navigations-Ladebalken und DB-Statuszeile auf `/szenarien`.
- **Eigene Steuerung / Prüfung:** Test und Bestätigung des vertikalen Durchstichs aus Schritt 3 gegen MongoDB Atlas (`cluster0`), Freigabe von Schritt 4 und Weiterleitung zu Schritt 5.
- **Besondere Entscheidungen:**
  - Gemeinsame isomorphe Validierungsfunktion für Client und Server (`validateScenarioInput`) verhindert abweichende Fehlerlogik.
  - Ersetzen des nativen Browser-`confirm()` durch eine Inline-Bestätigung mit Lade-Spinner für konsistente UX.

### Schritt 5 – Dokumentation (`README.md`) & Deployment-Check (2026-12-01)
- **Anlass / Ziel:** Erstellung der vollständigen Projektdokumentation in `README.md` exakt gemäss `VORLAGE_README.md` (inkl. Kapitel 6 KI-Deklaration) sowie Absicherung der Netlify-Deployment-Konfiguration.
- **KI-Unterstützung:** Installation und Einbindung von `@sveltejs/adapter-netlify` (`7.1.0`) in `vite.config.ts`, Anlage von `netlify.toml`, Wiederherstellung der versehentlich gelöschten `.env.example`, Verfassen von `README.md` sowie Aktualisierung von `AGENTS.md` und `docs/ki-einsatz.md`.
- **Eigene Steuerung / Prüfung:** Eigenständiges Deployment der App auf Netlify (`https://energyflowdashboard.netlify.app/`) und Freigabe von Schritt 5.
- **Besondere Entscheidungen:**
  - Expliziter Wechsel von `@sveltejs/adapter-auto` zu `@sveltejs/adapter-netlify` (`edge: false`) für reproduzierbare Node.js Serverless Functions mit `mongodb`-Treiber.
  - Wiederherstellung von `.env.example`, während `.env` über `.gitignore` strikt aus Git ausgeschlossen bleibt.

### Schritt 6 – Live-Wetter-API (Open-Meteo) & UI-Feinschliff (2026-12-01)
- **Anlass / Ziel:** Integration einer echten, API-Key-freien Wetter-API zur Übernahme des aktuellen Wetters (bei bewusstem Beibehalten der bisherigen PV-Berechnung für späteren Ausbau) sowie visueller Feinschliff eng an `Bildvorlage.png`.
- **KI-Unterstützung:** Erstellung von `src/lib/server/weather.ts` (Open-Meteo Forecast + Geocoding, WMO-Mapping auf Deutsch, 10-Min-Cache, Fallback) und `src/routes/api/weather/+server.ts`, Anbindung in alle Cockpit-Routen, farbcodierte Custom-Slider in `src/routes/layout.css` / `SystemSliders.svelte`, dynamische Wetter-Icons in `WeatherCard.svelte`, Feinschliff an `EnergyFlowDiagram.svelte` & `ConsumerToggleCard.svelte` sowie Dokumentation als Software-Erweiterung 4.1.1 in `README.md`.
- **Eigene Steuerung / Prüfung:** Vorgabe für Schritt 6 (Live-Wetter-API jetzt integrieren, PV-Leistungsberechnung explizit für später zurückstellen) und Freigabe des Plans.
- **Besondere Entscheidungen:**
  - Wahl von Open-Meteo (CC-BY 4.0, kein API-Key nötig -> direkt lauffähig auf Netlify ohne zusätzliche Secrets).
  - Striktes Beibehalten von `solarYieldFactor = 0.22` gemäss User-Vorgabe, während reale Wettermetadaten (`temperatureC`, `conditionLabel`, `cloudCoverPercent`, `weatherCode`) bereits im `WeatherProfile` vorliegen.

### Erweiterung – Persistente Live-Telemetrie, 5-Minuten-Aggregation & Verlaufs-Chart (2026-12-21)
- **Anlass / Ziel:** Erweiterung des Live-Cockpits um dauerhafte MongoDB-Persistenz eingehender Messwerte (`energy_samples_raw`), atomare 5-Minuten-Aggregation (`energy_buckets_5m`), deduplizierten Heartbeat/Fallback-Collector sowie einen historischen Dual-Y-Achsen-Zeitreihen-Chart (`kW` links, `kWh` rechts).
- **KI-Unterstützung:** Ausarbeitung des Plans, Erstellung von `src/lib/energy/telemetry.ts`, `src/lib/server/telemetry.ts`, `src/lib/server/telemetryCollector.ts`, `src/hooks.server.ts`, den drei API-Endpunkten unter `src/routes/api/telemetry/*`, der Chart-Komponente `src/lib/components/EnergyHistoryChart.svelte`, Live-Sync-Integration in `ScenarioWorkspace.svelte` sowie Ergänzung der Dokumentation (`README.md`, `docs/architektur.md`, `docs/ki-einsatz.md`).
- **Eigene Steuerung / Prüfung:** Anforderungsdefinition (Schema, Endpunkte, Dual-Y-Achsen-Chart, Zeitzonentrennung UTC vs. `Europe/Zurich`) sowie Plan-Freigabe vor der Umsetzung.
- **Besondere Entscheidungen:**
  - Zero-dependency Umsetzung: typsichere Schema-Validierung analog zu `validation.ts` und eigene responsive Dual-Axis-SVG-Chart-Komponente (flackerfreier In-Place-Refresh, Lücken-Erkennung, präziser Hover-Tooltip).
  - Atomares Aggregation-Pipeline-Upsert in `energy_buckets_5m` verhindert Race-Conditions bei parallelen Pushes; serverseitige 50-Sekunden-Heartbeat-Deduplizierung verhindert Duplikate bei mehreren offenen Browser-Tabs.
  - Automatische Deaktivierung des In-Process-Fallback-Collectors auf Serverless-Laufzeiten (Netlify), während der deduplizierte UI-Heartbeat überall konsistent funktioniert.

### Erweiterung – Hintergrund-Zeitlauf, Live-State & Bestätigungs-Reset (2026-12-21)
- **Anlass / Ziel:** Sicherstellen, dass die Zeiterfassung inkl. Wetter- und Batterie-Fortschreibung auch ohne geöffnete Seite weiterläuft, Verbraucheränderungen nahtlos weitergeführt werden und Änderungen an PV-Leistung oder Standort erst nach expliziter Bestätigung einen Daten-Reset auslösen.
- **KI-Unterstützung:** Ausbau von `src/lib/server/telemetry.ts` (`energy_live_state`, `runTelemetryTick`, `resetTelemetryForSite`), `src/lib/server/telemetryCollector.ts`, API-Endpunkte `POST /api/telemetry/tick` & `POST /api/telemetry/reset`, Netlify Scheduled Function `netlify/functions/telemetry-tick.mts`, Bestätigungsdialog `ConfirmResetModal.svelte`, Slider-Commit-Logik in `SystemSliders.svelte` sowie Cockpit-Integration in `ScenarioWorkspace.svelte` und `+page.server.ts`.
- **Eigene Steuerung / Prüfung:** Konkrete fachliche Vorgabe zur Trennung zwischen laufenden Verbraucheränderungen (kein Reset) und strukturellen Anlagenänderungen (Solarleistung / Standort -> Bestätigung + Reset) sowie Plan-Freigabe.
- **Besondere Entscheidungen:**
  - Persistente Collection `energy_live_state` als Single Source of Truth zwischen offenem Browser, lokalem Hintergrund-Collector und Netlify Scheduled Function (`*/5 * * * *`).
  - PV-Slider nutzt im Cockpit eine flüssige Drag-Vorschau und öffnet den Bestätigungsdialog erst beim Loslassen (`onchange`), um Fehl-Popups während des Ziehens zu vermeiden.
  - Exakte 5-Minuten-Batterie-Fortschreibung (`stepBattery5Minutes`) mit Wirkungsgrad $\eta = 0.9$ bei der Entladung bis `0%` (`0.0 kWh`) und atomarem `lastBucketStart`-Claim gegen Doppelberechnungen.

### Erweiterung – Wechsel auf On-Demand 24h-Saisonvergleich (4 Jahreszeiten) & Rückbau der 5-Minuten-Telemetrie (2026-12-23)
- **Anlass / Ziel:** Vermeidung endlosen Datenwachstums durch 5-Minuten-Hintergrund-Buckets bei gleichzeitiger Verbesserung des Kundennutzens: Statt einer laufenden Live-Zeitreihe werden vier 24h-Saison-Charts (**Winter, Frühling, Sommer, Herbst**) on-demand berechnet und im responsiven 2×2-Raster (mobil untereinander) dargestellt.
- **KI-Unterstützung:** Ausarbeitung des Umsetzungsplans, Erstellung von `src/lib/energy/seasonalSimulation.ts` und `src/lib/components/SeasonalEnergyCharts.svelte`, Anpassung der Tages-Verbraucher in `ConsumerToggleCard.svelte` (Kochen Mittag/Abend getrennt, Waschmaschine 13:00–15:00, E-Auto 24h-Zeitspannen-Dual-Slider), Erweiterung von `types.ts`, `validation.ts`, `scenarios.ts`, `ScenarioSavePanel.svelte` und `ScenarioCard.svelte` sowie vollständiger Rückbau der 5-Minuten-Telemetrie (`EnergyHistoryChart.svelte`, `ConfirmResetModal.svelte`, `src/lib/server/telemetry*`, `src/routes/api/telemetry/*`, `src/hooks.server.ts`, `netlify/functions/telemetry-tick.mts`).
- **Eigene Steuerung / Prüfung:** Architektonische Analyse zu Skalierung & Datenwachstum bei künftigen Kundenkonten, gezielte Vorgabe der neuen Tages-Verbrauchermuster (Kochen Mittag/Abend, Waschmaschine Zeitfenster, E-Auto 24h-Slider) sowie Plan-Freigabe.
- **Besondere Entscheidungen:**
  - Reine On-Demand-Simulation im 15-Minuten-Raster mit 2-Tage-Speicher-Einschwingen (0 DB-Last, skaliert beliebig auf viele Anlagen/Kunden).
  - Einheitliche Y-Achsen-Skalierung über alle vier Saisons für direkten visuellen Vergleich zwischen Winter und Sommer.
  - Responsives 2×2-Raster über bestehendes Tailwind CSS Grid (`grid-cols-1 md:grid-cols-2`) statt zusätzlicher Bootstrap-Abhängigkeit.
  - Abwärtskompatibles Mapping älterer MongoDB-Szenarien (`cooking` -> `cookingDinner`, Default-Ladezeitfenster `18:00–21:00`).

### Erweiterung – Wetter-Tagestypen im Saisonvergleich & Vereinheitlichung der Card-Optik (2026-12-26)
- **Anlass / Ziel:** Realitätsnähere Abbildung unterschiedlicher Wetterbedingungen im 24h-Saisonvergleich (neben *Sonnig* auch *Wechselhaft* und *Bewölkt*) sowie einheitliche visuelle Hierarchie aller Cockpit-Cards.
- **KI-Unterstützung:** Erweiterung von `src/lib/energy/seasonalSimulation.ts` (`WeatherDayType`, deterministische Wolkenzug- und Diffuslicht-Modulation, `getSeasonalSunnyPeakKw`), Integration des 3-Wege-Wetter-Umschalters in `SeasonalEnergyCharts.svelte` inkl. Live-Synchronisation mit `EnergyFlowDiagram.svelte` und `ScenarioWorkspace.svelte`, Vereinheitlichung aller äusseren `<h2>`-Abschnittstitel (`18 px` bold) und kleineren internen `<h3>`-Card-Titel (`15 px` semibold) über alle Cockpit-Komponenten sowie Aktualisierung von `README.md`, `docs/architektur.md` und `docs/ki-einsatz.md`.
- **Eigene Steuerung / Prüfung:** Fachlicher Hinweis auf fehlende *Wechselhaft*- und *Bewölkt*-Tage im Saisonvergleich, visuelles Review der Card-Konsistenz inkl. klarer Vorgabe zur H2/H3-Grössenabstufung (Card-Titel kleiner als Abschnittstitel ausserhalb) sowie Plan-Freigabe.
- **Besondere Entscheidungen:**
  - Deterministische Wolken-Modulation (~61–62 % Tagesertrag bei *Wechselhaft*, ~22–26 % Diffuslicht bei *Bewölkt*) statt Zufallswerten für flackerfreie Slider-Interaktion und reproduzierbare Vergleiche.
  - Verankerung der Y-Achse am sonnigen Peak (`getSeasonalSunnyPeakKw()`), damit der Ertragsrückgang beim Umschalten proportional sichtbar bleibt.
  - Einheitliches Card-Layout über alle 5 Hauptabschnitte (`<h2>` ausserhalb, `<h3>` innerhalb) zur besseren Übersichtlichkeit.

---

## Reflexionsnotizen (für Kapitel 6.3 der README)

- *Wird nach weiteren Umsetzungsschritten laufend ergänzt (Nutzen, Grenzen, erkannte Fehler und Massnahmen zur Qualitätssicherung).*
