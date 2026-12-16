package com.hatmeeitacademy.app;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.ActivityInfo;
import android.content.pm.ApplicationInfo;
import android.webkit.WebResourceResponse;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

/**
 * Student app. Every screen ships inside the APK (assets/web) and is served to the WebView on the academy's
 * origin, so no website page is ever loaded; only data, images and video come from the network.
 */
public class MainActivity extends Activity {
    private static final String HOME = "https://hatmeeitacademy.com/app";
    private static final String HOST = "hatmeeitacademy.com";
    private static final long SPLASH_MIN_MS = 2300;
    private static final int PICK_FILE = 41;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private FrameLayout root, content;
    private WebView web, splash;
    private View fullView;
    private WebChromeClient.CustomViewCallback fullCallback;
    private ValueCallback<Uri[]> fileCallback;
    private long startedAt;
    private boolean splashClosing, clearHistory;

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        // Blocks screenshots and screen recording of the classes.
        if ((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) == 0) {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        } else {
            WebView.setWebContentsDebuggingEnabled(true);
        }

        root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#0B0907"));
        content = new FrameLayout(this);
        root.addView(content, match());
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            content.setOnApplyWindowInsetsListener((v, insets) -> {
                Insets i = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(i.left, i.top, i.right, i.bottom);
                return WindowInsets.CONSUMED;
            });
        } else {
            content.setFitsSystemWindows(true);
        }

        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#0B0907"));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setSupportZoom(false);
        s.setTextZoom(100);
        s.setUserAgentString(s.getUserAgentString() + " HatmeeApp/1.1");
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, true);
        web.addJavascriptInterface(new Bridge(), "HatmeeNative");
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chrome());
        web.setDownloadListener((url, ua, cd, mime, len) -> openOutside(Uri.parse(url)));
        content.addView(web, match());

        if (state == null) {
            splash = new WebView(this);
            splash.setBackgroundColor(Color.parseColor("#0B0907"));
            splash.loadUrl("file:///android_asset/splash.html");
            root.addView(splash, match());
            // Never leave the animation up forever on a slow connection.
            handler.postDelayed(this::closeSplash, 9000);
        }
        setContentView(root);
        startedAt = SystemClock.elapsedRealtime();
        if (state == null || web.restoreState(state) == null) web.loadUrl(HOME);
    }

    private static FrameLayout.LayoutParams match() {
        return new FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT);
    }

    private void closeSplash() {
        if (splash == null || splashClosing) return;
        splashClosing = true;
        long wait = Math.max(0, SPLASH_MIN_MS - (SystemClock.elapsedRealtime() - startedAt));
        handler.postDelayed(() -> {
            if (splash == null) return;
            splash.animate().alpha(0f).translationY(-root.getHeight() * 0.12f).setDuration(450).withEndAction(() -> {
                root.removeView(splash);
                splash.destroy();
                splash = null;
            });
        }, wait);
    }

    private void openOutside(Uri uri) {
        String scheme = uri.getScheme() == null ? "" : uri.getScheme();
        if (!scheme.matches("https?|mailto|tel|whatsapp")) return;
        try {
            startActivity(new Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE));
        } catch (ActivityNotFoundException ignored) {
        }
    }

    private class Bridge {
        @JavascriptInterface
        public void open(final String url) {
            runOnUiThread(() -> {
                Uri u = Uri.parse(url);
                if ("https".equals(u.getScheme())) openOutside(u);
            });
        }

        @JavascriptInterface
        public void setLight(final boolean light) {
            runOnUiThread(() -> {
                int bg = Color.parseColor(light ? "#F9F6F2" : "#0B0907");
                root.setBackgroundColor(bg);
                web.setBackgroundColor(bg);
                View d = getWindow().getDecorView();
                int f = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
                d.setSystemUiVisibility(light ? d.getSystemUiVisibility() | f : d.getSystemUiVisibility() & ~f);
            });
        }
    }

    private static boolean ours(Uri u) {
        return "https".equals(u.getScheme()) && HOST.equals(u.getHost());
    }

    /** Screens and their scripts, styles and fonts come from the APK. */
    private WebResourceResponse fromApk(WebResourceRequest req) {
        Uri u = req.getUrl();
        String path = u.getPath();
        if (!ours(u) || path == null || !"GET".equals(req.getMethod())) return null;
        String file = null;
        if (req.isForMainFrame()) {
            if (!path.startsWith("/media/") && !path.startsWith("/storage/")) file = "index.html";
        } else if ((path.startsWith("/build/") || path.equals("/icons/app-logo.png")) && !path.contains("..")) {
            file = path.substring(1);
        }
        if (file == null) return null;
        String mime = "text/html";
        if (file.endsWith(".js")) mime = "text/javascript";
        else if (file.endsWith(".css")) mime = "text/css";
        else if (file.endsWith(".woff2")) mime = "font/woff2";
        else if (file.endsWith(".woff")) mime = "font/woff";
        else if (file.endsWith(".png")) mime = "image/png";
        else if (file.endsWith(".webp")) mime = "image/webp";
        else if (file.endsWith(".svg")) mime = "image/svg+xml";
        else if (file.endsWith(".jpg")) mime = "image/jpeg";
        try {
            return new WebResourceResponse(mime, mime.startsWith("text/") ? "utf-8" : null, getAssets().open("web/" + file));
        } catch (java.io.IOException e) {
            return null;
        }
    }

    private class Client extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
            return fromApk(req);
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
            Uri u = req.getUrl();
            if (ours(u)) return false;
            if (!req.isForMainFrame()) return false;
            if (req.hasGesture()) openOutside(u);
            return true;
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
            if (!req.isForMainFrame()) return;
            clearHistory = true;
            view.loadDataWithBaseURL("file:///android_asset/", readAsset("offline.html"), "text/html", "utf-8", null);
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            if (clearHistory && url != null && url.startsWith("https://")) {
                clearHistory = false;
                view.clearHistory();
            }
            CookieManager.getInstance().flush();
            closeSplash();
        }

        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            recreate();
            return true;
        }
    }

    private String readAsset(String name) {
        try (java.io.InputStream in = getAssets().open(name)) {
            java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
            byte[] buf = new byte[4096];
            for (int n; (n = in.read(buf)) > 0; ) out.write(buf, 0, n);
            return out.toString("UTF-8");
        } catch (java.io.IOException e) {
            return "";
        }
    }

    private class Chrome extends WebChromeClient {
        @Override
        public void onShowCustomView(View view, CustomViewCallback callback) {
            if (fullView != null) { callback.onCustomViewHidden(); return; }
            fullView = view;
            fullCallback = callback;
            view.setBackgroundColor(Color.BLACK);
            root.addView(view, match());
            content.setVisibility(View.INVISIBLE);
            setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
        }

        @Override
        public void onHideCustomView() {
            leaveFullscreen();
        }

        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (fileCallback != null) fileCallback.onReceiveValue(null);
            fileCallback = callback;
            try {
                startActivityForResult(params.createIntent(), PICK_FILE);
            } catch (ActivityNotFoundException e) {
                fileCallback = null;
                return false;
            }
            return true;
        }
    }

    private void leaveFullscreen() {
        if (fullView == null) return;
        root.removeView(fullView);
        fullView = null;
        content.setVisibility(View.VISIBLE);
        setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().getDecorView().setSystemUiVisibility(0);
        WebChromeClient.CustomViewCallback cb = fullCallback;
        fullCallback = null;
        if (cb != null) cb.onCustomViewHidden();
    }

    @Override
    protected void onActivityResult(int code, int result, Intent data) {
        if (code != PICK_FILE || fileCallback == null) return;
        fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
        fileCallback = null;
    }

    @Override
    public void onBackPressed() {
        if (fullView != null) { leaveFullscreen(); return; }
        if (web.canGoBack()) { web.goBack(); return; }
        super.onBackPressed();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onPause() {
        super.onPause();
        web.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }
}
