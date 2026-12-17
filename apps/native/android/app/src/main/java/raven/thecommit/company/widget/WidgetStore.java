package raven.thecommit.company.widget;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import java.util.Map;

/** The snapshot and each widget's appearance, kept for the home screen. */
public final class WidgetStore {
    public static final String UNREAD = "unread";
    public static final String LATEST = "latest";
    public static final String CONVERSATION = "conversation";

    private static final String PREFS = "RavenWidgets";
    private static final String SNAPSHOT = "snapshot";

    private WidgetStore() {}

    public static boolean isOpen(Intent intent) {
        if (intent == null || intent.getData() == null) return false;
        Uri data = intent.getData();
        return "raven".equals(data.getScheme()) && "open".equals(data.getHost());
    }

    public static synchronized void replace(Context context, String json) {
        WidgetSnapshot snapshot = WidgetSnapshot.parse(json);
        if (snapshot == null) return;
        save(context, snapshot);
        WidgetViews.refresh(context);
    }

    /** A push arrived. The page's own list replaces this the next time it is open. */
    public static synchronized void recordPush(Context context, Map<String, String> data) {
        if (data == null) return;
        String id = data.get("channel_id");
        if (id == null || id.isEmpty()) return;
        String body = text(data.get("content"), data.get("push_body"));
        record(context, id, text(data.get("push_title"), "Message"), body, WidgetSnapshot.appPath(data.get("message_url")));
    }

    public static synchronized WidgetSnapshot load(Context context) {
        WidgetSnapshot snapshot = WidgetSnapshot.parse(prefs(context).getString(SNAPSHOT, null));
        return snapshot == null ? WidgetSnapshot.EMPTY : snapshot;
    }

    public static String appearance(Context context, int widgetId) {
        return prefs(context).getString(option(widgetId, "appearance"), "system");
    }

    public static String conversation(Context context, int widgetId) {
        return prefs(context).getString(option(widgetId, "conversation"), null);
    }

    public static synchronized void saveOptions(Context context, int widgetId, String appearance, String conversation) {
        prefs(context).edit()
            .putString(option(widgetId, "appearance"), appearance == null ? "system" : appearance)
            .putString(option(widgetId, "conversation"), conversation == null ? "" : conversation)
            .commit();
        WidgetViews.refresh(context);
    }

    public static synchronized void forget(Context context, int[] widgetIds) {
        SharedPreferences.Editor editor = prefs(context).edit();
        for (int widgetId : widgetIds) {
            editor.remove(option(widgetId, "appearance"));
            editor.remove(option(widgetId, "conversation"));
        }
        editor.commit();
    }

    private static void record(Context context, String id, String title, String body, String path) {
        double at = System.currentTimeMillis() / 1000.0;
        save(context, load(context).recorded(id, title, body, path, at));
        WidgetViews.refresh(context);
    }

    private static void save(Context context, WidgetSnapshot snapshot) {
        prefs(context).edit().putString(SNAPSHOT, snapshot.toJson()).commit();
    }

    private static String text(String value, String fallback) {
        return value == null || value.isEmpty() ? (fallback == null ? "" : fallback) : value;
    }

    private static String option(int widgetId, String name) {
        return name + "." + widgetId;
    }

    private static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }
}
