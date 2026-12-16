import { describe, expect, it, vi } from "vitest"
import { createVoicePrefetch, shouldPrefetchVoice } from "./voicePrefetch"

const flush = () => new Promise((resolve) => setTimeout(resolve, 0))

describe("shouldPrefetchVoice", () => {
    it("accepts a site file and skips a local recording", () => {
        expect(shouldPrefetchVoice("/private/files/note.m4a")).toBe(true)
        expect(shouldPrefetchVoice("https://erp.example/files/note.m4a")).toBe(true)
        expect(shouldPrefetchVoice("blob:http://localhost/clip")).toBe(false)
    })
})

describe("createVoicePrefetch", () => {
    it("downloads two notes at a time and skips one already queued", async () => {
        const release: Array<() => void> = []
        const load = vi.fn(() => new Promise<void>((done) => { release.push(done) }))
        const prefetch = createVoicePrefetch(load, 2)
        const first = prefetch("/files/a.m4a")
        prefetch("/files/b.m4a")
        prefetch("/files/a.m4a")
        prefetch("/files/c.m4a")
        expect(load).toHaveBeenCalledTimes(2)
        expect(first).toBe(prefetch("/files/a.m4a"))
        release[0]()
        await flush()
        expect(load).toHaveBeenCalledTimes(3)
        release[1]()
        release[2]()
        await flush()
    })

    it("asks again after a download fails", async () => {
        const load = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue(undefined)
        const prefetch = createVoicePrefetch(load, 1)
        await prefetch("/files/a.m4a")
        await prefetch("/files/a.m4a")
        expect(load).toHaveBeenCalledTimes(2)
    })
})
