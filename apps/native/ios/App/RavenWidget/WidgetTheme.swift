import AppIntents
import SwiftUI

/// Light, dark, or the phone's setting. The colors are the app's own surface and ink.
enum WidgetAppearance: String, AppEnum {
    case system
    case light
    case dark

    static var typeDisplayRepresentation = TypeDisplayRepresentation(name: "Appearance")
    static var caseDisplayRepresentations: [WidgetAppearance: DisplayRepresentation] = [
        .system: "System",
        .light: "Light",
        .dark: "Dark",
    ]
}

/// Espresso surfaces: white / #171717, ink #0f0f0f / #f8f8f8, secondary gray, hairline.
struct WidgetPalette {
    var surface: Color
    var ink: Color
    var secondary: Color
    var line: Color

    static let light = WidgetPalette(
        surface: Color(red: 1, green: 1, blue: 1),
        ink: Color(red: 0x0f / 255, green: 0x0f / 255, blue: 0x0f / 255),
        secondary: Color(red: 0x7c / 255, green: 0x7c / 255, blue: 0x7c / 255),
        line: Color(red: 0xed / 255, green: 0xed / 255, blue: 0xed / 255)
    )

    static let dark = WidgetPalette(
        surface: Color(red: 0x17 / 255, green: 0x17 / 255, blue: 0x17 / 255),
        ink: Color(red: 0xf8 / 255, green: 0xf8 / 255, blue: 0xf8 / 255),
        secondary: Color(red: 0x7a / 255, green: 0x7a / 255, blue: 0x7a / 255),
        line: Color(red: 0x38 / 255, green: 0x38 / 255, blue: 0x38 / 255)
    )

    static func resolve(_ appearance: WidgetAppearance, scheme: ColorScheme) -> WidgetPalette {
        switch appearance {
        case .light: return .light
        case .dark: return .dark
        case .system: return scheme == .dark ? .dark : .light
        }
    }
}
