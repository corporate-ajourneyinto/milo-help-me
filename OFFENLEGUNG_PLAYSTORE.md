# Offenlegungsdatei & Datenschutzerklärung — Milo Help.me

**App-Name:** Milo Help.me (Senioren-Launcher)  
**Paketname (Google Play):** `milohelpme.apk`  
**Version:** 1.0.0  
**Stand:** November 2026  
**Verantwortliche Stelle:** `[Vor- und Nachname / Firma eintragen]`, `[Straße, PLZ, Ort]`, E-Mail: `[datenschutz@milohelp.me]`

---

## 1. Deutliche Offenlegung sensibler Berechtigungen (Google Play „Prominent Disclosure“)

Milo Help.me ist ein barrierefreier Android-Startbildschirm (Launcher) speziell für ältere Menschen und ihre Angehörigen. Alle sensiblen Berechtigungen werden **ausschließlich auf ausdrückliche Nutzeraktion** angefragt, sind optional und werden **niemals für Werbung, Tracking oder Datenverkauf** genutzt.

| Berechtigung (`AndroidManifest.xml`) | Zweck in Milo Help.me | Verarbeitung & Weitergabe |
| :--- | :--- | :--- |
| **`ACCESS_FINE_LOCATION` / `ACCESS_COARSE_LOCATION`** *(Standort / GPS)* | Ermittlung der aktuellen Adresse („Wo bin ich gerade?“), lokales Live-Wetter und optionales Teilen des Standorts per SMS an Angehörige im Notfall. | Koordinaten werden zur Wetterabfrage an **Open-Meteo** (`api.open-meteo.com`) und – falls der lokale Android-Geocoder keine Adresse liefert – an **OpenStreetMap Nominatim** (`nominatim.openstreetmap.org`) über HTTPS gesendet. Es erfolgt **kein Hintergrund-Standort-Tracking** (`ACCESS_BACKGROUND_LOCATION` wird nicht verwendet). |
| **`CAMERA`** *(Kamera & Blitz-LED)* | 1) Familienfotos aufnehmen, 2) Digitale Lupe (offline), 3) Rückseiten-LED als Taschenlampe, 4) Abfotografieren von Briefen oder Medikamenten-Packungen im *Milo KI-Helfer*. | Fotos für Kamera/Lupe bleiben **ausschließlich lokal auf dem Gerät**. Nur wenn die Nutzerin/der Nutzer aktiv auf *„Foto aufnehmen & vorlesen“* im Milo KI-Helfer tippt, wird das Bild verschlüsselt per HTTPS zur Texterklärung an den Backend-Server (Google Gemini API) gesendet und dort **nicht dauerhaft gespeichert**. |
| **`RECORD_AUDIO`** *(Mikrofon)* | Spracheingabe für Einkaufsliste, Sprachnotizen, Milo KI-Helfer und Memory-Gespräche. | Aktivierung ausschließlich nach Tippen auf eine Mikrofon-Taste; es findet **keine dauerhafte Hintergrund-Aufnahme** statt. |
| **`ACTIVITY_RECOGNITION`** *(Schrittzähler-Sensor)* | Zählt die täglichen Schritte über den eingebauten Android-Hardware-Schrittzähler im Bereich *Gesundheit & Wohlfühlen*. | Schrittzahlen werden **ausschließlich lokal auf dem Gerät** gespeichert (`SharedPreferences`) und um Mitternacht zurückgesetzt. Keine Übertragung an Server oder Dritte. |
| **`ACTION_MAIN` + `CATEGORY_LAUNCHER` (`<queries>`)** *(Installierte Apps)* | Da Milo Help.me ein Android-Launcher ist, können Angehörige im PIN-geschützten Bereich 2–6 vertraute Apps (z. B. WhatsApp, DB Navigator) als große Kacheln freigeben. | Die Liste installierter Apps wird **ausschließlich lokal auf dem Gerät** gelesen und **niemals** an externe Server übertragen. |
| **Gesundheits- & Notfallpass-Angaben** *(freiwillige Nutzereingabe)* | Anzeige von Name, Geburtsjahr, Blutgruppe, Allergien, Medikamenten und Wohnadresse im Notruf-Screen für Ersthelfer sowie lokale Wasser-/Übungs-Verfolgung. | **100 % lokal auf dem Gerät** (`localStorage`). Eine Sicherung (JSON-Backup) erfolgt ausschließlich manuell durch Angehörige. |
| **`INTERNET` / `ACCESS_NETWORK_STATE`** | Live-Wetter, Internet-Radio, Milo KI-Helfer, Memory-Sprachausgabe und Fernhilfe. | Alle externen Verbindungen erfolgen ausschließlich verschlüsselt über **HTTPS / WSS** (`usesCleartextTraffic="false"`). |
| **`MODIFY_AUDIO_SETTINGS` / `VIBRATE`** | Große Lauter-/Leiser-Tasten, Klingelton-Lautstärke und „Wo ist mein Handy?“-Suchton inkl. Vibration. | Ausschließlich lokale Gerätesteuerung. |

