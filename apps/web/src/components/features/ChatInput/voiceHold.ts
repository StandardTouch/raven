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
    revokePlaybackUrl(clip.url)
}

// Server file address → the recording still on this phone. Play uses it so a note
// you just sent does not wait for the upload to be fetched back.
const localPlaybacks = new Map<string, string>()
const MAX_LOCAL_PLAYBACKS = 20

const revokePlaybackUrl = (url: string) => {
    if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => URL.revokeObjectURL(url))
    else URL.revokeObjectURL(url)
}

/** Remember a sent recording so play can use it instead of the server file. */
export const keepLocalPlayback = (fileUrl: string, blobUrl: string): boolean => {
    if (!fileUrl.includes("/files/") || !blobUrl.startsWith("blob:")) return false
    const previous = localPlaybacks.get(fileUrl)
    if (previous && previous !== blobUrl) revokePlaybackUrl(previous)
    localPlaybacks.delete(fileUrl)
    localPlaybacks.set(fileUrl, blobUrl)
    while (localPlaybacks.size > MAX_LOCAL_PLAYBACKS) {
        const oldest = localPlaybacks.keys().next().value
        if (oldest === undefined) break
        const url = localPlaybacks.get(oldest)
        localPlaybacks.delete(oldest)
        if (url) revokePlaybackUrl(url)
    }
    return true
}

/** The local recording for a server file, when this phone still has it. */
export const localPlaybackUrl = (fileUrl: string) => localPlaybacks.get(fileUrl)

/** Logout: the next account must not play this one's recordings. */
export const clearLocalPlaybacks = () => {
    for (const url of localPlaybacks.values()) revokePlaybackUrl(url)
    localPlaybacks.clear()
}
