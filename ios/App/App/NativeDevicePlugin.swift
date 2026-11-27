import Foundation
import UIKit
import AVFoundation
import AudioToolbox
import CoreLocation
import CoreMotion
import Network
import Speech
import Capacitor

@objc(NativeDevicePlugin)
public class NativeDevicePlugin: CAPPlugin, CAPBridgedPlugin, CLLocationManagerDelegate {
    public let identifier = "NativeDevicePlugin"
    public let jsName = "NativeDevice"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getDeviceStatus", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setScreenBrightness", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "adjustVolume", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setTorch", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "playFindPhoneRing", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getInstalledApps", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "launchApp", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getStepCount", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "requestActivityPermission", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "startVoiceDictation", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "getCurrentLocation", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openNavigation", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openSystemAlarms", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openSystemWifiSettings", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "openSystemSoundSettings", returnType: CAPPluginReturnPromise),
    ]

    private let pathMonitor = NWPathMonitor()
    private let monitorQueue = DispatchQueue(label: "me.milohelp.network.monitor")
    private var currentNetworkType: String = "wifi"
    private var currentIsOnline: Bool = true

    private var torchOn: Bool = false
    private var findRingTimer: Timer?
    private var findRingActive: Bool = false

    private let locationManager = CLLocationManager()
    private var pendingLocationCall: CAPPluginCall?
    private let geocoder = CLGeocoder()

    private let pedometer = CMPedometer()

    // Speech dictation state
    private let audioEngine = AVAudioEngine()
    private var recognitionTask: SFSpeechRecognitionTask?
    private var recognitionRequest: SFSpeechAudioBufferRecognitionRequest?

    public override func load() {
        super.load()
        DispatchQueue.main.async {
            UIDevice.current.isBatteryMonitoringEnabled = true
            self.locationManager.delegate = self
            self.locationManager.desiredAccuracy = kCLLocationAccuracyNearestTenMeters
        }

        pathMonitor.pathUpdateHandler = { [weak self] path in
            guard let self = self else { return }
            self.currentIsOnline = (path.status == .satisfied)
            if !self.currentIsOnline {
                self.currentNetworkType = "none"
            } else if path.usesInterfaceType(.wifi) {
                self.currentNetworkType = "wifi"
            } else if path.usesInterfaceType(.cellular) {
                self.currentNetworkType = "cellular"
            } else {
                self.currentNetworkType = "other"
            }
        }
        pathMonitor.start(queue: monitorQueue)
    }

    deinit {
        pathMonitor.cancel()
        stopFindRingInternal()
        _ = setTorchInternal(enabled: false)
    }

    // MARK: - Device Status & Brightness

    @objc func getDeviceStatus(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            UIDevice.current.isBatteryMonitoringEnabled = true
            let rawLevel = UIDevice.current.batteryLevel
            let batteryLevel = rawLevel >= 0 ? Int(round(rawLevel * 100)) : -1
            let state = UIDevice.current.batteryState
            let isCharging = (state == .charging || state == .full)

            let outputVolume = Int(round(AVAudioSession.sharedInstance().outputVolume * 100))
            let brightnessPercent = Int(round(UIScreen.main.brightness * 100))
            let hasFlash = AVCaptureDevice.default(for: .video)?.hasTorch ?? false

            call.resolve([
                "batteryLevel": batteryLevel,
                "isCharging": isCharging,
                "networkType": self.currentNetworkType,
                "isOnline": self.currentIsOnline,
                "mediaVolume": outputVolume,
                "ringVolume": outputVolume,
                "brightnessPercent": max(15, min(100, brightnessPercent)),
                "hasFlash": hasFlash,
                "torchOn": self.torchOn,
                "findRingActive": self.findRingActive,
            ])
        }
    }

    @objc func setScreenBrightness(_ call: CAPPluginCall) {
        let level = CGFloat(call.getFloat("level") ?? 0.7)
        let clamped = max(0.15, min(1.0, level))
        DispatchQueue.main.async {
            UIScreen.main.brightness = clamped
            call.resolve([
                "brightnessPercent": Int(round(clamped * 100))
            ])
        }
    }

    @objc func adjustVolume(_ call: CAPPluginCall) {
        // Apple does not allow App Store apps to programmatically change system volume without hardware buttons.
        let currentPct = Int(round(AVAudioSession.sharedInstance().outputVolume * 100))
        call.reject("Bitte nutzen Sie auf dem iPhone die Lauter-/Leiser-Tasten seitlich am Gerät (aktuell \(currentPct)%).")
    }

    // MARK: - Hardware Camera LED Torch

    private func setTorchInternal(enabled: Bool) -> Bool {
        guard let device = AVCaptureDevice.default(for: .video), device.hasTorch else {
            torchOn = false
            return false
        }
        do {
            try device.lockForConfiguration()
            if enabled {
                try device.setTorchModeOn(level: AVCaptureDevice.maxAvailableTorchLevel)
                torchOn = true
            } else {
                device.torchMode = .off
                torchOn = false
            }
            device.unlockForConfiguration()
            return true
        } catch {
            torchOn = false
            return false
        }
    }

    @objc func setTorch(_ call: CAPPluginCall) {
        let enabled = call.getBool("enabled") ?? false
        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            let supported = self.setTorchInternal(enabled: enabled)
            call.resolve([
                "supported": supported,
                "torchOn": self.torchOn,
            ])
        }
    }

    // MARK: - Find-My-Phone Ring

    private func stopFindRingInternal() {
        findRingTimer?.invalidate()
        findRingTimer = nil
        findRingActive = false
    }

    @objc func playFindPhoneRing(_ call: CAPPluginCall) {
        let enabled = call.getBool("enabled") ?? true
        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            self.stopFindRingInternal()
            guard enabled else {
                call.resolve(["active": false])
                return
            }

            do {
                let session = AVAudioSession.sharedInstance()
                try session.setCategory(.playback, mode: .default)
                try session.setActive(true)
            } catch {
                // Ignore session errors
            }

            let playPulse = {
                AudioServicesPlaySystemSound(1005) // Loud system alarm chime
                AudioServicesPlaySystemSound(kSystemSoundID_Vibrate)
            }
            playPulse()
            self.findRingTimer = Timer.scheduledTimer(withTimeInterval: 1.6, repeats: true) { _ in
                playPulse()
            }
            self.findRingActive = true
            call.resolve(["active": true])
        }
    }

    // MARK: - iOS Approved App Shortcuts (URL Schemes)

    @objc func getInstalledApps(_ call: CAPPluginCall) {
        let candidates: [(id: String, label: String, scheme: String)] = [
            ("whatsapp://", "WhatsApp", "whatsapp://"),
            ("maps://", "Apple Karten", "maps://"),
            ("comgooglemaps://", "Google Maps", "comgooglemaps://"),
            ("mailto:", "E-Mail (Mail)", "mailto:"),
            ("facetime://", "FaceTime", "facetime://"),
            ("dbnavigator://", "DB Navigator", "dbnavigator://"),
        ]

        DispatchQueue.main.async {
            var available: [[String: String]] = []
            for item in candidates {
                if let url = URL(string: item.scheme), UIApplication.shared.canOpenURL(url) {
                    available.append([
                        "packageName": item.id,
                        "label": item.label,
                    ])
                }
            }
            call.resolve(["apps": available])
        }
    }

    @objc func launchApp(_ call: CAPPluginCall) {
        let target = (call.getString("packageName") ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        guard !target.isEmpty, let url = URL(string: target) else {
            call.reject("Ungültige App-Verknüpfung.")
            return
        }
        DispatchQueue.main.async {
            UIApplication.shared.open(url, options: [:]) { success in
                if success {
                    call.resolve()
                } else {
                    call.reject("Diese App ist auf diesem iPhone nicht installiert.")
                }
            }
        }
    }

    // MARK: - Hardware Pedometer (CMPedometer)

    @objc func getStepCount(_ call: CAPPluginCall) {
        let available = CMPedometer.isStepCountingAvailable()
        guard available else {
            call.resolve([
                "steps": 0,
                "sensorAvailable": false,
                "permissionGranted": false,
            ])
            return
        }

        let auth = CMPedometer.authorizationStatus()
        if auth == .denied || auth == .restricted {
            call.resolve([
                "steps": 0,
                "sensorAvailable": true,
                "permissionGranted": false,
            ])
            return
        }

        let startOfDay = Calendar.current.startOfDay(for: Date())
        pedometer.queryPedometerData(from: startOfDay, to: Date()) { data, error in
            if error != nil {
                call.resolve([
                    "steps": 0,
                    "sensorAvailable": true,
                    "permissionGranted": auth == .authorized,
                ])
                return
            }
            let steps = data?.numberOfSteps.intValue ?? 0
            call.resolve([
                "steps": steps,
                "sensorAvailable": true,
                "permissionGranted": true,
            ])
        }
    }

    @objc func requestActivityPermission(_ call: CAPPluginCall) {
        getStepCount(call)
    }

    // MARK: - Native German Speech Dictation (SFSpeechRecognizer)

    @objc func startVoiceDictation(_ call: CAPPluginCall) {
        SFSpeechRecognizer.requestAuthorization { [weak self] speechStatus in
            guard speechStatus == .authorized else {
                call.reject("Bitte erlauben Sie die Spracherkennung in den iPhone-Einstellungen.")
                return
            }
            AVAudioSession.sharedInstance().requestRecordPermission { granted in
                guard granted else {
                    call.reject("Bitte erlauben Sie den Mikrofonzugriff in den iPhone-Einstellungen.")
                    return
                }
                DispatchQueue.main.async {
                    self?.beginDictation(call)
                }
            }
        }
    }

    private func beginDictation(_ call: CAPPluginCall) {
        stopDictationInternal()

        guard let recognizer = SFSpeechRecognizer(locale: Locale(identifier: "de-DE")), recognizer.isAvailable else {
            call.reject("Deutsche Spracherkennung ist momentan nicht verfügbar.")
            return
        }

        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.record, mode: .measurement, options: .duckOthers)
            try session.setActive(true, options: .notifyOthersOnDeactivation)

            let request = SFSpeechAudioBufferRecognitionRequest()
            request.shouldReportPartialResults = true
            self.recognitionRequest = request

            let inputNode = audioEngine.inputNode
            let recordingFormat = inputNode.outputFormat(forBus: 0)
            inputNode.removeTap(onBus: 0)
            inputNode.installTap(onBus: 0, bufferSize: 1024, format: recordingFormat) { buffer, _ in
                request.append(buffer)
            }

            audioEngine.prepare()
            try audioEngine.start()

            var latestText = ""
            var settled = false
            var silenceTimer: Timer?

            let finish: () -> Void = { [weak self] in
                guard !settled else { return }
                settled = true
                silenceTimer?.invalidate()
                self?.stopDictationInternal()
                call.resolve(["text": latestText.trimmingCharacters(in: .whitespacesAndNewlines)])
            }

            // Hard safety cap of 9 seconds
            DispatchQueue.main.asyncAfter(deadline: .now() + 9.0) {
                finish()
            }

            self.recognitionTask = recognizer.recognitionTask(with: request) { result, error in
                if let result = result {
                    latestText = result.bestTranscription.formattedString
                    silenceTimer?.invalidate()
                    silenceTimer = Timer.scheduledTimer(withTimeInterval: 1.8, repeats: false) { _ in
                        finish()
                    }
                    if result.isFinal {
                        finish()
                    }
                } else if error != nil {
                    finish()
                }
            }
        } catch {
            stopDictationInternal()
            call.reject("Mikrofon konnte nicht gestartet werden: \(error.localizedDescription)")
        }
    }

    private func stopDictationInternal() {
        if audioEngine.isRunning {
            audioEngine.stop()
            audioEngine.inputNode.removeTap(onBus: 0)
        }
        recognitionRequest?.endAudio()
        recognitionRequest = nil
        recognitionTask?.cancel()
        recognitionTask = nil
    }

    // MARK: - GPS Location & Reverse Geocoding (CoreLocation)

    @objc func getCurrentLocation(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            self.pendingLocationCall = call
            let status = self.locationManager.authorizationStatus
            switch status {
            case .notDetermined:
                self.locationManager.requestWhenInUseAuthorization()
            case .authorizedWhenInUse, .authorizedAlways:
                self.locationManager.requestLocation()
            case .denied, .restricted:
                self.pendingLocationCall = nil
                call.reject("Standort-Berechtigung wurde abgelehnt. Bitte in den iPhone-Einstellungen erlauben.")
            @unknown default:
                self.pendingLocationCall = nil
                call.reject("Standortdienst ist nicht verfügbar.")
            }
        }
    }

    public func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        guard let call = pendingLocationCall else { return }
        let status = manager.authorizationStatus
        if status == .authorizedWhenInUse || status == .authorizedAlways {
            manager.requestLocation()
        } else if status == .denied || status == .restricted {
            pendingLocationCall = nil
            call.reject("Standort-Berechtigung wurde abgelehnt.")
        }
    }

    public func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        guard let call = pendingLocationCall, let loc = locations.last else { return }
        pendingLocationCall = nil

        geocoder.reverseGeocodeLocation(loc, preferredLocale: Locale(identifier: "de_DE")) { placemarks, _ in
            let pm = placemarks?.first
            let thoroughfare = pm?.thoroughfare ?? ""
            let subThoroughfare = pm?.subThoroughfare ?? ""
            let street = "\(thoroughfare) \(subThoroughfare)".trimmingCharacters(in: .whitespaces)
            let postalCode = pm?.postalCode ?? ""
            let city = pm?.locality ?? pm?.subAdministrativeArea ?? ""
            let country = pm?.country ?? ""

            var parts: [String] = []
            if !street.isEmpty { parts.append(street) }
            let cityPart = "\(postalCode) \(city)".trimmingCharacters(in: .whitespaces)
            if !cityPart.isEmpty { parts.append(cityPart) }
            let formatted = parts.joined(separator: ", ")

            call.resolve([
                "latitude": loc.coordinate.latitude,
                "longitude": loc.coordinate.longitude,
                "accuracy": Int(round(max(0, loc.horizontalAccuracy))),
                "timestamp": Int64(loc.timestamp.timeIntervalSince1970 * 1000),
                "street": street,
                "city": city,
                "postalCode": postalCode,
                "country": country,
                "formattedAddress": formatted,
            ])
        }
    }

    public func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        guard let call = pendingLocationCall else { return }
        pendingLocationCall = nil
        call.reject("GPS-Standort konnte nicht ermittelt werden: \(error.localizedDescription)")
    }

    // MARK: - Apple Maps Navigation & iOS System Settings

    @objc func openNavigation(_ call: CAPPluginCall) {
        let destination = (call.getString("destination") ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let lat = call.getDouble("lat")
        let lng = call.getDouble("lng")

        var urlString = ""
        if let lat = lat, let lng = lng {
            urlString = "http://maps.apple.com/?ll=\(lat),\(lng)&q=Standort"
        } else if !destination.isEmpty, let encoded = destination.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) {
            urlString = "http://maps.apple.com/?daddr=\(encoded)&dirflg=w"
        }

        guard let url = URL(string: urlString) else {
            call.reject("Kein Ziel angegeben.")
            return
        }

        DispatchQueue.main.async {
            UIApplication.shared.open(url, options: [:]) { success in
                if success {
                    call.resolve()
                } else {
                    call.reject("Karten-App konnte nicht geöffnet werden.")
                }
            }
        }
    }

    @objc func openSystemAlarms(_ call: CAPPluginCall) {
        call.reject("Nutzen Sie auf dem iPhone bitte den integrierten Milo-Wecker oben oder die Apple-Uhr-App.")
    }

    @objc func openSystemWifiSettings(_ call: CAPPluginCall) {
        openAppSettings(call)
    }

    @objc func openSystemSoundSettings(_ call: CAPPluginCall) {
        openAppSettings(call)
    }

    private func openAppSettings(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard let url = URL(string: UIApplication.openSettingsURLString) else {
                call.reject("Einstellungen konnten nicht geöffnet werden.")
                return
            }
            UIApplication.shared.open(url, options: [:]) { success in
                if success {
                    call.resolve()
                } else {
                    call.reject("Einstellungen konnten nicht geöffnet werden.")
                }
            }
        }
    }
}
