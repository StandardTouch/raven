import { describe, expect, it } from "vitest"
import type { ChannelListItem } from "@raven/types/common/ChannelListItem"
import { widgetPath, widgetSnapshot } from "./widget"

const channel = (name: string, overrides: Partial<ChannelListItem> = {}): ChannelListItem => ({
    name,
    channel_name: name,
    type: "Public",
    channel_description: "",
    is_direct_message: 0,
    is_self_message: 0,
    is_archived: 0,
    creation: "",
    owner: "ada",
    workspace: "desk",
    member_id: "m",
    is_admin: 0,
    allow_notifications: 1,
    muted: 0,
    last_message_timestamp: "2026-06-10 10:00:00.000000",
    last_message_details: JSON.stringify({ content: `hello ${name}`, message_type: "Text" }),
    ...overrides,
})

describe("widgetSnapshot", () => {
    it("counts unmuted unread conversations and keeps the newest first", () => {
        const older = channel("older", { last_message_timestamp: "2026-06-10 09:00:00.000000" })
        const newer = channel("newer", { last_message_timestamp: "2026-06-10 11:00:00.000000" })
        const quiet = channel("quiet", { muted: 1 })
        const snapshot = widgetSnapshot([older, newer, quiet], (id) => (id === "quiet" ? 0 : 1), 1, new Map())
        expect(snapshot.unread).toBe(3)
        expect(snapshot.lines.map((line) => line.id)).toEqual(["newer", "older"])
        expect(snapshot.channels.map((line) => line.id)).toContain("quiet")
        expect(snapshot.lines[0].path).toBe("/desk/newer")
        expect(snapshot.lines[0].body).toBe("hello newer")
    })
})

describe("widgetPath", () => {
    it("reads the route a widget tap carries", () => {
        expect(widgetPath("raven://open?path=/dm-channel/ada")).toBe("/dm-channel/ada")
        expect(widgetPath("https://example.com/dm-channel/ada")).toBeNull()
        expect(widgetPath("raven://open?path=dm-channel/ada")).toBeNull()
    })
})
