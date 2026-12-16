const PREFETCH_LIMIT = 2

/**
 * Downloads site voice notes a few at a time. A file already queued is not
 * downloaded again; a failed download can be asked for again.
 */
export const createVoicePrefetch = (load: (file: string) => Promise<unknown>, limit = PREFETCH_LIMIT) => {
    const queue: Array<() => void> = []
    const jobs = new Map<string, Promise<void>>()
    let active = 0

    const pump = () => {
        while (active < limit && queue.length > 0) {
            active += 1
            queue.shift()?.()
        }
    }

    return (file: string): Promise<void> => {
        const existing = jobs.get(file)
        if (existing) return existing
        let start!: () => void
        const promise = new Promise<void>((resolve) => {
            start = () => {
                load(file).then(() => undefined, () => { jobs.delete(file) }).finally(() => {
                    active -= 1
                    resolve()
                    pump()
                })
            }
        })
        jobs.set(file, promise)
        queue.push(start)
        pump()
        return promise
    }
}

/** A site file the media cache can hold. A local recording is already on the phone. */
export const shouldPrefetchVoice = (file: string) => /\/files\//.test(file)

const warm = createVoicePrefetch(async (file) => {
    const { downloadToCache } = await import("./download")
    await downloadToCache(file, `voice:${file}`)
})

/** Puts a voice note in the on-disk media cache before anyone taps play. Native only. */
export const prefetchVoice = (file: string): Promise<void> => {
    if (!import.meta.env.VITE_NATIVE || !shouldPrefetchVoice(file)) return Promise.resolve()
    return warm(file)
}
