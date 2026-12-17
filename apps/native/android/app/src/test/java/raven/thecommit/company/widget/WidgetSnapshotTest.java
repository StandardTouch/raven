package raven.thecommit.company.widget;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import org.junit.Test;

public class WidgetSnapshotTest {
    private static final String ONE = "{\"unread\":1,\"lines\":[{\"id\":\"ada\",\"title\":\"Ada\",\"body\":\"Hello\",\"at\":1,\"path\":\"/dm-channel/ada\"}],\"channels\":[{\"id\":\"ada\",\"title\":\"Ada\",\"body\":\"Hello\",\"at\":1,\"path\":\"/dm-channel/ada\"}]}";

    @Test
    public void parseKeepsTheUnreadLine() {
        WidgetSnapshot snapshot = WidgetSnapshot.parse(ONE);
        assertEquals(1, snapshot.unread);
        assertEquals("Ada", snapshot.lines.get(0).title);
        assertEquals("/dm-channel/ada", snapshot.lines.get(0).path);
    }

    @Test
    public void recordRaisesTheCountOncePerConversation() {
        WidgetSnapshot snapshot = WidgetSnapshot.parse(ONE);
        WidgetSnapshot added = snapshot.recorded("north", "Northwind", "Review this", "/desk/north", 2);
        assertEquals(2, added.unread);
        assertEquals("north", added.lines.get(0).id);
        WidgetSnapshot again = added.recorded("north", "Northwind", "Updated", "/desk/north", 3);
        assertEquals(2, again.unread);
        assertEquals("Updated", again.lines.get(0).body);
        assertEquals(1, count(again, "north"));
    }

    @Test
    public void parseCapsTheLists() {
        StringBuilder channels = new StringBuilder("[");
        for (int index = 0; index < 40; index++) {
            if (index > 0) channels.append(',');
            channels.append("{\"id\":\"").append(index).append("\",\"title\":\"c\",\"body\":\"b\",\"at\":0,\"path\":\"/\"}");
        }
        channels.append(']');
        WidgetSnapshot snapshot = WidgetSnapshot.parse("{\"unread\":0,\"lines\":[],\"channels\":" + channels + "}");
        assertEquals(30, snapshot.channels.size());
    }

    @Test
    public void badJsonIsIgnored() {
        assertNull(WidgetSnapshot.parse("not json"));
        assertNull(WidgetSnapshot.parse(null));
    }

    @Test
    public void appPathStripsTheSitePrefix() {
        assertEquals("/dm-channel/ada", WidgetSnapshot.appPath("https://example.com/raven/dm-channel/ada/"));
        assertEquals("/", WidgetSnapshot.appPath("https://example.com/raven/"));
        assertEquals("/", WidgetSnapshot.appPath(null));
    }

    @Test
    public void appearanceFollowsTheChoice() {
        assertEquals(WidgetPalette.LIGHT, WidgetPalette.resolve("light", true));
        assertEquals(WidgetPalette.DARK, WidgetPalette.resolve("dark", false));
        assertEquals(WidgetPalette.DARK, WidgetPalette.resolve("system", true));
        assertEquals(WidgetPalette.LIGHT, WidgetPalette.resolve("system", false));
    }

    private static int count(WidgetSnapshot snapshot, String id) {
        int found = 0;
        for (WidgetSnapshot.Line line : snapshot.lines) if (id.equals(line.id)) found++;
        return found;
    }
}
