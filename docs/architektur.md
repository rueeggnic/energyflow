# Architektur, Datenmodell & Komponentenplan – Entraik Smart Energy Cockpit

> Ergebnis von **Schritt 2** (Planungsgrundlage vor der Implementierung in Schritt 3).

---

## 1. Informationsarchitektur & Routen

Die Anwendung folgt dem geführten End-to-End-Workflow von **Konfiguration & Live-Simulation** über **Speichern in MongoDB** bis zur **Verwaltung gespeicherter Szenarien**.

| Route | Zweck | Server-Daten (`+page.server.ts`) | Hauptaktionen |
|---|---|---|---|
| `/` | **Smart Energy Cockpit** (Startseite) – Live-Simulation + Direkt-Speichern | Optional `?szenario=<id>` aus MongoDB laden; sonst Demo-Defaults | Schieberegler & Verbraucher live testen, Szenario speichern (`?/save`) |
| `/szenarien` | **Szenarien-Übersicht** aus MongoDB | Alle Szenarien laden (sortiert nach `updatedAt DESC`) | Ins Cockpit laden (`/?szenario=<id>`), Bearbeiten, Löschen (`?/delete`) |
| `/szenarien/neu` | **Neues Szenario erfassen** & vor dem Speichern simulieren | Initialisiert sauberen Erfassungsmodus | Parameter wählen, Name/Notiz/Status setzen, in MongoDB anlegen (`?/create`) |
| `/szenarien/[id]/bearbeiten` | **Bestehendes Szenario bearbeiten** | Lädt Szenario per `ObjectId` (404 bei ungültiger/unbekannter ID) | Werte anpassen, Status aktualisieren (z. B. `abgeschlossen`), speichern (`?/update`) |
| `/api/health` | **Technischer Health-Check** (aus Schritt 1) | `pingDatabase()` | Prüft MongoDB-Konfiguration und Erreichbarkeit |
| `/api/telemetry/ingest` | **Live-Telemetrie-Ingest** (`POST`) | `ingestTelemetrySample()` | Validiert Live-Snapshot, schreibt in `energy_samples_raw` und aktualisiert `energy_buckets_5m` atomar |
| `/api/telemetry/latest` | **Aktuellster Telemetrie-Stand** (`GET`) | `getLatestTelemetry()` | Liefert letzten Snapshot & MongoDB-Sync-Status für das Cockpit |
| `/api/telemetry/series` | **5-Minuten-Zeitreihe** (`GET`) | `getTelemetrySeries()` | Liefert sortierte 5-Minuten-Buckets für `range=6h\|24h\|7d&interval=5m` |
| `/api/telemetry/tick` | **Hintergrund-Tick** (`POST`) | `runTelemetryTick()` | Schreibt Live-Wetter & Batterie-SoC über $\Delta t$ fort (auch ohne offenen Browser; genutzt von Collector & Netlify Scheduled Function) |
| `/api/telemetry/reset` | **Verlaufs-Reset** (`POST`) | `resetTelemetryForSite()` | Setzt `energy_samples_raw` & `energy_buckets_5m` nach Bestätigung bei PV- oder Standortänderung zurück |

### Globale Navigation (`+layout.svelte` / `AppHeader.svelte`)
- Links: Branding **Entraik | Smart Home Energy**
- Mitte: klare Navigation (`Cockpit`, `Szenarien`, `Neues Szenario`)
- Rechts: Status-Badge `• Simulationsmodus` (grün) + `Demo-Anlage · Zürich`

---

## 2. MongoDB-Datenmodell

- **Datenbank:** `entraik_energyflow` (via `MONGODB_DB_NAME`)
- **Collections:**
  - `scenarios` (gespeicherte Anlagen-Szenarien für CRUD)
  - `energy_samples_raw` (Time-Series-Collection auf `timestamp` mit `metaField: "siteId"`, 30 Tage Retention, Index `{ siteId: 1, timestamp: -1 }`)
  - `energy_buckets_5m` (5-Minuten-Aggregate in UTC mit Unique-Index `{ siteId: 1, bucketStart: 1 }`: `solarKwAvg`, `consumptionTotalKwAvg`, `batteryKwhAvg`, `batteryKwhLast`, `sampleCount`)
  - `energy_live_state` (aktiver persistenter Anlagenzustand pro `siteId` mit Unique-Index `{ siteId: 1 }` für Hintergrund-Fortschreibung & Wiederherstellung beim Seitenaufruf)

### Dokumentstruktur (`EnergyScenario`)