---

## 2. Google Play Console — Ausfüllhilfe „Datensicherheit“ (Data Safety)

Nutze diese Angaben beim Ausfüllen des Bereichs **App-Inhalte → Datensicherheit** in der Google Play Console:

- **Erhebt oder teilt Ihre App erforderliche Nutzerdaten?** → **Ja** *(aufgrund der optionalen Online-Funktionen GPS-Wetter, Milo KI-Helfer, Memory und Fernhilfe)*
- **Werden alle erhobenen Nutzerdaten während der Übertragung verschlüsselt?** → **Ja** *(HTTPS/TLS & WSS)*
- **Stellen Sie Nutzern eine Möglichkeit zur Verfügung, die Löschung ihrer Daten zu beantragen?** → **Ja** *(Alle lokalen Daten sind sofort in der App unter „Einrichten → Zurücksetzen“ oder durch Deinstallation löschbar; serverseitig werden keine Nutzerkonten oder dauerhaften Profile gespeichert.)*
- **Werden Daten an Dritte zu Werbe- oder Marketingzwecken weitergegeben („Shared“)?** → **Nein**

### Datenkategorien im Detail

| Google-Play-Datenkategorie | Erhoben? | Geteilt (Werbung/Dritte)? | Ephemer verarbeitet? | Optional? | Zweck |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Standort → Ungefährer Standort** | Ja | Nein | Ja | Ja | App-Funktionalität (Live-Wetter & Adresse) |
| **Standort → Genauer Standort** | Ja | Nein | Ja | Ja | App-Funktionalität („Wo bin ich?“, Navigation, freiwillige Notfall-SMS) |
| **Fotos und Videos → Fotos** | Ja *(nur bei KI-Vorlesefunktion)* | Nein | Ja | Ja | App-Funktionalität (Briefe/Packungen vorlesen & erklären) |
| **Nachrichten / Nutzerinhalte** *(KI-Fragen, Memory-Gespräch, Fernhilfe-Hinweise)* | Ja *(nur bei aktiver Nutzung)* | Nein | Ja | Ja | App-Funktionalität (KI-Hilfe, Gesprächsbegleitung, Fernhilfe) |
| **Gesundheit und Fitness** *(Notfallpass, Wasser, Übungen, Schritte)* | **Nein** *(rein lokal auf dem Gerät)* | Nein | — | Ja | Rein lokal gespeichert; kein Server-Upload |
| **Kontakte** *(Kurzwahl-Kontakte)* | **Nein** *(rein lokal auf dem Gerät)* | Nein | — | Ja | Rein lokal gespeichert; kein Server-Upload |
| **App-Aktivitäten → Installierte Apps** | **Nein** *(rein lokal auf dem Gerät)* | Nein | — | Ja | Rein lokal für Launcher-App-Freigabe |
| **Geräte- oder andere IDs / Werbung** | **Nein** | Nein | — | — | Keine Analyse-SDKs, keine Werbe-IDs |

---

## 3. Datenschutzerklärung (DSGVO / Schweizer DSG)

### 3.1 Grundsatz der Datensparsamkeit
**Milo Help.me** benötigt **kein Benutzerkonto**, **keine Registrierung** und enthält **keinerlei Werbung oder Tracking-SDKs**. Alle persönlichen Einstellungen, Kontakte, Kalender-Termine, Erinnerungen, Einkaufslisten, Notizen, Fotos, der Notfallpass sowie der Schrittzähler werden ausschließlich **lokal auf dem Smartphone** gespeichert.

