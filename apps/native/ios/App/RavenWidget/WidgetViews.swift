import SwiftUI
import WidgetKit

struct WidgetEntry: TimelineEntry {
    var date: Date
    var appearance: WidgetAppearance
    var snapshot: WidgetSnapshot
    var pinned: String?
}

struct UnreadWidgetView: View {
    @Environment(\.widgetFamily) private var family
    @Environment(\.colorScheme) private var scheme
    var entry: WidgetEntry

    var body: some View {
        let palette = WidgetPalette.resolve(entry.appearance, scheme: scheme)
        let link = WidgetStore.link(entry.snapshot.lines.first?.path ?? "/")
        Group {
            if family == .systemMedium { medium(palette) } else { small(palette) }
        }
        .containerBackground(palette.surface, for: .widget)
        .widgetURL(link)
    }

    private func small(_ palette: WidgetPalette) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text("\(entry.snapshot.unread)")
                .font(.system(size: 36, weight: .semibold))
                .foregroundStyle(palette.ink)
            Text("unread")
                .font(.caption)
                .foregroundStyle(palette.secondary)
            Spacer(minLength: 0)
            if let line = entry.snapshot.lines.first {
                Text(line.title).font(.caption.weight(.medium)).foregroundStyle(palette.ink).lineLimit(1)
                Text(line.body).font(.caption2).foregroundStyle(palette.secondary).lineLimit(1)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func medium(_ palette: WidgetPalette) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text("Unread").font(.subheadline.weight(.semibold)).foregroundStyle(palette.ink)
                Spacer()
                Text("\(entry.snapshot.unread)").font(.subheadline.weight(.semibold)).foregroundStyle(palette.secondary)
            }
            if entry.snapshot.lines.isEmpty {
                Text("You're caught up").font(.caption).foregroundStyle(palette.secondary)
            } else {
                ForEach(entry.snapshot.lines.prefix(3)) { line in
                    row(line, palette)
                }
            }
            Spacer(minLength: 0)
        }
    }

    private func row(_ line: WidgetLine, _ palette: WidgetPalette) -> some View {
        VStack(alignment: .leading, spacing: 1) {
            Text(line.title).font(.caption.weight(.medium)).foregroundStyle(palette.ink).lineLimit(1)
            Text(line.body).font(.caption2).foregroundStyle(palette.secondary).lineLimit(1)
        }
    }
}

struct LatestWidgetView: View {
    @Environment(\.widgetFamily) private var family
    var entry: WidgetEntry

    var body: some View {
        let line = entry.snapshot.lines.first
        Group {
            if family == .accessoryCircular {
                Text("\(entry.snapshot.unread)").font(.headline)
            } else if family == .accessoryInline {
                Text(line.map { "\($0.title): \($0.body)" } ?? "Caught up")
            } else if let line {
                VStack(alignment: .leading) {
                    Text(line.title).font(.headline).widgetAccentable()
                    Text(line.body).font(.caption).lineLimit(2)
                }
            } else {
                Text("Caught up").font(.headline)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .widgetURL(WidgetStore.link(line?.path ?? "/"))
    }
}

struct ConversationWidgetView: View {
    @Environment(\.widgetFamily) private var family
    @Environment(\.colorScheme) private var scheme
    var entry: WidgetEntry

    var body: some View {
        let palette = WidgetPalette.resolve(entry.appearance, scheme: scheme)
        let line = entry.pinned.flatMap { entry.snapshot.channel($0) } ?? entry.snapshot.lines.first
        VStack(alignment: .leading, spacing: 6) {
            Text(line?.title ?? "Conversation")
                .font(family == .systemMedium ? .headline : .subheadline)
                .fontWeight(.semibold)
                .foregroundStyle(palette.ink)
                .lineLimit(1)
            Text(line?.body ?? "Choose a conversation when you edit the widget.")
                .font(.caption)
                .foregroundStyle(palette.secondary)
                .lineLimit(family == .systemMedium ? 3 : 2)
            Spacer(minLength: 0)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .containerBackground(palette.surface, for: .widget)
        .widgetURL(WidgetStore.link(line?.path ?? "/"))
    }
}
