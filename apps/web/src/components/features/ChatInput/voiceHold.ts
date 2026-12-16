import type { VoiceNoteMeta } from "@lib/voiceNote"
import type { OutgoingFile } from "@stores/messages/messageSender"

/** What Send can show before the clip has a server address. */
export const localVoiceFile = (clip: {
    url: string
    size: number
    seconds: number
    voice: VoiceNoteMeta | null | undefined
}): OutgoingFile => ({
    file_url: clip.url,
    file_size: clip.size,
    voice: clip.voice ?? { duration: clip.seconds, waveform: [] },
})

type HeldClip = { file: File; url: string; seconds: number; sendSilently?: boolean }

const clips = new Map<string, HeldClip>()

/** Keep the recording so a failed upload can be retried after the composer is gone. */
export const holdVoiceClip = (batchId: string, clip: HeldClip) => {
    clips.set(batchId, clip)
}

export const heldVoiceClip = (batchId: string) => clips.get(batchId)

/** The file is uploaded: stop tracking the clip. The caller revokes the local URL. */
export const forgetVoiceClip = (batchId: string) => {
    clips.delete(batchId)
}

export const dropVoiceClip = (batchId: string) => {
    const clip = clips.get(batchId)
    clips.delete(batchId)
    if (!clip) return
    const url = clip.url
    requestAnimationFrame(() => URL.revokeObjectURL(url))
}
