import { describe, expect, it } from "vitest"
import { localVoiceFile } from "./voiceHold"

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
