# Milo Help.me – Anleitung für Android Studio & Google Play Store

Dieses Projekt enthält die fertige **Capacitor**-Konfiguration (`capacitor.config.ts`) sowie das vorkonfigurierte Android-Projekt im Ordner `android/` – inklusive `AndroidManifest.xml` mit **Standard-Launcher-Funktion (`CATEGORY_HOME`)**.

## 1. Voraussetzungen lokal auf Ihrem Computer
- **Node.js** (Version 20 oder neuer)
- **JDK 21** (z. B. Eclipse Temurin JDK 21)
- **Android Studio** (aktuelle Version mit Android SDK)
- Eine dauerhaft gehostete HTTPS-Adresse Ihres Milo-Help.me-Servers (z. B. über **Deploy / Cloud Run**), damit **Fernhilfe (WebSocket)** und **InTouch (KI-Gespräch & Stimme)** auch in der Android-App funktionieren.

## 2. Backend-Adresse verbinden & Android-Projekt synchronisieren
Setzen Sie in Ihrer lokalen `.env` die feste HTTPS-Adresse Ihres deployed Servers:

```bash
VITE_BACKEND_URL="https://ihre-milohelp-url.run.app"
```

Bauen und synchronisieren Sie danach das Web-Bundle in das Android-Projekt:

```bash
npm install
npm run android:sync
```

Alternativ können Sie die App auch direkt auf die Live-URL zeigen lassen:

```bash
CAPACITOR_SERVER_URL="https://ihre-milohelp-url.run.app" npx cap sync android
```

## 3. In Android Studio öffnen & signiertes `.aab` erstellen
1. Öffnen Sie das Android-Projekt in Android Studio:
   ```bash
   npm run android:open
   ```
   *(oder in Android Studio über **File → Open** den Ordner `android/` auswählen)*
2. Prüfen Sie unter `android/app/build.gradle` die `applicationId` (Standard: `me.milohelp.launcher`), `versionCode` und `versionName`.
3. Erstellen Sie das Play-Store-Paket über **Build → Generate Signed App Bundle / APK → Android App Bundle (.aab)**.
4. Bewahren Sie Ihre Keystore-Datei (`.jks`) und Passwörter sicher auf – sie werden für alle zukünftigen Updates benötigt.

## 4. Im Google Play Store veröffentlichen
1. Melden Sie sich in der **Google Play Console** (`https://play.google.com/console`) an.
2. Erstellen Sie eine neue App (**Milo Help.me — Senioren-Launcher**), hinterlegen Sie ein App-Icon (512 × 512 px), Screenshots und eine **Datenschutzerklärung (URL)**.
3. Deklarieren Sie die verwendeten Berechtigungen:
   - **Kamera** (`CAMERA`): Einfache Kamera-Funktion für Senioren
   - **Mikrofon** (`RECORD_AUDIO`): Sprachgespräche mit InTouch
4. Laden Sie das signierte `.aab` zuerst im Track **Geschlossener Test** hoch (für neue persönliche Konten: mind. 12 Tester für 14 Tage) und beantragen Sie anschließend die Freigabe für die Produktion.

## 5. Als Standard-Launcher auf dem Senioren-Smartphone festlegen
Nach der Installation auf einem Android-Smartphone:
1. Öffnen Sie **Einstellungen → Apps → Standard-Apps → Start-App (Launcher)**.
2. Wählen Sie **Milo Help.me** aus. Ab sofort startet Milo Help.me automatisch bei jedem Druck auf die Home-Taste.
