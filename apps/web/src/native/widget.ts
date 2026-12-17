import { getMessageTeaser } from "@utils/messageUtils"
import type { ChannelListItem, DMChannelListItem } from "@raven/types/common/ChannelListItem"
import { channelStore } from "@stores/channels/store"
import { channelUnreadStore } from "@stores/unread/store"
import { unreadThreadsStore } from "@stores/threads/unreadStore"
import { usersStore } from "@stores/usersStore"
import { listenNative } from "./platform"
import { ravenShell } from "./shell"

export type WidgetLine = { id: string; title: string; body: string; at: number; path: string }

export type WidgetSnapshot = { unread: number; lines: WidgetLine[]; channels: WidgetLine[] }

type Listed = ChannelListItem | DMChannelListItem

const titleOf = (channel: Listed, names: Map<string, string>) => {
    if (channel.is_direct_message) {
        const peer = (channel as DMChannelListItem).peer_user_id
        return (peer && names.get(peer)) || channel.channel_name
    }
    return channel.channel_name
}

const pathOf = (channel: Listed) => {
    const name = encodeURIComponent(channel.name)
    if (channel.is_direct_message) return `/dm-channel/${name}`
    if (channel.workspace) return `/${encodeURIComponent(channel.workspace)}/${name}`
    return `/notifications/${name}`
}

const atOf = (stamp?: string | null) => {
    if (!stamp) return 0
    const parsed = Date.parse(stamp.replace(" ", "T"))
    return Number.isFinite(parsed) ? parsed / 1000 : 0
}

const lineOf = (channel: Listed, names: Map<string, string>): WidgetLine => ({
    id: channel.name,
    title: titleOf(channel, names),
    body: getMessageTeaser(channel.last_message_details) || "Message",
    at: atOf(channel.last_message_timestamp),
    path: pathOf(channel),
})

/** Unread conversations for the widgets, plus a short list the picker can offer. */
export const widgetSnapshot = (
    channels: Listed[],
    unread: (id: string) => number,
    threads: number,
    names: Map<string, string>,
): WidgetSnapshot => {
    const open = channels.filter((channel) => !channel.is_archived)
    const byRecent = (a: Listed, b: Listed) => (b.last_message_timestamp ?? "").localeCompare(a.last_message_timestamp ?? "")
    const waiting = open.filter((channel) => !channel.muted && unread(channel.name) > 0).sort(byRecent)
    return {
        unread: waiting.length + threads,
        lines: waiting.slice(0, 6).map((channel) => lineOf(channel, names)),
        channels: [...open].sort(byRecent).slice(0, 30).map((channel) => lineOf(channel, names)),
    }
}

/** A widget tap (`raven://open?path=/dm-channel/x`) is the route to open. */
export const widgetPath = (url: string): string | null => {
    let parsed: URL
    try { parsed = new URL(url) } catch { return null }
    if (parsed.protocol !== "raven:" || parsed.hostname !== "open") return null
    const path = parsed.searchParams.get("path")
    if (!path?.startsWith("/")) return null
    return path
}

const openWidget = (url: string, open: (path: string) => void) => {
    const path = widgetPath(url)
    if (path && path !== window.location.pathname) open(path)
}

/** A widget tap opens its conversation. A cold start is the launch URL; a warm one is appUrlOpen. */
export const subscribeWidgetTaps = (open: (path: string) => void): (() => void) => {
    void import("@capacitor/app").then(({ App }) => App.getLaunchUrl()).then((launch) => {
        if (launch?.url) openWidget(launch.url, open)
    }).catch(() => { })
    return listenNative(async () => (await import("@capacitor/app")).App.addListener("appUrlOpen", ({ url }) => {
        openWidget(url, open)
    }))
}

let sent = ""

/** Writes the current unread list for the home-screen widgets. Skips a repeat of the same list. */
export const syncWidget = () => {
    if (!import.meta.env.VITE_NATIVE || !channelStore.isLoaded()) return
    const names = new Map([...usersStore.getSnapshot()].map(([id, user]) => [id, user.full_name || user.name]))
    const snapshot = widgetSnapshot(
        [...channelStore.getChannels(), ...channelStore.getDMChannels()],
        (id) => channelUnreadStore.getState(id).count,
        unreadThreadsStore.getCount(),
        names,
    )
    const encoded = JSON.stringify(snapshot)
    if (encoded === sent) return
    sent = encoded
    void ravenShell().then(({ plugin }) => plugin.setWidget({ snapshot: encoded })).catch(() => { sent = "" })
}
