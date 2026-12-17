package raven.thecommit.company.widget;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.Intent;
import android.os.Bundle;
import android.view.View;
import android.widget.RadioButton;
import android.widget.RadioGroup;
import androidx.appcompat.app.AppCompatActivity;
import java.util.List;
import raven.thecommit.company.R;

/** Appearance, and for the conversation widget the chat it shows. */
public class WidgetConfigureActivity extends AppCompatActivity {
    private int widgetId = AppWidgetManager.INVALID_APPWIDGET_ID;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setResult(RESULT_CANCELED);
        widgetId = getIntent().getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId);
        if (widgetId == AppWidgetManager.INVALID_APPWIDGET_ID) { finish(); return; }
        setContentView(R.layout.widget_configure);
        setTitle(title());
        checkAppearance();
        if (WidgetStore.CONVERSATION.equals(kind())) showConversations();
        findViewById(R.id.widget_save).setOnClickListener(view -> save());
    }

    private String kind() {
        String name = getComponentName().getClassName();
        if (name.endsWith("LatestConfigure")) return WidgetStore.LATEST;
        if (name.endsWith("ConversationConfigure")) return WidgetStore.CONVERSATION;
        return WidgetStore.UNREAD;
    }

    private String title() {
        if (WidgetStore.LATEST.equals(kind())) return getString(R.string.widget_latest);
        if (WidgetStore.CONVERSATION.equals(kind())) return getString(R.string.widget_conversation);
        return getString(R.string.widget_unread);
    }

    private void checkAppearance() {
        String current = WidgetStore.appearance(this, widgetId);
        int id = "light".equals(current) ? R.id.widget_appearance_light : "dark".equals(current) ? R.id.widget_appearance_dark : R.id.widget_appearance_system;
        ((RadioGroup) findViewById(R.id.widget_appearance)).check(id);
    }

    private void showConversations() {
        findViewById(R.id.widget_conversation_heading).setVisibility(View.VISIBLE);
        List<WidgetSnapshot.Line> channels = WidgetStore.load(this).channels;
        if (channels.isEmpty()) {
            findViewById(R.id.widget_conversation_empty).setVisibility(View.VISIBLE);
            return;
        }
        RadioGroup group = findViewById(R.id.widget_conversation_group);
        group.setVisibility(View.VISIBLE);
        String selected = WidgetStore.conversation(this, widgetId);
        for (WidgetSnapshot.Line line : channels) group.addView(option(line, selected));
    }

    private RadioButton option(WidgetSnapshot.Line line, String selected) {
        RadioButton button = new RadioButton(this);
        button.setId(View.generateViewId());
        button.setText(line.title.isEmpty() ? line.id : line.title);
        button.setTag(line.id);
        button.setChecked(line.id.equals(selected));
        return button;
    }

    private void save() {
        WidgetStore.saveOptions(this, widgetId, appearance(), conversation());
        Intent result = new Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId);
        setResult(Activity.RESULT_OK, result);
        finish();
    }

    private String appearance() {
        int checked = ((RadioGroup) findViewById(R.id.widget_appearance)).getCheckedRadioButtonId();
        if (checked == R.id.widget_appearance_light) return "light";
        if (checked == R.id.widget_appearance_dark) return "dark";
        return "system";
    }

    private String conversation() {
        RadioGroup group = findViewById(R.id.widget_conversation_group);
        int checked = group.getCheckedRadioButtonId();
        if (checked == -1) return WidgetStore.conversation(this, widgetId);
        Object tag = group.findViewById(checked).getTag();
        return tag == null ? "" : tag.toString();
    }
}