```ts
export type ConsumerKey = 'light' | 'cooking' | 'washingMachine' | 'evCharging';
export type ScenarioStatus = 'entwurf' | 'gespeichert' | 'abgeschlossen';
export type GridMode = 'balanced' | 'feed_in' | 'grid_import';
export type BatteryMode = 'idle' | 'charging' | 'discharging' | 'disabled';

export interface ConsumerState {
	light: boolean;          // 0.3 kW
	cooking: boolean;        // 2.2 kW
	washingMachine: boolean; // 1.8 kW
	evCharging: boolean;     // 11.0 kW (Wallbox)
}

export interface EnergySystemConfig {
	pvKwp: number;              // 0 – 20 kWp (Default: 10)
	batteryCapacityKwh: number; // 0 – 20 kWh (Default: 12)
	batterySocPercent: number;  // 0 – 100 %  (Default: 64)
	baseLoadKw: number;         // 0 – 5 kW   (Default: 1.2)
	consumers: ConsumerState;
}

export interface EnergyFlowSummary {
	solarKw: number;            // aktuelle Solarleistung (kW)
	consumersKw: number;        // Summe aller aktiven schaltbaren Verbraucher (kW)
	houseConsumptionKw: number; // Grundlast + Haushaltsverbraucher ohne Wallbox (kW)
	wallboxKw: number;          // 0.0 oder 11.0 kW
	totalConsumptionKw: number; // Gesamtverbrauch inkl. Wallbox (kW)
	batteryStoredKwh: number;   // aktuell gespeicherte Energie (kWh)
	batteryPowerKw: number;     // >0 lädt, <0 entlädt, 0 ruhend (kW)
	batteryMode: BatteryMode;
	gridPowerKw: number;        // >0 Einspeisung, <0 Netzbezug, 0 ausgeglichen (kW)
	gridMode: GridMode;
	autarkyPercent: number;     // Eigenversorgungsgrad (0–100 %)
}

export interface EnergyScenario {
	id: string;                 // MongoDB _id als Hex-String
	name: string;               // Pflichtfeld, z. B. "Zürich Standard-Nachmittag"
	location: string;           // Default: "Zürich, Schweiz"
	description: string;        // Optionale Beschreibung / Notiz
	status: ScenarioStatus;     // 'entwurf' | 'gespeichert' | 'abgeschlossen'
	config: EnergySystemConfig;
	summary: EnergyFlowSummary; // Serverseitig beim Speichern neu berechnet
	createdAt: string;          // ISO-8601
	updatedAt: string;          // ISO-8601
}
```

### Beispiel-Dokument (entspricht exakt den Standardwerten in `Bildvorlage.png`)
- `pvKwp`: `10`, `batteryCapacityKwh`: `12`, `batterySocPercent`: `64`, `baseLoadKw`: `1.2`, alle Verbraucher `false`
- Berechnetes `summary`:
  - `solarKw`: `2.2` (`10 kWp × 0.22` bei `Bewölkt · 17°C`)
  - `houseConsumptionKw`: `1.2`, `wallboxKw`: `0.0`, `totalConsumptionKw`: `1.2`
  - `batteryStoredKwh`: `7.7` (`64%` von `12 kWh`), `batteryPowerKw`: `1.0` (`charging`)
  - `gridPowerKw`: `0.0` (`balanced` / «Ausgeglichen»), `autarkyPercent`: `100`

---

## 3. Energiefluss-Berechnungslogik (`src/lib/energy/calculator.ts`)

Die Berechnungslogik ist **isomorph** (rein funktional, keine DOM- oder DB-Abhängigkeiten) und wird sowohl im Browser für Live-Updates als auch serverseitig vor dem Schreiben in MongoDB ausgeführt:

1. **Aktuelle Solarleistung:** `solarKw = estimateSolarOutputKw(pvKwp, weather)` mit aktuell `solarYieldFactor = 0.22` (Zürich, Bewölkt · 17°C).
   > **Architektur-Hinweis (bekannte Prototyp-Vereinfachung):** Der statische Faktor (`0.22`) ist nur für den aktuellen Prototyp-Stand gesetzt. Langfristig gehört an diese gekapselte Stelle (`estimateSolarOutputKw`) ein physikalisches, wetterbasiertes Berechnungsmodell (z. B. anhand von Globalstrahlung in W/m², Bewölkungsgrad, Sonnenstand, Temperatur-Derating und Modulwirkungsgrad via Wetter-API).
