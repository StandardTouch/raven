import { afterEach, describe, expect, it, vi } from "vitest"
import { clearLocalPlaybacks, keepLocalPlayback, localPlaybackUrl, localVoiceFile } from "./voiceHold"

describe("localVoiceFile", () => {
    it("shows the recording length before the waveform is measured", () => {
        const file = localVoiceFile({ url: "blob:clip", size: 12, seconds: 3.5, voice: undefined })
        expect(file).toEqual({ file_url: "blob:clip", file_size: 12, voice: { duration: 3.5, waveform: [] } })
    })

    it("keeps a waveform that is already measured", () => {
        const voice = { duration: 3.5, waveform: [10, 20] }
        expect(localVoiceFile({ url: "blob:clip", size: 12, seconds: 1, voice }).voice).toEqual(voice)
    })
})

describe("keepLocalPlayback", () => {
    afterEach(() => clearLocalPlaybacks())

    it("plays a sent note from the recording still on the phone", () => {
        expect(keepLocalPlayback("/private/files/note.m4a", "blob:clip")).toBe(true)
        expect(localPlaybackUrl("/private/files/note.m4a")).toBe("blob:clip")
    })

    it("ignores a recording that has no server file yet", () => {
        expect(keepLocalPlayback("blob:clip", "blob:clip")).toBe(false)
        expect(localPlaybackUrl("blob:clip")).toBeUndefined()
    })

    it("drops the oldest recording once twenty are kept", () => {
        const revoke = vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => { })
        for (let i = 0; i < 21; i++) keepLocalPlayback(`/private/files/${i}.m4a`, `blob:${i}`)
        expect(localPlaybackUrl("/private/files/0.m4a")).toBeUndefined()
        expect(localPlaybackUrl("/private/files/20.m4a")).toBe("blob:20")
        revoke.mockRestore()
    })
})
