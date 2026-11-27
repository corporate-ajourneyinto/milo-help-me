import Foundation
import AVFoundation
import Capacitor

@objc(NativeTtsPlugin)
public class NativeTtsPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "NativeTtsPlugin"
    public let jsName = "NativeTts"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "speak", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
    ]

    private let synthesizer = AVSpeechSynthesizer()

    private func germanVoices() -> [AVSpeechSynthesisVoice] {
        return AVSpeechSynthesisVoice.speechVoices()
            .filter { $0.language.lowercased().hasPrefix("de") }
            .sorted { $0.identifier < $1.identifier }
    }

    private func selectVoice(for voiceId: String?) -> AVSpeechSynthesisVoice? {
        let voices = germanVoices()
        guard !voices.isEmpty else {
            return AVSpeechSynthesisVoice(language: "de-DE")
        }
        guard let id = voiceId?.trimmingCharacters(in: .whitespacesAndNewlines), !id.isEmpty else {
            return AVSpeechSynthesisVoice(language: "de-DE") ?? voices.first
        }

        let slot: Int
        if id.caseInsensitiveCompare("Zephyr") == .orderedSame {
            slot = 1
        } else if id.caseInsensitiveCompare("Puck") == .orderedSame {
            slot = 2
        } else {
            slot = 0
        }
        return voices[slot % voices.count]
    }

    @objc func speak(_ call: CAPPluginCall) {
        let text = (call.getString("text") ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty else {
            call.resolve()
            return
        }

        let rateInput = call.getFloat("rate") ?? 0.9
        let pitchInput = call.getFloat("pitch") ?? 1.0
        let voiceId = call.getString("voiceId")

        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            do {
                let session = AVAudioSession.sharedInstance()
                try session.setCategory(.playback, mode: .spokenAudio, options: [.duckOthers])
                try session.setActive(true)
            } catch {
                // Continue even if audio session category change fails
            }

            if self.synthesizer.isSpeaking {
                self.synthesizer.stopSpeaking(at: .immediate)
            }

            let utterance = AVSpeechUtterance(string: text)
            utterance.voice = self.selectVoice(for: voiceId)
            // Map Android/Web speech rate (~0.85..1.0) onto natural iOS AVSpeechUtterance rate (~0.45..0.55)
            let mappedRate = AVSpeechUtteranceDefaultSpeechRate * max(0.75, min(1.2, rateInput))
            utterance.rate = max(AVSpeechUtteranceMinimumSpeechRate, min(AVSpeechUtteranceMaximumSpeechRate, mappedRate))
            utterance.pitchMultiplier = max(0.5, min(2.0, pitchInput))
            self.synthesizer.speak(utterance)
            call.resolve()
        }
    }

    @objc func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            self?.synthesizer.stopSpeaking(at: .immediate)
            call.resolve()
        }
    }
}