2. **Verbrauch:**
   - `wallboxKw = consumers.evCharging ? 11.0 : 0.0`
   - `householdConsumersKw = (light ? 0.3 : 0) + (cooking ? 2.2 : 0) + (washingMachine ? 1.8 : 0)`
   - `houseConsumptionKw = round1(baseLoadKw + householdConsumersKw)`
   - `totalConsumptionKw = round1(houseConsumptionKw + wallboxKw)`
3. **Batteriefluss & 5-Minuten-Fortschreibung (`MAX_BATTERY_POWER_KW = 5.0`, Wirkungsgrad $\eta = 0.9$, Entladung bis `0%`):**
   - Ist `batteryCapacityKwh <= 0`: `batteryMode = 'disabled'`, `batteryPowerKw = 0`.
   - Bei **Überschuss** (`net = solarKw - totalConsumptionKw > 0`) und freier Kapazität: Batterie nimmt bis `min(net, MAX_BATTERY_POWER_KW)` auf (`batteryMode = 'charging'`). Im 5-Minuten-Schritt (`stepBattery5Minutes`): $\Delta E = +\min(P_{\text{net}}, 5.0) \cdot \frac{5}{60}\text{ h}$.
   - Bei **Defizit** (`net < 0`) und `batteryStoredKwh > 0`: Batterie liefert bis `min(|net|, MAX_BATTERY_POWER_KW)` ans Haus (`batteryMode = 'discharging'`) mit Wirkungsgrad $\eta = 0.9$ bis `0.0 kWh` (`0%`). Im 5-Minuten-Schritt wird intern $\Delta E = -\frac{P_{\text{abgabe}}}{0.9} \cdot \frac{5}{60}\text{ h}$ aus dem Speicher entnommen.
   - Sonst: `batteryMode = 'idle'`, `batteryPowerKw = 0`.
4. **Netzbilanz:**
   - `gridPowerKw = round1(solarKw - totalConsumptionKw - batteryPowerKw)`
   - `> 0.05` -> `feed_in` («Einspeisung»), `< -0.05` -> `grid_import` («Netzbezug»), sonst `balanced` («Ausgeglichen»).
5. **Autarkiegrad:**
   - Bei `totalConsumptionKw === 0`: `100 %`.
   - Sonst Anteil des durch PV + Batterie gedeckten Verbrauchs (`0–100 %`).

---

## 4. Komponenten- & Modulplan (`src/lib/`)

### Domänen- & Server-Module
- `src/lib/energy/types.ts` – Typdefinitionen, Verbraucher-Katalog (`0.3`, `2.2`, `1.8`, `11.0 kW`), Slider-Grenzen & Standardwerte.
- `src/lib/energy/calculator.ts` – `calculateEnergyFlow(config)` & Formatierungshelfer.
- `src/lib/energy/validation.ts` – Gemeinsame Eingabevalidierung für Client & Server.
- `src/lib/server/db.ts` – MongoDB-Connection-Helper *(bereits erstellt)*.
- `src/lib/server/scenarios.ts` – MongoDB-CRUD-Repository (`listScenarios`, `getScenarioById`, `createScenario`, `updateScenario`, `deleteScenario`).

### Wiederverwendbare Svelte-Komponenten (`src/lib/components/`)
- `AppHeader.svelte` – Globaler Header gemäss `Bildvorlage.png` mit Navigation & Badges.
- `WeatherCard.svelte` – Standort- & Wetterkarte (`Zürich, Schweiz`, `Bewölkt · 17°C`, `Aktuelle Solarleistung`).
- `SystemSliders.svelte` – Karte «Deine Anlage» mit 3 farbcodierten Schiebereglern (PV amber, Batterie grün, Grundverbrauch blau).
- `EnergyFlowDiagram.svelte` – Interaktives 5-Knoten-Diagramm (PV, Batterie, Haus, Wallbox, Stromnetz) mit dynamischen Pfeilen, Status-Badges und Legende.
- `ConsumerToggleCard.svelte` – Klickbare Verbraucher-Kachel (`Off`/`On`-Badge, Icon, Name, kW).
- `ScenarioSavePanel.svelte` – Eingabeformular für Name, Standort, Status und Beschreibung sowie Speichern-/Aktualisieren-Button.
- `ScenarioWorkspace.svelte` – Zusammengesetzter Cockpit-Arbeitsbereich (wiederverwendet auf `/`, `/szenarien/neu` und `/szenarien/[id]/bearbeiten`).
- `ScenarioCard.svelte` – Szenario-Eintrag für `/szenarien` mit Kennzahlen und Aktionen (Laden, Bearbeiten, Löschen).
- `FeedbackBanner.svelte` – Erfolgs-, Fehler- und Hinweis-Banner für klares Nutzerfeedback.
