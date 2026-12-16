import { useCallback, useContext, useRef, useState } from "react"
import type { Editor } from "@tiptap/react"
import { FrappeContext, type FrappeConfig } from "frappe-react-sdk"
import { useAtom } from "jotai"
import { useIsMobile } from "@hooks/use-mobile"
import type { QuietSendMode } from "@hooks/useQuietHours"
import { useUserCookieData } from "@hooks/useUserCookieData"
import { unlockAudioContext } from "@lib/audioContext"
import { randomUUID } from "@lib/uuid"
import { channelMessagesStore } from "@stores/messages/store"
import { commitStagedSend, stageVoiceSend, type OutgoingFile } from "@stores/messages/messageSender"
import { toast } from "sonner"
import { voicePlaybackStore } from "@stores/voicePlayback/store"
import { replyToMessageAtom } from "@utils/channelAtoms"
import { hapticTick } from "@utils/haptics"
import _ from "@lib/translate"
import { buildReplySnapshot } from "@utils/replySnapshot"
import type { VoiceSendOptions } from "./VoiceComposer"

/** The composer's side of a voice note: opening the recorder, closing it, sending the note. */
export const useVoiceRecording = ({ channelID, editor, quietSendMode, stopTyping, covered }: {
    channelID: string
    editor: Editor | null
    quietSendMode: QuietSendMode
    stopTyping: () => void
    /** The composer is hidden under another layer: its Stop is out of reach. */
    covered: boolean
}) => {
    const { call } = useContext(FrappeContext) as FrappeConfig
    const { name: currentUser } = useUserCookieData()
    const [replyTo, setReplyTo] = useAtom(replyToMessageAtom(channelID))
    const isMobile = useIsMobile()
    const [recording, setRecording] = useState(false)
    // Covered mid-recording: unmounting the recorder discards the take and releases the mic.
    if (covered && recording) setRecording(false)
    // Desktop: where the recorder renders the composer's Send button while it's up.
    const [sendSlot, setSendSlot] = useState<HTMLElement | null>(null)

    // Runs inside the tap: iOS only lets audio start from a user gesture.
    const start = () => {
        unlockAudioContext()
        // The mic would record a voice note that's playing.
        voicePlaybackStore.pause()
        // Before the mic opens: iOS mutes haptics while recording.
        if (isMobile) hapticTick()
        setRecording(true)
    }

    const close = () => {
        setRecording(false)
        // Next frame: the editor is hidden until this render lands, and hidden content can't take focus.
        if (!isMobile) requestAnimationFrame(() => editor?.commands.focus())
    }

    // Captured at Send, so clearing the reply doesn't drop it before the upload finishes.
    const staged = useRef(new Map<string, Omit<Parameters<typeof stageVoiceSend>[0], "files">>())

    /** The note appears in the chat at once, before the upload finishes. */
    const show = useCallback((file: OutgoingFile, options?: VoiceSendOptions) => {
        const batchId = randomUUID()
        const params = {
            channelID,
            batchId,
            owner: currentUser,
            content: "",
            linkedMessage: replyTo?.name,
            repliedMessageDetails: buildReplySnapshot(replyTo),
            sendSilently: options?.sendSilently ?? (quietSendMode === "auto" ? true : undefined),
        }
        staged.current.set(batchId, params)
        stageVoiceSend({ ...params, files: [file] })
        if (replyTo) setReplyTo(null)
        stopTyping()
        return { batchId, sendSilently: params.sendSilently }
    }, [channelID, currentUser, replyTo, setReplyTo, quietSendMode, stopTyping])

    /** The file is on the server: send the bubble that is already on screen. */
    const commit = useCallback((batchId: string, file: OutgoingFile) => {
        const params = staged.current.get(batchId)
        staged.current.delete(batchId)
        if (!params) return
        commitStagedSend(call, { ...params, files: [file] })
    }, [call])

    const fail = useCallback((batchId: string) => {
        staged.current.delete(batchId)
        channelMessagesStore.failOptimisticSend(channelID, batchId)
        toast.error(_("Your voice note couldn't be sent"))
    }, [channelID])

    return { recording, start, close, show, commit, fail, sendSlot, setSendSlot }
}