### 3.2 Optionale Online-Dienste & Empfänger
Nur wenn die jeweilige Funktion aktiv genutzt wird, werden folgende Verbindungen hergestellt:
1. **Milo Help.me Backend-Server** (`https://ais-pre-saornn2yzlsnsgcphnoxcp-272021606316.europe-west2.run.app`, Google Cloud Run, Region `europe-west2`) & **Google Gemini API** (Google Ireland Limited / Google LLC): Verarbeitung von Textanfragen, abfotografierten Dokumenten/Packungen (*Milo KI-Helfer*), Memory-Gesprächen und Sprachausgabe (TTS) sowie Vermittlung temporärer 6-stelliger Fernhilfe-Sitzungen. Daten werden ausschließlich zur unmittelbaren Beantwortung verarbeitet und nicht dauerhaft in Nutzerkonten gespeichert.
2. **Open-Meteo** (`https://api.open-meteo.com`): Abruf lokaler Wetterdaten anhand der GPS-Koordinaten (ohne persönliche Kennung, ohne API-Key).
3. **OpenStreetMap Nominatim** (`https://nominatim.openstreetmap.org`): Optionale Umwandlung von GPS-Koordinaten in eine lesbare Straßenadresse, sofern der Android-Systemdienst keine Adresse liefert.
4. **Öffentlich-rechtliche Internet-Radiostreams** (Deutschlandradio, BR, WDR, NDR): Beim Abspielen eines Senders wird die jeweilige Stream-URL direkt aufgerufen (dabei wird technisch bedingt die IP-Adresse an den Sender übermittelt).

### 3.3 Rechte der betroffenen Personen & Löschung
Nutzerinnen, Nutzer und Angehörige können sämtliche lokal gespeicherten Daten jederzeit direkt in der App über **Einrichten (Angehörige) → Übersicht → Auf Standard zurücksetzen** oder durch Löschen der App-Daten bzw. Deinstallation der App vollständig entfernen. Für Auskunfts- oder Datenschutzanfragen wenden Sie sich an: `[datenschutz@milohelp.me]`.

---

## 4. Open-Source-Lizenz-Offenlegung (Third-Party Notices)

Diese App verwendet folgende Open-Source-Komponenten:

| Bibliothek | Lizenz | Verwendung |
| :--- | :--- | :--- |
| **React & React DOM** (Meta Platforms, Inc.) | MIT | Benutzeroberfläche |
| **Capacitor (`@capacitor/core`, `@capacitor/android`)** (Ionic / OutSystems) | MIT | Native Android-Brücke |
| **Tailwind CSS** (Tailwind Labs) | MIT | Barrierefreies Designsystem |
| **Lucide React** (Lucide Contributors) | ISC | Kontrastreiche Symbole |
| **Motion** (Framer / Motion) | MIT | Sanfte Übergänge |
| **Google GenAI SDK (`@google/genai`)** (Google LLC) | Apache-2.0 | Server-Anbindung an Gemini KI & TTS |
| **Express & ws** (OpenJS / ws Contributors) | MIT | Backend-API & Fernhilfe-WebSocket |
| **AndroidX (`appcompat`, `coordinatorlayout`, `core-splashscreen`, `webkit`)** (Google LLC) | Apache-2.0 | Android-Systemkomponenten |

---

## 5. Hinweis für Google Play App-Prüfung (Reviewer-Notiz)

- **Standard-PIN für den geschützten Angehörigen-Bereich („Einrichten“ ganz unten, 3 Sek. gedrückt halten):** `1234`
- **Launcher-Funktion (`HOME` / `DEFAULT`):** Milo Help.me dient als vereinfachter Startbildschirm für Senioren; die Abfrage von `ACTION_MAIN` / `CATEGORY_LAUNCHER` dient ausschließlich dazu, dass Angehörige ausgewählte installierte Apps als große Start-Kacheln freigeben können.
- **Notruf 112:** Öffnet lediglich die Android-Telefon-App über `ACTION_DIAL` (`tel:112`) nach 2-sekündigem Gedrückthalten (kein automatischer Hintergrundanruf).
