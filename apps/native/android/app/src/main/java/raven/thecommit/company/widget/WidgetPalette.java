package raven.thecommit.company.widget;

/** Espresso surfaces: white / #171717, ink #0f0f0f / #f8f8f8, secondary gray. */
public final class WidgetPalette {
    public static final WidgetPalette LIGHT = new WidgetPalette(0xFFFFFFFF, 0xFF0F0F0F, 0xFF7C7C7C);
    public static final WidgetPalette DARK = new WidgetPalette(0xFF171717, 0xFFF8F8F8, 0xFF7A7A7A);

    public final int surface;
    public final int ink;
    public final int secondary;

    private WidgetPalette(int surface, int ink, int secondary) {
        this.surface = surface;
        this.ink = ink;
        this.secondary = secondary;
    }

    /** System follows the phone. Light and dark stay put. */
    public static WidgetPalette resolve(String appearance, boolean night) {
        if ("light".equals(appearance)) return LIGHT;
        if ("dark".equals(appearance)) return DARK;
        return night ? DARK : LIGHT;
    }
}
