import type { FrappeConfig } from "frappe-react-sdk"
import { toast } from "sonner"
import { parseVoiceJson } from "@lib/voiceNote"
import _ from "@lib/translate"
import { commitStagedSend, type PostClient } from "@stores/messages/messageSender"
import { channelMessagesStore } from "@stores/messages/store"
import type { Message } from "@raven/types/common/Message"
import { forgetVoiceClip, heldVoiceClip } from "./voiceHold"

type Uploader = FrappeConfig["file"]

const replySnapshot = (message: Message | undefined) =>
    typeof message?.replied_message_details === "string" ? message.replied_message_details : undefined

/** Retry a voice note whose upload failed: the recording is still on the phone. */
export const retryHeldVoice = async (fileApi: Uploader, client: PostClient, channelID: string, batchId: string) => {
    const clip = heldVoiceClip(batchId)
    const shown = channelMessagesStore.getOptimisticMessages(channelID, batchId)
    const owner = shown[0]?.owner
    if (!clip || !owner) return
    channelMessagesStore.retryOptimisticSend(channelID, batchId)
    try {
        const uploaded = await fileApi.uploadFile(clip.file, { doctype: "Raven Message", isPrivate: true })
        const message = uploaded.data.message
        const voice = parseVoiceJson(shown[0]?.json) ?? { duration: clip.seconds, waveform: [] }
        const reply = shown.find((item) => item.linked_message)
        commitStagedSend(client, {
            channelID,
            batchId,
            owner,
            content: "",
            files: [{
                file_url: message.file_url,
                file_size: message.file_size ?? clip.file.size,
                voice,
            }],
            linkedMessage: reply?.linked_message ?? undefined,
            repliedMessageDetails: replySnapshot(reply),
            sendSilently: clip.sendSilently,
        })
        const url = clip.url
        forgetVoiceClip(batchId)
        requestAnimationFrame(() => URL.revokeObjectURL(url))
    } catch {
        channelMessagesStore.failOptimisticSend(channelID, batchId)
        toast.error(_("Your voice note couldn't be sent"))
    }
}
