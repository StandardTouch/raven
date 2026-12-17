import AppIntents
import WidgetKit

struct UnreadIntent: WidgetConfigurationIntent {
    static var title: LocalizedStringResource = "Unread"
    static var description = IntentDescription("How many conversations are waiting, and the latest of them.")

    @Parameter(title: "Appearance", default: .system)
    var appearance: WidgetAppearance
}

struct LatestIntent: WidgetConfigurationIntent {
    static var title: LocalizedStringResource = "Latest"
    static var description = IntentDescription("The newest message, beside the clock.")

    @Parameter(title: "Appearance", default: .system)
    var appearance: WidgetAppearance
}

struct WidgetConversation: AppEntity {
    var id: String
    var title: String

    static var typeDisplayRepresentation = TypeDisplayRepresentation(name: "Conversation")
    static var defaultQuery = WidgetConversationQuery()

    var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(title)") }
}

struct WidgetConversationQuery: EntityQuery {
    func entities(for identifiers: [WidgetConversation.ID]) async throws -> [WidgetConversation] {
        WidgetStore.load().channels.filter { identifiers.contains($0.id) }.map { WidgetConversation(id: $0.id, title: $0.title) }
    }

    func suggestedEntities() async throws -> [WidgetConversation] {
        WidgetStore.load().channels.map { WidgetConversation(id: $0.id, title: $0.title) }
    }
}

struct ConversationIntent: WidgetConfigurationIntent {
    static var title: LocalizedStringResource = "Conversation"
    static var description = IntentDescription("One conversation you want on the Home Screen.")

    @Parameter(title: "Conversation")
    var conversation: WidgetConversation?

    @Parameter(title: "Appearance", default: .system)
    var appearance: WidgetAppearance
}
