import { voiceNoteFileName, type MicErrorKind } from "@components/features/ChatInput/recordingFormat"
import { nativePlugin } from "./platform"

type RavenVoicePlugin = {
    start(): Promise<void>
    level(): Promise<{ level: number }>
    stop(): Promise<{ path: string }>
    remove(): Promise<void>
}

const voice = nativePlugin<RavenVoicePlugin>("RavenVoice")

/** A native take the page's recorder can meter, stop into a File, or throw away. */
export type NativeCapture = {
    level: () => Promise<number>
    stop: () => Promise<File | null>
    cancel: () => Promise<void>
}

/** Plugin rejections are the words the recorder already shows toasts for. */
export const nativeMicError = (error: unknown): MicErrorKind => {
    const message = (error as { message?: string } | null)?.message ?? ""
    if (message.includes("blocked")) return "blocked"
    if (message.includes("missing")) return "missing"
    if (message.includes("busy")) return "busy"
    return "unknown"
}

/** Reads the recorded file through the WebView's file route. */
export const readVoiceFile = async (path: string): Promise<File | null> => {
    const { Capacitor } = await import("@capacitor/core")
    const response = await fetch(Capacitor.convertFileSrc(path))
    // Status 0 is a success here: Capacitor's iOS route answers audio without an HTTP status.
    if (!response.ok && response.status !== 0) return null
    const blob = await response.blob()
    if (!blob.size) return null
    return new File([blob], voiceNoteFileName(new Date(), "m4a"), { type: blob.type || "audio/mp4" })
}

/** Opens the mic. Rejects with a message `nativeMicError` understands. */
export const openNativeCapture = async (): Promise<NativeCapture> => {
    const { plugin } = await voice()
    await plugin.start()
    return {
        level: async () => (await plugin.level()).level || 0,
        stop: async () => {
            const { path } = await plugin.stop()
            try {
                return path ? await readVoiceFile(path) : null
            } finally {
                await plugin.remove().catch(() => { })
            }
        },
        cancel: () => plugin.remove().then(() => { }, () => { }),
    }
}
