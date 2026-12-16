import { useContext, useEffect, useRef, useState } from "react"
import { FrappeContext, type FrappeConfig } from "frappe-react-sdk"
import type { VoiceNoteMeta } from "@lib/voiceNote"
import type { OutgoingFile } from "@stores/messages/messageSender"
import { measureVoiceNote } from "./measureVoiceNote"
import { forgetVoiceClip, holdVoiceClip, keepLocalPlayback, localVoiceFile } from "./voiceHold"

type Uploaded = { status: "uploaded"; fileID: string; fileURL: string; fileSize: number }

export type VoiceUpload = { status: "uploading" } | Uploaded | { status: "failed" }

export type VoiceDraft = {
    file: File
    /** Object URL for local review playback. */
    url: string
    /** undefined while measuring; null when the browser couldn't decode the clip. */
    voice: VoiceNoteMeta | null | undefined
    /** Recorder's elapsed time, the fallback length when decoding fails. */
    seconds: number
    upload: VoiceUpload
}

const toOutgoing = (draft: VoiceDraft, uploaded: Uploaded): OutgoingFile => ({
    file_url: uploaded.fileURL,
    file_size: uploaded.fileSize,
    // Undecodable here is still a voice note: the recorder's length and a flat waveform.
    voice: draft.voice ?? { duration: draft.seconds, waveform: [] },
})

type ShownVoice = { batchId: string; sendSilently?: boolean }

type VoiceHandoff = {
    /** Puts the clip in the chat immediately. */
    show: (file: OutgoingFile) => ShownVoice
    /** The file is on the server: send the message that is already on screen. */
    commit: (file: OutgoingFile) => void
    /** The upload failed after the bubble was shown. */
    fail: () => void
    /** Close the recorder. The upload keeps going. */
    close: () => void
}

/**
 * A recorded clip between Stop and Send: measures it and uploads it in the
 * background. Send puts the note in the chat at once and commits when the
 * upload lands — even after the composer is gone. A discarded clip's upload
 * is deleted.
 */
export const useVoiceDraft = () => {
    const { file: fileApi, db } = useContext(FrappeContext) as FrappeConfig
    // The ref is the source of truth (uploads and decodes can land after unmount); state mirrors it for rendering.
    const draftRef = useRef<VoiceDraft | null>(null)
    const [draft, setDraft] = useState<VoiceDraft | null>(null)
    const [sending, setSending] = useState(false)
    // Send pressed before the upload landed: committed once it has.
    const pendingSend = useRef<{ deliver: (file: OutgoingFile) => void; fail: () => void } | null>(null)
    const mounted = useRef(true)
    // Clips whose upload must be deleted once it lands (discarded, or composer gone).
    const abandoned = useRef(new WeakSet<File>())

    const commit = (next: VoiceDraft | null) => {
        draftRef.current = next
        if (mounted.current) setDraft(next)
    }

    const patch = (file: File, change: Partial<VoiceDraft>) => {
        const current = draftRef.current
        if (!current || current.file !== file) return
        commit({ ...current, ...change })
        tryDeliver()
    }

    const release = (current: VoiceDraft, deleteUpload: boolean, revokeUrl: boolean) => {
        if (revokeUrl) {
            const url = current.url
            if (deleteUpload) URL.revokeObjectURL(url)
            else requestAnimationFrame(() => URL.revokeObjectURL(url))
        }
        if (!deleteUpload) return
        if (current.upload.status === "uploaded") void db.deleteDoc("File", current.upload.fileID)
        else abandoned.current.add(current.file)
    }

    // Clear the ref now: the composer may unmount before the next render, and its
    // cleanup must not delete (or re-release) a clip already sent or discarded.
    const finishWith = (deleteUpload: boolean, revokeUrl = true) => {
        if (draftRef.current) release(draftRef.current, deleteUpload, revokeUrl)
        pendingSend.current = null
        commit(null)
        if (mounted.current) setSending(false)
    }

    /** Sends once Send was pressed and the upload is in. The waveform must not hold it. */
    const tryDeliver = () => {
        const current = draftRef.current
        const pending = pendingSend.current
        if (!current || !pending || current.upload.status !== "uploaded") return
        // Play keeps this recording. The bubble's address becomes the server file.
        const keep = keepLocalPlayback(current.upload.fileURL, current.url)
        pending.deliver(toOutgoing(current, current.upload))
        finishWith(false, !keep)
    }

    const upload = (file: File) => {
        patch(file, { upload: { status: "uploading" } })
        fileApi
            .uploadFile(file, { doctype: "Raven Message", isPrivate: true })
            .then((res) => {
                const uploaded: Uploaded = { status: "uploaded", fileID: res.data.message.name, fileURL: res.data.message.file_url, fileSize: res.data.message.file_size ?? file.size }
                if (abandoned.current.has(file)) {
                    void db.deleteDoc("File", uploaded.fileID)
                    return
                }
                patch(file, { upload: uploaded })
            })
            .catch(() => {
                const pending = pendingSend.current
                pendingSend.current = null
                if (pending) {
                    pending.fail()
                    if (draftRef.current?.file === file) commit(null)
                    return
                }
                if (!mounted.current) return
                setSending(false)
                patch(file, { upload: { status: "failed" } })
            })
    }

    const prepare = (file: File, seconds: number) => {
        commit({ file, url: URL.createObjectURL(file), voice: undefined, seconds, upload: { status: "uploading" } })
        upload(file)
        void measureVoiceNote(file).then((voice) => patch(file, { voice }))
    }

    /**
     * Show the note in the chat now. Commit when the upload lands (a failed upload is retried).
     * The recorder closes immediately; the upload finishes on its own.
     */
    const send = (handoff: VoiceHandoff) => {
        const current = draftRef.current
        if (!current || pendingSend.current) return
        const shown = handoff.show(localVoiceFile({
            url: current.url,
            size: current.file.size,
            seconds: current.seconds,
            voice: current.voice,
        }))
        holdVoiceClip(shown.batchId, {
            file: current.file,
            url: current.url,
            seconds: current.seconds,
            sendSilently: shown.sendSilently,
        })
        pendingSend.current = {
            deliver: (file) => {
                forgetVoiceClip(shown.batchId)
                handoff.commit(file)
            },
            fail: handoff.fail,
        }
        setSending(true)
        if (current.upload.status === "failed") upload(current.file)
        tryDeliver()
        handoff.close()
    }

    const discard = () => finishWith(true)

    // Leaving abandons an unsent clip; one already sent on its way finishes on its own.
    useEffect(() => {
        mounted.current = true
        return () => {
            mounted.current = false
            if (draftRef.current && !pendingSend.current) release(draftRef.current, true, true)
        }
    }, [])

    return { draft, sending, prepare, send, discard }
}
