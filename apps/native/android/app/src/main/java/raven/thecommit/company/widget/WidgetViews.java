package raven.thecommit.company.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.res.Configuration;
import android.net.Uri;
import android.os.Bundle;
import android.widget.RemoteViews;
import raven.thecommit.company.MainActivity;
import raven.thecommit.company.R;

/** Draws the three widgets from the stored snapshot. */
public final class WidgetViews {
    private WidgetViews() {}

    public static void refresh(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        update(context, manager, ids(context, manager, UnreadWidget.class), WidgetStore.UNREAD);
        update(context, manager, ids(context, manager, LatestWidget.class), WidgetStore.LATEST);
        update(context, manager, ids(context, manager, ConversationWidget.class), WidgetStore.CONVERSATION);
    }

    public static void update(Context context, AppWidgetManager manager, int[] widgetIds, String kind) {
        if (widgetIds == null) return;
        for (int widgetId : widgetIds) bind(context, manager, widgetId, kind);
    }

    private static void bind(Context context, AppWidgetManager manager, int widgetId, String kind) {
        boolean night = night(context);
        WidgetPalette palette = WidgetPalette.resolve(WidgetStore.appearance(context, widgetId), night);
        WidgetSnapshot snapshot = WidgetStore.load(context);
        RemoteViews views = WidgetStore.UNREAD.equals(kind) && wide(manager, widgetId)
            ? unreadWide(context, widgetId, snapshot, palette)
            : card(context, widgetId, kind, snapshot, palette);
        manager.updateAppWidget(widgetId, views);
    }

    private static RemoteViews card(Context context, int widgetId, String kind, WidgetSnapshot snapshot, WidgetPalette palette) {
        int layout = WidgetStore.LATEST.equals(kind) ? R.layout.widget_latest : WidgetStore.CONVERSATION.equals(kind) ? R.layout.widget_conversation : R.layout.widget_unread;
        RemoteViews views = new RemoteViews(context.getPackageName(), layout);
        paint(views, palette);
        WidgetSnapshot.Line line = line(snapshot, kind, WidgetStore.conversation(context, widgetId));
        if (WidgetStore.UNREAD.equals(kind)) count(views, snapshot, palette);
        title(context, views, line, kind, palette);
        views.setTextViewText(R.id.widget_body, body(context, line, kind));
        views.setTextColor(R.id.widget_body, palette.secondary);
        views.setOnClickPendingIntent(R.id.widget_root, open(context, widgetId, line == null ? "/" : line.path, 0));
        return views;
    }

    private static RemoteViews unreadWide(Context context, int widgetId, WidgetSnapshot snapshot, WidgetPalette palette) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_unread_wide);
        paint(views, palette);
        views.setTextColor(R.id.widget_heading, palette.ink);
        views.setTextViewText(R.id.widget_count, Integer.toString(snapshot.unread));
        views.setTextColor(R.id.widget_count, palette.secondary);
        boolean empty = snapshot.lines.isEmpty();
        views.setViewVisibility(R.id.widget_empty, empty ? android.view.View.VISIBLE : android.view.View.GONE);
        views.setTextColor(R.id.widget_empty, palette.secondary);
        row(context, views, widgetId, snapshot, palette, 0, R.id.widget_row_1, R.id.widget_row_1_title, R.id.widget_row_1_body);
        row(context, views, widgetId, snapshot, palette, 1, R.id.widget_row_2, R.id.widget_row_2_title, R.id.widget_row_2_body);
        row(context, views, widgetId, snapshot, palette, 2, R.id.widget_row_3, R.id.widget_row_3_title, R.id.widget_row_3_body);
        views.setOnClickPendingIntent(R.id.widget_root, open(context, widgetId, empty ? "/" : snapshot.lines.get(0).path, 0));
        return views;
    }

    private static void row(Context context, RemoteViews views, int widgetId, WidgetSnapshot snapshot, WidgetPalette palette, int index, int row, int title, int body) {
        boolean shown = index < snapshot.lines.size();
        views.setViewVisibility(row, shown ? android.view.View.VISIBLE : android.view.View.GONE);
        if (!shown) return;
        WidgetSnapshot.Line line = snapshot.lines.get(index);
        views.setTextViewText(title, shown(line.title, context.getString(R.string.widget_message)));
        views.setTextColor(title, palette.ink);
        views.setTextViewText(body, line.body);
        views.setTextColor(body, palette.secondary);
        views.setOnClickPendingIntent(row, open(context, widgetId, line.path, index + 1));
    }

    private static void count(RemoteViews views, WidgetSnapshot snapshot, WidgetPalette palette) {
        views.setTextViewText(R.id.widget_count, Integer.toString(snapshot.unread));
        views.setTextColor(R.id.widget_count, palette.ink);
        views.setTextColor(R.id.widget_label, palette.secondary);
    }

    private static void title(Context context, RemoteViews views, WidgetSnapshot.Line line, String kind, WidgetPalette palette) {
        String text = line == null ? (WidgetStore.CONVERSATION.equals(kind) ? context.getString(R.string.widget_choose) : context.getString(R.string.widget_caught_up_short)) : shown(line.title, context.getString(R.string.widget_message));
        views.setTextViewText(R.id.widget_title, text);
        views.setTextColor(R.id.widget_title, palette.ink);
    }

    private static String body(Context context, WidgetSnapshot.Line line, String kind) {
        if (line == null) return WidgetStore.CONVERSATION.equals(kind) ? context.getString(R.string.widget_choose_hint) : "";
        return line.body;
    }

    private static WidgetSnapshot.Line line(WidgetSnapshot snapshot, String kind, String conversation) {
        if (WidgetStore.CONVERSATION.equals(kind)) {
            WidgetSnapshot.Line pinned = snapshot.find(conversation);
            if (pinned != null) return pinned;
        }
        return snapshot.lines.isEmpty() ? null : snapshot.lines.get(0);
    }

    private static void paint(RemoteViews views, WidgetPalette palette) {
        views.setInt(R.id.widget_root, "setBackgroundResource", palette == WidgetPalette.DARK ? R.drawable.widget_surface_dark : R.drawable.widget_surface_light);
    }

    private static PendingIntent open(Context context, int widgetId, String path, int row) {
        Uri data = Uri.parse("raven://open").buildUpon().appendQueryParameter("path", path == null ? "/" : path).build();
        Intent open = new Intent(context, MainActivity.class).setAction(Intent.ACTION_VIEW).setData(data);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int request = widgetId * 10 + row;
        return PendingIntent.getActivity(context, request, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private static boolean wide(AppWidgetManager manager, int widgetId) {
        Bundle options = manager.getAppWidgetOptions(widgetId);
        return options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH) >= 180;
    }

    private static boolean night(Context context) {
        int mode = context.getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK;
        return mode == Configuration.UI_MODE_NIGHT_YES;
    }

    private static int[] ids(Context context, AppWidgetManager manager, Class<?> provider) {
        return manager.getAppWidgetIds(new ComponentName(context, provider));
    }

    private static String shown(String value, String fallback) {
        return value == null || value.isEmpty() ? fallback : value;
    }
}
