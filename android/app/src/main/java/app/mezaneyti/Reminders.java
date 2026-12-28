package app.mezaneyti;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import org.json.JSONArray;
import org.json.JSONObject;

/** Shows the notifications planned in src/lib/snapshot.ts, at their time, even if the app is closed or the phone restarted. */
public class Reminders extends BroadcastReceiver {
    private static final int MAX = 8;
    private static final long LATE = 6 * 3600_000L; // phone was off: still useful within this time

    static NotificationManager manager(Context c) { return (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE); }
    static boolean allowed(Context c) { return manager(c).areNotificationsEnabled(); }
    static void clear(Context c) { manager(c).cancelAll(); }

    private static PendingIntent alarm(Context c, int i) {
        return PendingIntent.getBroadcast(c, i, new Intent(c, Reminders.class).setAction("note." + i), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    /** Replaces everything planned before. */
    static void schedule(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        JSONArray notes = notes(c);
        long now = System.currentTimeMillis();
        for (int i = 0; i < MAX; i++) {
            JSONObject n = notes.optJSONObject(i);
            long at = n == null ? 0 : n.optLong("at");
            if (at > now) am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, alarm(c, i));
            else am.cancel(alarm(c, i));
        }
    }

    private static JSONArray notes(Context c) {
        JSONArray a = MainActivity.snapshot(c).optJSONArray("notes");
        return a == null ? new JSONArray() : a;
    }

    @Override public void onReceive(Context c, Intent intent) {
        String a = String.valueOf(intent.getAction());
        JSONArray notes = notes(c);
        if (a.startsWith("note.")) {
            show(c, notes.optJSONObject(Integer.parseInt(a.substring(5))));
            return;
        }
        for (int i = 0; i < notes.length(); i++) show(c, notes.optJSONObject(i)); // missed while the phone was off
        schedule(c);
        Widget.refresh(c);
    }

    private static void show(Context c, JSONObject n) {
        if (n == null) return;
        long at = n.optLong("at"), now = System.currentTimeMillis();
        if (at > now || now - at > LATE || MainActivity.prefs(c).getLong("shown", 0) >= at) return;
        MainActivity.prefs(c).edit().putLong("shown", at).apply();

        JSONObject words = MainActivity.snapshot(c).optJSONObject("words");
        String channel = words == null ? c.getString(R.string.app_name) : words.optString("channel");
        manager(c).createNotificationChannel(new NotificationChannel("reminders", channel, NotificationManager.IMPORTANCE_DEFAULT));
        PendingIntent open = PendingIntent.getActivity(c, 0, new Intent(c, MainActivity.class).setAction("open"), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        // A locked phone shows only the title: the text may contain amounts.
        Notification hidden = new Notification.Builder(c, "reminders").setSmallIcon(R.drawable.ic_wallet).setContentTitle(n.optString("title")).build();
        manager(c).notify(1, new Notification.Builder(c, "reminders").setSmallIcon(R.drawable.ic_wallet).setColor(0xff047857)
            .setContentTitle(n.optString("title")).setContentText(n.optString("text")).setStyle(new Notification.BigTextStyle().bigText(n.optString("text")))
            .setVisibility(Notification.VISIBILITY_PRIVATE).setPublicVersion(hidden)
            .setContentIntent(open).setAutoCancel(true)
            .addAction(new Notification.Action.Builder(null, n.optString("open"), open).build()).build());
    }
}
