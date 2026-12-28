package app.mezaneyti;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.KeyguardManager;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.os.SystemClock;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.provider.MediaStore;
import android.provider.Settings;
import android.speech.RecognizerIntent;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.view.inputmethod.InputMethodManager;
import android.webkit.JavascriptInterface;
import android.webkit.JsResult;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import org.json.JSONObject;

/** Shows the web app from the APK's own files and gives it the phone features listed in src/lib/native.ts. */
public class MainActivity extends Activity {
    // Reserved by Google for apps that serve their own files. The saved data belongs to this address: never change it.
    private static final String HOST = "appassets.androidplatform.net";
    private static final int FILE = 1, VOICE = 2, PHOTO = 3, UNLOCK = 4, NOTIFY = 5;
    private static final long AWAY_MS = 60_000; // ask to unlock again after this long in the background

    private WebView web;
    private View cover;
    private ValueCallback<Uri[]> chooser;
    private File shot;
    private String start = ""; // what a widget or shortcut asked for
    private boolean locked, asking;
    private long leftAt, refusedAt;
    private Runnable unlocked;

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("app", MODE_PRIVATE); }

    static JSONObject snapshot(Context c) {
        try { return new JSONObject(prefs(c).getString("snapshot", "{}")); } catch (Exception e) { return new JSONObject(); }
    }

    private String word(String key, int fallback) {
        JSONObject w = snapshot(this).optJSONObject("words");
        return w == null ? getString(fallback) : w.optString(key, getString(fallback));
    }

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        FrameLayout root = new FrameLayout(this);
        web = new WebView(this);
        root.addView(web);
        root.addView(cover = cover());
        setContentView(root);

        WebView.setWebContentsDebuggingEnabled((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0);
        WebSettings ws = web.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setAllowFileAccess(false);
        ws.setAllowContentAccess(false);
        ws.setTextZoom(100); // the layout already uses readable sizes
        web.addJavascriptInterface(new Bridge(), "MezaneytiNative");
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chrome());

        dark(prefs(this).getBoolean("dark", false));
        locked = lockOn();
        showLock();
        if (state == null) take(getIntent());
        web.loadUrl("https://" + HOST + "/index.html");
    }

    @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); take(i); poke(); }

    private void take(Intent i) {
        String a = i == null || i.getAction() == null ? "" : i.getAction();
        if (a.equals("do.voice") || a.equals("do.receipt") || a.equals("do.type")) start = a.substring(3);
    }

    /** Tell the page there is something to start. It asks for it itself when it first loads. */
    private void poke() { if (!start.isEmpty() && !locked) js("start()"); }

    private void js(String call) { web.evaluateJavascript("window.mez&&mez." + call, null); }

    @Override protected void onStart() {
        super.onStart();
        if (leftAt > 0 && SystemClock.elapsedRealtime() - leftAt > AWAY_MS && lockOn()) { locked = true; showLock(); }
        leftAt = 0;
    }

    @Override protected void onResume() {
        super.onResume();
        Reminders.clear(this);
        // Not right after a cancel: that would trap the user in the PIN screen. The button is still there.
        if (locked && !asking && SystemClock.elapsedRealtime() - refusedAt > 2000) unlock();
        js("changed()"); // the user may be coming back from the phone's settings
    }

    @Override protected void onStop() { super.onStop(); leftAt = SystemClock.elapsedRealtime(); }

    @Override public void onBackPressed() {
        if (locked) { moveTaskToBack(true); return; }
        web.evaluateJavascript("window.mez?mez.back():false", v -> { if (!"true".equals(v)) moveTaskToBack(true); });
    }

    // ---- Lock

    private boolean secure() { return ((KeyguardManager) getSystemService(KEYGUARD_SERVICE)).isDeviceSecure(); }
    private boolean lockOn() { return prefs(this).getBoolean("lock", false) && secure(); }

    private View cover() {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setBackgroundColor(Color.rgb(4, 120, 87));
        box.setClickable(true); // nothing behind it can be tapped
        TextView title = new TextView(this);
        title.setText(word("locked", R.string.locked));
        title.setTextColor(Color.WHITE);
        title.setTextSize(20);
        title.setGravity(Gravity.CENTER);
        Button open = new Button(this);
        open.setText(word("unlock", R.string.unlock));
        open.setOnClickListener(v -> unlock());
        int gap = (int) (24 * getResources().getDisplayMetrics().density);
        box.addView(title);
        LinearLayout.LayoutParams p = new LinearLayout.LayoutParams(-2, -2);
        p.topMargin = gap;
        box.addView(open, p);
        return box;
    }

    private void showLock() {
        cover.setVisibility(locked ? View.VISIBLE : View.GONE);
        web.setVisibility(locked ? View.INVISIBLE : View.VISIBLE);
        // Also keeps the amounts out of the recent-apps picture and screenshots.
        if (lockOn()) getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_SECURE);
    }

    private void unlock() { confirmOwner(() -> { locked = false; showLock(); poke(); }); }

    /** Runs `ok` after the phone's own fingerprint, face or PIN check. */
    private void confirmOwner(Runnable ok) {
        if (!secure()) { ok.run(); return; }
        if (asking) return;
        asking = true;
        unlocked = ok;
        String title = word("unlock", R.string.unlock);
        if (Build.VERSION.SDK_INT < 29) {
            KeyguardManager km = (KeyguardManager) getSystemService(KEYGUARD_SERVICE);
            startActivityForResult(km.createConfirmDeviceCredentialIntent(title, null), UNLOCK);
            return;
        }
        BiometricPrompt.Builder b = new BiometricPrompt.Builder(this).setTitle(title);
        if (Build.VERSION.SDK_INT >= 30) b.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_WEAK | BiometricManager.Authenticators.DEVICE_CREDENTIAL);
        else b.setDeviceCredentialAllowed(true);
        b.build().authenticate(new CancellationSignal(), getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
            @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult r) { confirmed(true); }
            @Override public void onAuthenticationError(int code, CharSequence m) { confirmed(false); }
        });
    }

    private void confirmed(boolean ok) {
        asking = false;
        if (!ok) refusedAt = SystemClock.elapsedRealtime();
        Runnable r = unlocked;
        unlocked = null;
        if (ok && r != null) r.run();
        js("changed()");
    }

    // ---- Photos, voice

    private Intent photoIntent() {
        shot = Files.file(this, "shot.jpg");
        shot.delete();
        Uri out = Files.uri("shot.jpg");
        Intent camera = new Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, out)
            .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION | Intent.FLAG_GRANT_READ_URI_PERMISSION);
        camera.setClipData(ClipData.newRawUri("", out));
        Intent pick = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*");
        return Intent.createChooser(pick, null).putExtra(Intent.EXTRA_INITIAL_INTENTS, new Intent[]{camera});
    }

    private Uri photo(int result, Intent data) {
        if (result != RESULT_OK) return null;
        if (data != null && data.getData() != null) return data.getData();
        return shot != null && shot.length() > 0 ? Files.uri("shot.jpg") : null;
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == FILE && chooser != null) {
            Uri u = photo(result, data);
            chooser.onReceiveValue(u == null ? null : new Uri[]{u});
            chooser = null;
        } else if (request == PHOTO) {
            Uri u = photo(result, data);
            if (u == null) return;
            File copy = Files.file(this, "photo");
            try (InputStream in = getContentResolver().openInputStream(u); OutputStream out = new FileOutputStream(copy)) {
                byte[] buf = new byte[65536];
                for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
            } catch (Exception e) { copy.delete(); } // the page then says the photo can't be opened
            js("photo('/_photo?" + System.currentTimeMillis() + "')");
        } else if (request == VOICE) {
            ArrayList<String> said = data == null ? null : data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
            voice(result == RESULT_OK && said != null && !said.isEmpty() ? said.get(0) : "", "");
        } else if (request == UNLOCK) confirmed(result == RESULT_OK);
    }

    private void voice(String text, String error) { js("voice(" + JSONObject.quote(text) + "," + JSONObject.quote(error) + ")"); }

    @Override public void onRequestPermissionsResult(int request, String[] names, int[] results) {
        super.onRequestPermissionsResult(request, names, results);
        js("changed()");
    }

    private String notifications() {
        if (Build.VERSION.SDK_INT < 33) return Reminders.allowed(this) ? "on" : "off";
        if (Reminders.allowed(this)) return "on";
        return prefs(this).getBoolean("asked", false) ? "off" : "ask";
    }

    private void dark(boolean on) {
        int bg = on ? Color.rgb(2, 6, 23) : Color.rgb(248, 250, 252);
        web.setBackgroundColor(bg);
        getWindow().setStatusBarColor(bg);
        getWindow().setNavigationBarColor(on ? Color.rgb(15, 23, 42) : Color.WHITE);
        web.getRootView().setSystemUiVisibility(on ? 0 : View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
    }

    /** Called by the page, on a background thread. */
    private class Bridge {
        @JavascriptInterface public void print(String name) {
            runOnUiThread(() -> ((PrintManager) getSystemService(PRINT_SERVICE)).print(name, web.createPrintDocumentAdapter(name),
                new PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A4).build()));
        }

        @JavascriptInterface public void share(String name, String mime, String text) {
            String safe = name.replaceAll("[^A-Za-z0-9._-]", "_");
            try (OutputStream out = new FileOutputStream(Files.file(MainActivity.this, safe))) {
                out.write(text.getBytes(StandardCharsets.UTF_8));
            } catch (IOException e) { return; }
            Uri u = Files.uri(safe);
            Intent send = new Intent(Intent.ACTION_SEND).setType(mime).putExtra(Intent.EXTRA_STREAM, u).putExtra(Intent.EXTRA_SUBJECT, safe)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            send.setClipData(ClipData.newRawUri(safe, u));
            runOnUiThread(() -> startActivity(Intent.createChooser(send, null)));
        }

        @JavascriptInterface public void copy(String text) {
            runOnUiThread(() -> ((ClipboardManager) getSystemService(CLIPBOARD_SERVICE)).setPrimaryClip(ClipData.newPlainText("Mezaneyti", text)));
        }

        @JavascriptInterface public void sync(String json) {
            boolean on;
            try { on = new JSONObject(json).optBoolean("dark"); } catch (Exception e) { return; }
            prefs(MainActivity.this).edit().putString("snapshot", json).putBoolean("dark", on).apply();
            Reminders.schedule(MainActivity.this);
            Widget.refresh(MainActivity.this);
            runOnUiThread(() -> dark(on));
        }

        @JavascriptInterface public void listen(String lang) {
            Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang).putExtra(RecognizerIntent.EXTRA_LANGUAGE_PREFERENCE, lang);
            runOnUiThread(() -> {
                try { startActivityForResult(i, VOICE); } catch (ActivityNotFoundException e) { voice("", "unsupported"); }
            });
        }

        @JavascriptInterface public void pickPhoto() {
            runOnUiThread(() -> { try { startActivityForResult(photoIntent(), PHOTO); } catch (ActivityNotFoundException ignored) { } });
        }

        @JavascriptInterface public void keyboard() {
            runOnUiThread(() -> { web.requestFocus(); ((InputMethodManager) getSystemService(INPUT_METHOD_SERVICE)).showSoftInput(web, 0); });
        }

        @JavascriptInterface public String takeStart() {
            if (locked) return ""; // handed over after unlocking
            String s = start;
            start = "";
            return s;
        }

        @JavascriptInterface public String lock() { return !secure() ? "none" : lockOn() ? "on" : "off"; }

        /** Both ways need the owner, so the lock can't be switched on or off by someone else. */
        @JavascriptInterface public void setLock(boolean on) {
            runOnUiThread(() -> { if (secure()) confirmOwner(() -> { prefs(MainActivity.this).edit().putBoolean("lock", on).commit(); showLock(); }); });
        }

        @JavascriptInterface public String notifications() { return MainActivity.this.notifications(); }

        @JavascriptInterface public void askNotifications() {
            runOnUiThread(() -> {
                if ("ask".equals(notifications())) {
                    prefs(MainActivity.this).edit().putBoolean("asked", true).commit();
                    requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, NOTIFY);
                } else startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName()));
            });
        }
    }

    private class Client extends WebViewClient {
        @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (!HOST.equals(u.getHost())) return null;
            String p = u.getPath() == null || u.getPath().equals("/") ? "/index.html" : u.getPath();
            try {
                InputStream in = p.equals("/_photo") ? new FileInputStream(Files.file(MainActivity.this, "photo")) : getAssets().open("web" + p);
                String m = mime(p);
                return new WebResourceResponse(m, m.startsWith("text/") ? "utf-8" : null, 200, "OK", Collections.singletonMap("Cache-Control", "no-cache"), in);
            } catch (IOException e) {
                return new WebResourceResponse("text/plain", "utf-8", 404, "Not found", Collections.<String, String>emptyMap(), new ByteArrayInputStream(new byte[0]));
            }
        }

        /** Only the app itself opens here; every other link opens in the browser. */
        @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            if (HOST.equals(r.getUrl().getHost())) return false;
            if ("https".equals(r.getUrl().getScheme())) try { startActivity(new Intent(Intent.ACTION_VIEW, r.getUrl())); } catch (ActivityNotFoundException ignored) { }
            return true;
        }

        /** The page's process ran out of memory (e.g. a huge photo): start again instead of closing the app. */
        @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { recreate(); return true; }
    }

    private static String mime(String p) {
        String e = p.substring(p.lastIndexOf('.') + 1);
        switch (e) {
            case "html": return "text/html";
            case "js": return "text/javascript";
            case "css": return "text/css";
            case "svg": return "image/svg+xml";
            case "png": return "image/png";
            case "json": case "webmanifest": return "application/json";
            default: return p.equals("/_photo") ? "image/jpeg" : "application/octet-stream";
        }
    }

    private class Chrome extends WebChromeClient {
        @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams params) {
            if (chooser != null) chooser.onReceiveValue(null);
            chooser = cb;
            boolean image = params.getAcceptTypes().length > 0 && params.getAcceptTypes()[0].startsWith("image/");
            shot = null;
            // Backup files: many file apps don't know JSON, so every type is offered and the app checks the content.
            Intent i = image ? photoIntent() : new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*");
            try { startActivityForResult(i, FILE); } catch (ActivityNotFoundException e) { chooser = null; return false; }
            return true;
        }

        @Override public boolean onJsConfirm(WebView v, String url, String message, JsResult r) {
            new AlertDialog.Builder(MainActivity.this).setMessage(message)
                .setPositiveButton(word("ok", android.R.string.ok), (d, w) -> r.confirm())
                .setNegativeButton(word("cancel", android.R.string.cancel), (d, w) -> r.cancel())
                .setOnCancelListener(d -> r.cancel()).show();
            return true;
        }
    }
}
