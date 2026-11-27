# iOS Cloud-Build & TestFlight Anleitung (ohne eigenen Mac) — Milo Help.me

Das komplette iOS-Projekt (`ios/`), beide nativen Swift-Plugins (`NativeTtsPlugin.swift` & `NativeDevicePlugin.swift`), die `Info.plist`, das 1024×1024-App-Icon und die fertige **GitHub-Actions-Pipeline** (`.github/workflows/ios-testflight.yml`) sind bereits vollständig eingerichtet.

**iOS Bundle ID:** `me.milohelp.app`  
**Version:** `1.0.0`  
**Backend-URL:** `https://ais-pre-saornn2yzlsnsgcphnoxcp-272021606316.europe-west2.run.app`

---

## Schritt 1: Erster Test-Build sofort (ohne Apple-Account)

1. Lade dieses Projekt in ein privates oder öffentliches **GitHub-Repository** hoch (`git push origin main`).
2. Öffne auf GitHub den Tab **Actions → iOS Cloud Build & TestFlight (Milo Help.me)**.
3. Klicke auf **Run workflow** und belasse den Modus auf **`verify`**.
4. GitHub startet automatisch einen **Cloud-Mac (`macos-15`)**, baut Web-App + Capacitor iOS + Swift-Plugins und prüft, dass das gesamte iOS-Projekt fehlerfrei kompiliert.

---

## Schritt 2: Signierte `.ipa` & automatischer TestFlight-Upload (Apple Developer Account)

Sobald du die App auf echten iPhones über **TestFlight** testen oder im **Apple App Store** veröffentlichen möchtest:

### A. In Apple Developer & App Store Connect (einmalig)
1. **App ID anlegen** (*developer.apple.com → Certificates, Identifiers & Profiles → Identifiers*):
   - Bundle ID: **`me.milohelp.app`**
2. **App in App Store Connect anlegen** (*appstoreconnect.apple.com → Meine Apps → +*):
   - Plattform: iOS · Name: **Milo Help.me** · Bundle ID: `me.milohelp.app`
3. **Apple Distribution Zertifikat (`.p12`) erstellen** (funktioniert auch unter Windows mit OpenSSL):
   - Zertifikats-Signieranforderung (CSR) erzeugen, im Apple Portal als **Apple Distribution** signieren lassen, `.cer` herunterladen und zusammen mit dem privaten Schlüssel als `dist_cert.p12` exportieren.
4. **App Store Provisioning Profile (`.mobileprovision`) erstellen:**
   - Für App ID `me.milohelp.app` + das obige *Apple Distribution*-Zertifikat herunterladen.
5. **App Store Connect API Key (`.p8`) anlegen** (*App Store Connect → Benutzer und Zugriffe → Integrationen → App Store Connect-API*):
   - Rolle: *App-Manager* · Key-Datei `AuthKey_XXXX.p8` herunterladen sowie **Key ID** und **Issuer ID** notieren.

### B. Dateien unter Windows in Base64 umwandeln (PowerShell)
```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("dist_cert.p12")) | Set-Clipboard
# bzw. für .mobileprovision und AuthKey_XXXX.p8
```

### C. 7 Secrets in GitHub eintragen (*Repository → Settings → Secrets and variables → Actions*)

| Secret-Name | Inhalt |
| :--- | :--- |
| `APPLE_CERTIFICATE_BASE64` | Base64-Text deiner `dist_cert.p12` |
| `APPLE_CERTIFICATE_PASSWORD` | Passwort deiner `dist_cert.p12` |
| `APPLE_PROVISIONING_PROFILE_BASE64` | Base64-Text deiner `.mobileprovision`-Datei |
| `APPLE_TEAM_ID` | Deine 10-stellige Apple Team ID (z. B. `AB12CD34EF`) |
| `APP_STORE_CONNECT_API_KEY_ID` | Key ID aus App Store Connect |
| `APP_STORE_CONNECT_ISSUER_ID` | Issuer ID aus App Store Connect |
| `APP_STORE_CONNECT_API_KEY_BASE64` | Base64-Text deiner `AuthKey_XXXX.p8` |

### D. TestFlight-Build starten
- Auf GitHub unter **Actions → iOS Cloud Build & TestFlight → Run workflow** den Modus **`testflight`** auswählen.
- Nach ca. 4–6 Minuten erscheint **Milo Help.me** automatisch in **App Store Connect → TestFlight** (und die fertige `.ipa` steht zusätzlich als Download-Artifact bereit).

---

## Tipp für Senioren auf iPhone & iPad (iOS-Launcher-Ersatz)

Da Apple Drittanbieter-Startbildschirme nicht erlaubt, richtest du Milo Help.me auf dem iPhone/iPad am besten so ein:
1. **Einstellungen → Bedienungshilfen → Geführter Zugriff** einschalten und einen 4-stelligen Angehörigen-Code festlegen.
2. **Milo Help.me** öffnen und **3× schnell auf die Seitentaste** tippen → Milo bleibt dauerhaft im Vordergrund, ohne dass versehentlich gewechselt oder etwas verstellt werden kann.
3. Alternativ bietet iOS 17+ unter **Bedienungshilfen → Unterstützender Zugriff** eine noch größere System-Ansicht, in der nur Milo Help.me freigegeben wird.
