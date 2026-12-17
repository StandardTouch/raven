import Foundation

/// One conversation the widgets can show. Written by the app, and updated by a push.
struct WidgetLine: Codable, Equatable, Identifiable {
    var id: String
    var title: String
    var body: String
    var at: TimeInterval
    var path: String
}

/// What every widget reads. `lines` are the unread previews; `channels` fill the picker.
struct WidgetSnapshot: Codable, Equatable {
    var unread: Int
    var lines: [WidgetLine]
    var channels: [WidgetLine]

    static let empty = WidgetSnapshot(unread: 0, lines: [], channels: [])

    static let sample = WidgetSnapshot(
        unread: 2,
        lines: [
            WidgetLine(id: "ada", title: "Ada", body: "The invoice is ready", at: 0, path: "/"),
            WidgetLine(id: "north", title: "Northwind", body: "Can you review this", at: 0, path: "/"),
        ],
        channels: []
    )

    func channel(_ id: String) -> WidgetLine? {
        channels.first { $0.id == id } ?? lines.first { $0.id == id }
    }
}

/// Shared with the app and the notification extension through the app group.
enum WidgetStore {
    static let suite = "group.com.raven.stouch"
    private static let key = "widgetSnapshot"
    private static let lineCap = 6
    private static let channelCap = 30

    static func load() -> WidgetSnapshot {
        guard let data = defaults?.data(forKey: key),
              let snapshot = try? JSONDecoder().decode(WidgetSnapshot.self, from: data) else { return .empty }
        return snapshot
    }

    /// The app's own unread list. Replaces whatever a push guessed.
    static func replace(_ snapshot: WidgetSnapshot) {
        var next = snapshot
        next.lines = Array(next.lines.prefix(lineCap))
        next.channels = Array(next.channels.prefix(channelCap))
        save(next)
    }

    /// A message arrived while the app was away. The same conversation updates in place.
    static func record(id: String, title: String, body: String, path: String) {
        guard !id.isEmpty else { return }
        var snapshot = load()
        if !snapshot.lines.contains(where: { $0.id == id }) { snapshot.unread += 1 }
        let line = WidgetLine(id: id, title: title, body: body, at: Date().timeIntervalSince1970, path: path)
        snapshot.lines.removeAll { $0.id == id }
        snapshot.lines.insert(line, at: 0)
        snapshot.lines = Array(snapshot.lines.prefix(lineCap))
        if let index = snapshot.channels.firstIndex(where: { $0.id == id }) { snapshot.channels[index] = line }
        save(snapshot)
    }

    /// `/raven/dm-channel/x` from a push becomes the route the app opens.
    static func appPath(_ messageURL: String?) -> String {
        guard let messageURL, let url = URL(string: messageURL) else { return "/" }
        let prefix = "/raven"
        var path = url.path
        if path == prefix { return "/" }
        if path.hasPrefix(prefix + "/") { path = String(path.dropFirst(prefix.count)) }
        if path.count > 1 && path.hasSuffix("/") { path.removeLast() }
        return path.isEmpty ? "/" : path
    }

    static func link(_ path: String) -> URL? {
        var parts = URLComponents()
        parts.scheme = "raven"
        parts.host = "open"
        parts.queryItems = [URLQueryItem(name: "path", value: path)]
        return parts.url
    }

    private static var defaults: UserDefaults? { UserDefaults(suiteName: suite) }

    private static func save(_ snapshot: WidgetSnapshot) {
        guard let data = try? JSONEncoder().encode(snapshot) else { return }
        defaults?.set(data, forKey: key)
    }
}
