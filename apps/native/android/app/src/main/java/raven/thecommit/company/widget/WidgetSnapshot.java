package raven.thecommit.company.widget;

import java.net.URI;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** The unread list the widgets draw. The page sends this JSON; a push updates it. */
public final class WidgetSnapshot {
    static final int LINE_CAP = 6;
    static final int CHANNEL_CAP = 30;

    public static final class Line {
        public final String id;
        public final String title;
        public final String body;
        public final double at;
        public final String path;

        public Line(String id, String title, String body, double at, String path) {
            this.id = id == null ? "" : id;
            this.title = title == null ? "" : title;
            this.body = body == null ? "" : body;
            this.at = at;
            this.path = path == null ? "/" : path;
        }
    }

    public static final WidgetSnapshot EMPTY = new WidgetSnapshot(0, Collections.emptyList(), Collections.emptyList());

    public final int unread;
    public final List<Line> lines;
    public final List<Line> channels;

    public WidgetSnapshot(int unread, List<Line> lines, List<Line> channels) {
        this.unread = unread;
        this.lines = lines;
        this.channels = channels;
    }

    /** Null when the page sent something that is not the snapshot. */
    public static WidgetSnapshot parse(String json) {
        if (json == null || json.isEmpty()) return null;
        try {
            JSONObject root = new JSONObject(json);
            return new WidgetSnapshot(
                root.optInt("unread"),
                lines(root.optJSONArray("lines")),
                lines(root.optJSONArray("channels"))
            ).capped();
        } catch (JSONException e) {
            return null;
        }
    }

    public WidgetSnapshot capped() {
        return new WidgetSnapshot(unread, copy(lines, LINE_CAP), copy(channels, CHANNEL_CAP));
    }

    /** A message for a conversation already listed replaces that line. A new one raises the count. */
    public WidgetSnapshot recorded(String id, String title, String body, String path, double at) {
        if (id == null || id.isEmpty()) return this;
        Line line = new Line(id, title, body, at, path);
        List<Line> nextLines = new ArrayList<>();
        nextLines.add(line);
        boolean known = false;
        for (Line existing : lines) {
            if (id.equals(existing.id)) known = true;
            else nextLines.add(existing);
        }
        List<Line> nextChannels = new ArrayList<>();
        for (Line existing : channels) nextChannels.add(id.equals(existing.id) ? line : existing);
        return new WidgetSnapshot(known ? unread : unread + 1, copy(nextLines, LINE_CAP), nextChannels);
    }

    public Line find(String id) {
        if (id == null) return null;
        for (Line line : channels) if (id.equals(line.id)) return line;
        for (Line line : lines) if (id.equals(line.id)) return line;
        return null;
    }

    public String toJson() {
        try {
            JSONObject root = new JSONObject();
            root.put("unread", unread);
            root.put("lines", array(lines));
            root.put("channels", array(channels));
            return root.toString();
        } catch (JSONException e) {
            return "{\"unread\":0,\"lines\":[],\"channels\":[]}";
        }
    }

    /** `https://site/raven/dm-channel/x/` from a push becomes the route the app opens. */
    public static String appPath(String messageUrl) {
        if (messageUrl == null || messageUrl.isEmpty()) return "/";
        try {
            String path = new URI(messageUrl).getPath();
            if (path == null || path.isEmpty() || "/raven".equals(path)) return "/";
            if (path.startsWith("/raven/")) path = path.substring("/raven".length());
            if (path.length() > 1 && path.endsWith("/")) path = path.substring(0, path.length() - 1);
            return path.isEmpty() ? "/" : path;
        } catch (Exception e) {
            return "/";
        }
    }

    private static List<Line> lines(JSONArray array) throws JSONException {
        List<Line> lines = new ArrayList<>();
        if (array == null) return lines;
        for (int index = 0; index < array.length(); index++) {
            JSONObject item = array.getJSONObject(index);
            lines.add(new Line(item.optString("id"), item.optString("title"), item.optString("body"), item.optDouble("at"), item.optString("path", "/")));
        }
        return lines;
    }

    private static List<Line> copy(List<Line> lines, int cap) {
        List<Line> copy = new ArrayList<>();
        for (Line line : lines) {
            if (copy.size() == cap) break;
            copy.add(line);
        }
        return copy;
    }

    private static JSONArray array(List<Line> lines) throws JSONException {
        JSONArray array = new JSONArray();
        for (Line line : lines) {
            JSONObject item = new JSONObject();
            item.put("id", line.id);
            item.put("title", line.title);
            item.put("body", line.body);
            item.put("at", line.at);
            item.put("path", line.path);
            array.put(item);
        }
        return array;
    }
}
