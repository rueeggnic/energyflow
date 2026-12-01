## Project Configuration

- **Language**: TypeScript
- **Package Manager**: npm
- **Add-ons**: tailwindcss

---

# AGENTS.md – Entraik Smart Energy Cockpit

Dieses Dokument beschreibt verbindliche Projektregeln, Architektur-Leitplanken und den Arbeitsablauf für die Zusammenarbeit zwischen Entwickler und Coding-Agent im Projekt **«Entraik – Smart Energy Cockpit»** (ZHAW, Modul Prototyping – Übung 11).

---

## 1. Projektziel & Kern-Workflow

**Entraik – Smart Energy Cockpit** ist ein interaktiver Smart-Home-Energie-Prototyp.

### Verbindlicher End-to-End-Workflow («Start» bis «erledigt»)
1. **Anlagen-Szenario konfigurieren & simulieren (`/` bzw. `/szenarien/neu`, Bearbeitungsmodus):**
   - Nutzer stellen Parameter über 3 Schieberegler ein (PV-Leistung `0–20 kWp`, Batteriespeicher `0–20 kWh`, Grundverbrauch `0–5 kW`) und schalten 4 Verbraucher (`Licht 0.3 kW`, `Kochen 2.2 kW`, `Waschmaschine 1.8 kW`, `E-Auto laden 11.0 kW`).
   - Das Energie-Cockpit berechnet live Solarleistung, Hausverbrauch, Batterieladung/-entladung, Wallbox-Status und Netzbilanz (*Einspeisung*, *Netzbezug*, *Ausgeglichen*).
   - Nutzer validieren und speichern das Szenario als Datensatz in **MongoDB** inkl. klarem Feedback.
2. **Szenarien-Übersicht aus MongoDB (`/szenarien`):**
   - Zeigt alle gespeicherten Szenarien mit Kennzahlen (PV, Speicher, Gesamtverbrauch, Netzbilanz, Status, Zeitstempel).
   - Ermöglicht **Laden** ins Cockpit, **Bearbeiten** und **Löschen** (CRUD komplett mit MongoDB).

---

## 2. Technologie-Stack & Konventionen

- **Framework:** SvelteKit 3 (`@sveltejs/kit ^3.2`, Svelte 5 Runes-Mode erzwungen), TypeScript, Vite 8 (SvelteKit-Konfiguration liegt in `vite.config.ts`; interne Lib-Imports über `#lib/*`)
- **Styling:** Tailwind CSS (klar strukturiert, ausgerichtet an `Bildvorlage.png`)
- **Datenbank:** MongoDB über den offiziellen Node-Treiber (`mongodb`), gekapselt in `src/lib/server/db.ts` und `src/lib/server/scenarios.ts` (Collection: `scenarios`)
- **Architektur-Referenz:** Vollständiges Datenmodell, Routen- und Komponentenplan in `docs/architektur.md`
- **Deployment:** Netlify (`@sveltejs/adapter-netlify` in `vite.config.ts` & `netlify.toml`), Live-URL: `https://energyflowdashboard.netlify.app/`
- **Repository:** `https://github.com/rueeggnic/energyflow`
- **Sprache:** UI, Dokumentation und Kommentare in Schweizer Hochdeutsch (ohne «ß», d. h. `ss`). Code-Bezeichner (Variablen, Typen, Dateinamen in `src/`) konsistent in Englisch oder klar benannt.

### Sicherheits- & Architekturregeln
- **Server-only DB-Zugriff & Env-Vars:** Datenbankverbindungen liegen ausschliesslich unter `src/lib/server/` und werden nur in `+page.server.ts`, `+layout.server.ts` oder `+server.ts` genutzt. Umgebungsvariablen werden gemäss SvelteKit-3-Standard in `src/env.ts` via `defineEnvVars` deklariert und über `$app/env/private` geladen.
- **Keine Secrets im Repo:** `.env` ist in `.gitignore` ausgeschlossen; nur `.env.example` wird versioniert.
- **Wiederverwendbare Komponenten:** UI-Bausteine unter `src/lib/components/`, reine Berechnungslogik unter `src/lib/energy/` (getrennt von UI und DB, leicht testbar).
- **UX-Reihenfolge:** Erst funktionaler End-to-End-Durchstich mit MongoDB, dann Validierungen & Feedback, danach UI-Feinschliff gemäss `Bildvorlage.png`.

