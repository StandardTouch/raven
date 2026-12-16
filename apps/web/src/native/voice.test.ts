import { afterEach, describe, expect, it, vi } from "vitest"
import { nativeMicError, readVoiceFile } from "./voice"

vi.mock("@capacitor/core", () => ({ Capacitor: { convertFileSrc: (uri: string) => uri } }))

describe("nativeMicError", () => {
    const error = (message: string) => Object.assign(new Error(message), { message })

    it("maps the plugin's rejection words", () => {
        expect(nativeMicError(error("blocked"))).toBe("blocked")
        expect(nativeMicError(error("missing"))).toBe("missing")
        expect(nativeMicError(error("busy"))).toBe("busy")
        expect(nativeMicError(error("unknown"))).toBe("unknown")
        expect(nativeMicError("nope")).toBe("unknown")
    })
})

describe("readVoiceFile", () => {
    afterEach(() => vi.unstubAllGlobals())
    const answer = (status: number, bytes = "audio") => ({
        ok: status >= 200 && status < 300,
        status,
        blob: async () => new Blob([bytes], { type: "audio/mp4" }),
    })

    it("keeps a clip iOS answers without an HTTP status", async () => {
        vi.stubGlobal("fetch", vi.fn(async () => answer(0)))
        const file = await readVoiceFile("/tmp/voice.m4a")
        expect(file && [file.type, file.size, file.name.endsWith(".m4a")]).toEqual(["audio/mp4", 5, true])
    })

    it("drops a route that refuses the file or returns nothing", async () => {
        vi.stubGlobal("fetch", vi.fn(async () => answer(404)))
        expect(await readVoiceFile("/tmp/missing.m4a")).toBeNull()
        vi.stubGlobal("fetch", vi.fn(async () => answer(200, "")))
        expect(await readVoiceFile("/tmp/empty.m4a")).toBeNull()
    })
})
