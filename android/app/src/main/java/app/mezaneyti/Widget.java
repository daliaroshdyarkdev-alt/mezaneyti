package app.mezaneyti;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.view.View;
import android.widget.RemoteViews;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import org.json.JSONObject;

/** The two home-screen widgets. Texts and sums come from src/lib/snapshot.ts; amounts show only if the user turned them on. */
public final class Widget {
    public static class Small extends AppWidgetProvider {
        @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { m.updateAppWidget(ids, small(c)); }
    }

    public static class Medium extends AppWidgetProvider {
        @Override public void onUpdate(Context c, AppWidgetManager m, int[] ids) { m.updateAppWidget(ids, medium(c)); }
    }

    static void refresh(Context c) {
        AppWidgetManager m = AppWidgetManager.getInstance(c);
        if (m == null) return; // this device has no widgets
        m.updateAppWidget(new ComponentName(c, Small.class), small(c));
        m.updateAppWidget(new ComponentName(c, Medium.class), medium(c));
    }

    private static PendingIntent open(Context c, String action) {
        return PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class).setAction(action), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    /** Follows the app's language, not the phone's. */
    private static void direction(Context c, RemoteViews v) {
        JSONObject w = MainActivity.snapshot(c).optJSONObject("widget");
        v.setInt(R.id.root, "setLayoutDirection", w == null || w.optBoolean("rtl", true) ? View.LAYOUT_DIRECTION_RTL : View.LAYOUT_DIRECTION_LTR);
    }

    private static String label(Context c, String key, int fallback) {
        JSONObject w = MainActivity.snapshot(c).optJSONObject("widget"), l = w == null ? null : w.optJSONObject("labels");
        return l == null ? c.getString(fallback) : l.optString(key, c.getString(fallback));
    }

    private static RemoteViews small(Context c) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_small);
        direction(c, v);
        v.setTextViewText(R.id.add, label(c, "add", R.string.add));
        v.setOnClickPendingIntent(R.id.root, open(c, "do.voice"));
        return v;
    }

    private static RemoteViews medium(Context c) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.widget_medium);
        direction(c, v);
        JSONObject w = MainActivity.snapshot(c).optJSONObject("widget");
        String today = "••••", left = "••••";
        if (w != null && w.optBoolean("amounts")) {
            // The numbers were saved when the app was last open, so a new day or month starts again.
            String day = new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date());
            today = day.equals(w.optString("day")) ? w.optString("today") : w.optString("zero");
            left = day.startsWith(w.optString("month")) ? w.optString("left") : w.optString("zero");
        }
        v.setTextViewText(R.id.today_label, label(c, "today", R.string.today));
        v.setTextViewText(R.id.left_label, label(c, "left", R.string.left));
        v.setTextViewText(R.id.today, today);
        v.setTextViewText(R.id.left, left);
        v.setTextViewText(R.id.voice_text, label(c, "voice", R.string.voice));
        v.setTextViewText(R.id.receipt_text, label(c, "receipt", R.string.receipt));
        v.setTextViewText(R.id.type_text, label(c, "type", R.string.type));
        v.setOnClickPendingIntent(R.id.root, open(c, "open"));
        v.setOnClickPendingIntent(R.id.voice, open(c, "do.voice"));
        v.setOnClickPendingIntent(R.id.receipt, open(c, "do.receipt"));
        v.setOnClickPendingIntent(R.id.type, open(c, "do.type"));
        return v;
    }
}
