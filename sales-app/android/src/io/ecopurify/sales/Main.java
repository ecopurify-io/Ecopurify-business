package io.ecopurify.sales;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.*;
import android.widget.FrameLayout;
import android.widget.Toast;

/** Shows the sales app from GitHub, so changes there reach every phone without a new APK. */
public class Main extends Activity {
    static final String HOME = "https://business.ecopurify.io/sales/";
    WebView web;

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        web = new WebView(this);
        final FrameLayout box = new FrameLayout(this);
        box.setBackgroundColor(Color.WHITE);
        box.addView(web);
        setContentView(box);
        if (Build.VERSION.SDK_INT >= 30) box.setOnApplyWindowInsetsListener((v, in) -> {
            android.graphics.Insets i = in.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
            v.setPadding(i.left, i.top, i.right, i.bottom);
            return WindowInsets.CONSUMED;
        });
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        web.addJavascriptInterface(new Bridge(), "EcoSales");
        web.setWebChromeClient(new WebChromeClient());
        web.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return leave(r.getUrl()); }
            @Override public void onReceivedError(WebView v, WebResourceRequest r, WebResourceError e) { if (r.isForMainFrame()) offline(); }
        });
        if (b == null || web.restoreState(b) == null) web.loadUrl(HOME);
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != 0)
            requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 1);
        Alerts.schedule(this);
    }

    /** Only our own page runs inside the app. Calls, WhatsApp and other links open in their own apps. */
    boolean leave(Uri u) {
        if (u.toString().startsWith(HOME)) return false;
        String s = String.valueOf(u.getScheme());
        if (!s.equals("tel") && !s.equals("https") && !s.equals("mailto")) return true;
        try { startActivity(new Intent(s.equals("tel") ? Intent.ACTION_DIAL : Intent.ACTION_VIEW, u)); }
        catch (ActivityNotFoundException e) { Toast.makeText(this, "No app on this phone can open that", Toast.LENGTH_SHORT).show(); }
        return true;
    }

    void offline() {
        web.loadDataWithBaseURL(null, "<meta name=viewport content='width=device-width'><body style='font:17px sans-serif;text-align:center;padding:35% 24px;color:#2b3142'><b>No connection</b><p>Check your internet, then try again.</p><a style='display:inline-block;background:#0049ac;color:#fff;padding:14px 28px;border-radius:12px;text-decoration:none' href='" + HOME + "'>Try again</a>", "text/html", "utf-8", null);
    }

    @Override protected void onSaveInstanceState(Bundle b) { super.onSaveInstanceState(b); web.saveState(b); }
    @Override public void onBackPressed() { if (web.canGoBack()) web.goBack(); else super.onBackPressed(); }

    class Bridge {
        @JavascriptInterface public void signedIn(String token, String api) {
            if (!api.startsWith("https://script.google.com/macros/s/")) return;
            Alerts.prefs(Main.this).edit().putString("token", token).putString("api", api).apply();
        }
        @JavascriptInterface public void signedOut() { Alerts.prefs(Main.this).edit().clear().apply(); }
        /** Leads already seen on screen do not need an alert. */
        @JavascriptInterface public void seen(double at) { Alerts.prefs(Main.this).edit().putLong("since", (long) at).apply(); }
    }
}
