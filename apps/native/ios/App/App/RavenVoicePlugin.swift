import AVFoundation
import Capacitor

/// AAC voice notes for the page (contract: apps/web/src/native/voice.ts).
@objc(RavenVoicePlugin)
public class RavenVoicePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "RavenVoicePlugin"
    public let jsName = "RavenVoice"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "level", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "stop", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "remove", returnType: CAPPluginReturnPromise),
    ]
    private let maxSeconds: TimeInterval = 600
    private var recorder: AVAudioRecorder?
    private var file: URL?
    /// The file from the last stop, kept until the page has read it.
    private var finished: URL?

    @objc func start(_ call: CAPPluginCall) {
        AVAudioSession.sharedInstance().requestRecordPermission { granted in
            DispatchQueue.main.async {
                guard granted else { return call.reject("blocked") }
                self.begin(call)
            }
        }
    }

    @objc func level(_ call: CAPPluginCall) {
        DispatchQueue.main.async { call.resolve(["level": self.meter()]) }
    }

    @objc func stop(_ call: CAPPluginCall) {
        DispatchQueue.main.async { call.resolve(["path": self.finish()]) }
    }

    @objc func remove(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.discard()
            call.resolve()
        }
    }

    private func begin(_ call: CAPPluginCall) {
        discard()
        let session = AVAudioSession.sharedInstance()
        guard session.isInputAvailable else { return call.reject("missing") }
        do {
            try session.setCategory(.playAndRecord, mode: .default, options: [.defaultToSpeaker, .allowBluetooth])
            try session.setActive(true)
            let url = FileManager.default.temporaryDirectory.appendingPathComponent("voice-\(Int(Date().timeIntervalSince1970)).m4a")
            let recorder = try AVAudioRecorder(url: url, settings: Self.settings)
            recorder.isMeteringEnabled = true
            guard recorder.record(forDuration: maxSeconds) else {
                try? FileManager.default.removeItem(at: url)
                playThroughSpeaker()
                return call.reject("busy")
            }
            self.recorder = recorder
            file = url
            call.resolve()
        } catch {
            playThroughSpeaker()
            call.reject("busy")
        }
    }

    private func meter() -> Double {
        guard let recorder else { return 0 }
        recorder.updateMeters()
        // peakPower is decibels, -160...0. Linear amplitude is what the web meter scales.
        return min(1, max(0, pow(10, Double(recorder.peakPower(forChannel: 0)) / 20)))
    }

    private func finish() -> String {
        let url = file
        recorder?.stop()
        recorder = nil
        file = nil
        playThroughSpeaker()
        finished = url
        guard let url, bytes(url) > 0 else { return "" }
        return url.path
    }

    private func discard() {
        recorder?.stop()
        recorder = nil
        for url in [file, finished].compactMap({ $0 }) {
            try? FileManager.default.removeItem(at: url)
        }
        file = nil
        finished = nil
        playThroughSpeaker()
    }

    private func bytes(_ url: URL) -> Int {
        (try? url.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0
    }

    /// Recording uses playAndRecord, which then plays notes into the earpiece.
    private func playThroughSpeaker() {
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .default)
    }

    private static let settings: [String: Any] = [
        AVFormatIDKey: kAudioFormatMPEG4AAC,
        AVSampleRateKey: 44_100,
        AVNumberOfChannelsKey: 1,
        AVEncoderBitRateKey: 64_000,
    ]
}