---

## 3. UI-Referenz (`Bildvorlage.png`)

Das Design orientiert sich an `Bildvorlage.png`:
- **Header (weiss, dezente Trennlinie):** `Entraik | Smart Home Energy` links, Status-Pill `• Simulationsmodus` (grün) + `Demo-Anlage · Zürich` rechts, plus klare Navigation zwischen Cockpit und Szenarien.
- **Kopfbereich:** Titel `Smart Energy Cockpit`, Untertitel `Deine Energie. Dein Zuhause. Entdecke, was in deiner Anlage steckt.`, rechts `• LIVE`-Badge.
- **Linke Spalte («Anlage & Wetter»):**
  - Wetter- & Standortkarte (`Zürich, Schweiz`, `Bewölkt · 17°C`, `Aktuelle Solarleistung: x.x kW`).
  - Konfigurationskarte («Deine Anlage») mit 3 farbcodierten Schiebereglern:
    - Solarleistung (PV): Gelb/Amber (`0–20 kWp`, Default `10 kWp`)
    - Batteriespeicher: Grün/Emerald (`0–20 kWh`, Default `12 kWh`)
    - Grundverbrauch Haushalt: Blau (`0–5 kW`, Default `1.2 kW`)
- **Hauptbereich («Interaktives Energie-Cockpit – So fliesst deine Energie»):**
  - Energiefluss-Diagramm um ein zentrales Haus-Symbol mit 5 Knoten: Photovoltaik (oben, amber), Batteriespeicher (links, grün), Haus/Verbrauch (Mitte), E-Auto Ladestation/Wallbox (rechts, blau), Stromnetz (unten, grau/slate) + Legende (`Solar`, `Batterie`, `Verbrauch`, `Netz`) & Hinweis `Inkl. X.X kW Grundlast`.
- **Unterer Bereich («Verbraucher interaktiv steuern»):**
  - 4 klickbare Kacheln mit Icon, `Off`/`On`-Badge und Leistung: *Licht* (`0.3 kW`), *Kochen* (`2.2 kW`), *Waschmaschine* (`1.8 kW`), *E-Auto laden* (`11.0 kW`).

---

## 4. Arbeitsweise des Coding-Agents (verbindlich)

1. **Plan zuerst:** Vor grösseren Änderungen oder neuem Code immer zuerst einen kompakten Plan (inkl. betroffener Dateien) präsentieren und auf das OK warten.
2. **Schrittweise vorgehen:** Exakt entlang der 6 Projektphasen arbeiten:
   - Schritt 1: Projektgrundgerüst, MongoDB-Setup & Doku-Dateien
   - Schritt 2: Informationsarchitektur, Datenmodell & Komponentenplan
   - Schritt 3: Vertikaler Slice (End-to-End mit MongoDB)
   - Schritt 4: Validierungen, Fehlermeldungen & Statusanzeigen
   - Schritt 5: Dokumentation (`README.md` gemäss `VORLAGE_README.md`) & Deployment-Check
   - Schritt 6: UI-Feinschliff gemäss `Bildvorlage.png` & optionale Erweiterungen
3. **Dokumentation pflegen:** `AGENTS.md` und `docs/ki-einsatz.md` bei Architekturentscheidungen laufend aktualisieren.
4. **Git-Disziplin:** Am Ende jedes Schrittes eine klare Commit-Message vorschlagen.
5. **Stopppunkt:** Nach jedem Schritt kurz zusammenfassen und auf Bestätigung für den nächsten Schritt warten.
