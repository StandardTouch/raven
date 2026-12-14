import { StrictMode, type ReactNode } from "react"
import { createRoot, type Root } from "react-dom/client"
import type { FrappeConfig } from "frappe-react-sdk"
import { ThemeProvider } from "@components/theme-provider"
import { setActiveSite } from "@lib/site"
import { bootFromCache, loadBoot, translationsReady } from "./appBoot"
import { NativeSocket } from "./nativeSocket"
import { BootErrorScreen } from "./BootErrorScreen"
import { onRequestError, reloginAt, setSessionLostHandler, setTokenRefreshedHandler, startSession, type ActiveSession } from "./session"
import { signIn, tokenStore } from "./auth"
import { pendingNotice, pendingRelogin } from "./pending"
import { FIXED_SITE_URL, loadSites, probeSite, refreshSite, saveSite, setDefaultSite, wipeAccountData, type Site } from "./sites"
import { versionAtLeast, versionMismatch } from "./version"
import { hideNativeSplash } from "./splash"
import { initNativePush } from "./push"

// A site that does not answer holds boot for its timeouts. Past this the page says so and
// offers the way out. Longer than a healthy open on a slow network, shorter than the first timeout.
const SLOW_BOOT_MS = 6000
let slowBoot: ReturnType<typeof setTimeout> | undefined
let root: Root | undefined
const render = (node: ReactNode) => {
    clearTimeout(slowBoot)
    root ??= createRoot(document.getElementById("root")!)
    root.render(
        <StrictMode>
            <ThemeProvider>{node}</ThemeProvider>
        </StrictMode>,
    )
    hideNativeSplash()
}

// A share that opened the picker waits until a site opens; the bridge then follows the pending path.
const stashColdShare = async () => {
    const [{ stashIncomingShare, SHARE_TARGET_PATH }, { pendingPath }] = await Promise.all([import("./shareIn"), import("./pending")])
    if (await stashIncomingShare()) await pendingPath.set(SHARE_TARGET_PATH)
}

// Same rule as the sdk: the site origin, with the port swapped for a bench's socket port.
// Only a plain-http site is a bench; hosted sites proxy socket.io on their own origin.
const socketUrl = (origin: string) => {
    const url = new URL(origin)
    if (import.meta.env.VITE_SOCKET_PORT && url.protocol === "http:") url.port = import.meta.env.VITE_SOCKET_PORT
    return url.origin
}

const noteVersion = async (site: Site) => {
    if (versionMismatch(site.ravenVersion, __RAVEN_VERSION__)) {
        await pendingNotice.set(JSON.stringify({ kind: "mismatch", site: site.ravenVersion, app: __RAVEN_VERSION__ }))
        return
    }
    const version = await import("@capacitor/app").then((m) => m.App.getInfo()).then((info) => info.version).catch(() => "0")
    if (site.minAppVersion && !versionAtLeast(version, site.minAppVersion)) await pendingNotice.set(JSON.stringify({ kind: "update" }))
}

/** Probe the fixed site and sign in when there is no session. Null when that cannot finish. */
const connectFixedSite = async (): Promise<Site | "unreachable" | "unavailable"> => {
    if (await pendingRelogin.take()) await wipeAccountData(FIXED_SITE_URL)
    const result = await probeSite(FIXED_SITE_URL)
    if ("error" in result) return result.error === "unreachable" ? "unreachable" : "unavailable"
    if (!(await tokenStore.get(result.site.url))) {
        try {
            await signIn(result.site.url, result.site.clientId)
        } catch {
            return "unavailable"
        }
    }
    await saveSite(result.site)
    await setDefaultSite(result.site.url)
    await noteVersion(result.site)
    return result.site
}

/** The fixed site opens straight away. A live session is reused; otherwise the browser sign-in runs. */
const boot = async () => {
    document.documentElement.classList.add("native")
    const host = new URL(FIXED_SITE_URL).host
    let site = (await loadSites()).find((saved) => saved.url === FIXED_SITE_URL)
    let session: ActiveSession | "rejected" | null = site ? await startSession(site) : null
    if (session === "rejected") return reloginAt(FIXED_SITE_URL)
    if (!session) {
        await stashColdShare()
        const opened = await connectFixedSite()
        if (typeof opened === "string") return render(<BootErrorScreen status={opened} host={host} />)
        site = opened
        session = await startSession(site)
        if (session === "rejected") return reloginAt(FIXED_SITE_URL)
        if (!session) return render(<BootErrorScreen status="unavailable" host={host} />)
    }
    slowBoot = setTimeout(() => render(<BootErrorScreen status="connecting" host={host} />), SLOW_BOOT_MS)
    // A dead session signs the same site in again rather than dropping to the picker.
    setSessionLostHandler(() => { reloginAt(session.site.url) })
    // Storage keys and URLs are scoped from here on; boot needs the token.
    setActiveSite(session.site.url, session.getToken)
    // Site files load through the media proxy, which turns everything away until it has the session.
    const mediaSession = import("./media").then((m) => m.setMediaSession(session.getToken())).catch(() => { })
    // With a cached boot the app opens at once, and the site's answer lands behind it.
    const cached = bootFromCache()
    const fresh = loadBoot()
    if (!cached) {
        const status = await fresh
        if (status === "unauthorized") return reloginAt(session.site.url)
        if (status !== "ok") return render(<BootErrorScreen status={status} host={new URL(session.site.url).host} />)
    }
    // Loaded only now: App's module graph reads boot and scoped storage keys at import.
    const { default: App } = await import("../App")
    const socket = new NativeSocket({ url: socketUrl(session.site.url), namespace: session.site.sitename, origin: session.site.url }, session.getToken)
    setTokenRefreshedHandler((token) => { socket.setToken(token); void import("./media").then((m) => m.setMediaSession(token)) })
    socket.start().catch(() => { })
    await Promise.all([mediaSession, translationsReady()])
    render(<App native={{ url: session.site.url, siteName: session.site.sitename, getToken: session.getToken, onRequestError, socket: socket as unknown as FrappeConfig["socket"] }} />)
    initNativePush()
    // An app opened from the cache still answers to a revoked session.
    if (cached) void fresh.then((status) => { if (status === "unauthorized") void reloginAt(session.site.url) })
    void refreshSite(session.site)
    void import("./media").then((m) => m.watchMediaCache()).catch(() => { })
}

// A failure before anything rendered would leave the launch screen up with nothing to tap.
export const bootNative = () => boot().catch(() => { if (!root) render(<BootErrorScreen status="unavailable" host="" />) })
