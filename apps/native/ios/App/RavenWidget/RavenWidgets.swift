import SwiftUI
import WidgetKit

struct UnreadProvider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> WidgetEntry { sample(.system) }

    func snapshot(for configuration: UnreadIntent, in context: Context) async -> WidgetEntry {
        context.isPreview ? sample(configuration.appearance) : live(configuration.appearance, nil)
    }

    func timeline(for configuration: UnreadIntent, in context: Context) async -> Timeline<WidgetEntry> {
        Timeline(entries: [live(configuration.appearance, nil)], policy: .after(Date().addingTimeInterval(30 * 60)))
    }
}

struct LatestProvider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> WidgetEntry { sample(.system) }
    func snapshot(for configuration: LatestIntent, in context: Context) async -> WidgetEntry {
        context.isPreview ? sample(configuration.appearance) : live(configuration.appearance, nil)
    }
    func timeline(for configuration: LatestIntent, in context: Context) async -> Timeline<WidgetEntry> {
        Timeline(entries: [live(configuration.appearance, nil)], policy: .after(Date().addingTimeInterval(30 * 60)))
    }
}

struct ConversationProvider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> WidgetEntry { sample(.system) }
    func snapshot(for configuration: ConversationIntent, in context: Context) async -> WidgetEntry {
        context.isPreview ? sample(configuration.appearance) : live(configuration.appearance, configuration.conversation?.id)
    }
    func timeline(for configuration: ConversationIntent, in context: Context) async -> Timeline<WidgetEntry> {
        Timeline(entries: [live(configuration.appearance, configuration.conversation?.id)], policy: .after(Date().addingTimeInterval(30 * 60)))
    }
}

private func sample(_ appearance: WidgetAppearance) -> WidgetEntry {
    WidgetEntry(date: .now, appearance: appearance, snapshot: .sample, pinned: nil)
}

private func live(_ appearance: WidgetAppearance, _ pinned: String?) -> WidgetEntry {
    WidgetEntry(date: .now, appearance: appearance, snapshot: WidgetStore.load(), pinned: pinned)
}

struct UnreadWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "raven.unread", intent: UnreadIntent.self, provider: UnreadProvider()) { entry in
            UnreadWidgetView(entry: entry)
        }
        .configurationDisplayName("Unread")
        .description("Unread conversations, and the latest message.")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}

struct LatestWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "raven.latest", intent: LatestIntent.self, provider: LatestProvider()) { entry in
            LatestWidgetView(entry: entry)
        }
        .configurationDisplayName("Latest")
        .description("The newest message on the Lock Screen.")
        .supportedFamilies([.accessoryCircular, .accessoryRectangular, .accessoryInline])
    }
}

struct ConversationWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "raven.conversation", intent: ConversationIntent.self, provider: ConversationProvider()) { entry in
            ConversationWidgetView(entry: entry)
        }
        .configurationDisplayName("Conversation")
        .description("One conversation, with its last message.")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}

@main
struct RavenWidgets: WidgetBundle {
    var body: some Widget {
        UnreadWidget()
        LatestWidget()
        ConversationWidget()
    }
}
