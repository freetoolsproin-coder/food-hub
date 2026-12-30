package com.mahalakshmitiffin.staff;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.view.View;
import android.view.WindowInsets;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.Map;
import org.json.JSONObject;
import org.json.JSONTokener;

public final class StaffActivity extends Activity {
    private static final String ONLINE = "https://foodhotel-liard.vercel.app";
    private static final String USB = "http://127.0.0.1:4002";
    private static final int SAVE_FILE = 11;
    private static final int MAX_EXPORT_LENGTH = 8_000_000;
    private static final String POLICY = "default-src 'none'; script-src 'self'; connect-src 'self'; "
        + "style-src 'self' 'unsafe-inline'; img-src 'self' https: data:; font-src 'self' data:; base-uri 'none'; form-action 'none'";

    private WebView browser;
    private WebView printView;
    private Button adminButton;
    private Button hotelButton;
    private Button serverButton;
    private volatile String origin = ONLINE;
    private String portal = "admin";
    private String pendingExport;
    private boolean resetHistory;

    @Override
    public void onCreate(Bundle state) {
        super.onCreate(state);
        origin = getPreferences(MODE_PRIVATE).getBoolean("usb", false) ? USB : ONLINE;
        if (state != null) {
            portal = state.getString("portal", "admin");
            pendingExport = state.getString("export");
        }
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.WHITE);
        root.setOnApplyWindowInsetsListener((view, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets edges = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(edges.left, edges.top, edges.right, edges.bottom);
            } else {
                view.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(), insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            }
            return insets;
        });
        LinearLayout toolbar = new LinearLayout(this);
        toolbar.setBackgroundColor(0xff5a0f1d);
        adminButton = addButton(toolbar, "Admin", () -> openPortal("admin"));
        hotelButton = addButton(toolbar, "Hotel", () -> openPortal("hotel"));
        serverButton = addButton(toolbar, "Server", this::chooseServer);
        root.addView(toolbar);

        browser = new WebView(this);
        WebSettings settings = browser.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setSupportMultipleWindows(false);
        settings.setUserAgentString(settings.getUserAgentString() + " FoodHubStaff/1.0");
        browser.setWebChromeClient(new WebChromeClient());
        browser.setWebViewClient(new PortalClient());
        root.addView(browser, new LinearLayout.LayoutParams(-1, 0, 1));
        setContentView(root);
        if (state == null || browser.restoreState(state) == null) openPortal(portal);
        else updateButtons();
    }

    private Button addButton(LinearLayout toolbar, String label, Runnable action) {
        Button button = new Button(this);
        button.setText(label);
        button.setAllCaps(false);
        button.setOnClickListener(v -> action.run());
        toolbar.addView(button, new LinearLayout.LayoutParams(0, -2, 1));
        return button;
    }

    private void openPortal(String next) {
        portal = next;
        browser.loadUrl(origin + "/" + next);
        updateButtons();
    }

    private void updateButtons() {
        adminButton.setSelected("admin".equals(portal));
        hotelButton.setSelected("hotel".equals(portal));
        adminButton.setTextColor(adminButton.isSelected() ? 0xff8f1d30 : Color.BLACK);
        hotelButton.setTextColor(hotelButton.isSelected() ? 0xff8f1d30 : Color.BLACK);
        serverButton.setText(origin.equals(USB) ? "Server · USB" : "Server · Online");
    }

    private void chooseServer() {
        new AlertDialog.Builder(this)
            .setTitle("FoodHub server")
            .setSingleChoiceItems(new String[]{"Hosted FoodHub", "This computer over USB"}, origin.equals(USB) ? 1 : 0, (dialog, choice) -> {
                String next = choice == 1 ? USB : ONLINE;
                if (!next.equals(origin)) {
                    origin = next;
                    getPreferences(MODE_PRIVATE).edit().putBoolean("usb", choice == 1).apply();
                    resetHistory = true;
                    browser.stopLoading();
                    openPortal(portal);
                }
                dialog.dismiss();
            })
            .setNegativeButton("Close", null)
            .show();
    }

    private boolean isCurrentOrigin(Uri uri) {
        if (uri == null) return false;
        Uri selected = Uri.parse(origin);
        return selected.getScheme().equals(uri.getScheme()) && selected.getHost().equals(uri.getHost())
            && selected.getPort() == uri.getPort() && uri.getUserInfo() == null;
    }

    private static boolean staffPath(String path) {
        return path != null && (path.equals("/admin") || path.startsWith("/admin/")
            || path.equals("/hotel") || path.startsWith("/hotel/"));
    }

    private final class PortalClient extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (!request.isForMainFrame()) return true;
            if (isCurrentOrigin(uri) && staffPath(uri.getPath())) return false;
            if ("foodhub-staff".equals(uri.getScheme()) && isCurrentOrigin(Uri.parse(view.getUrl() == null ? "" : view.getUrl()))) {
                receiveJob(uri.getHost());
            } else if (!isCurrentOrigin(uri) && ("https".equals(uri.getScheme()) || "tel".equals(uri.getScheme()) || "mailto".equals(uri.getScheme()) || "upi".equals(uri.getScheme()))) {
                try { startActivity(new Intent(Intent.ACTION_VIEW, uri)); }
                catch (ActivityNotFoundException error) { toast("No app can open this link."); }
            }
            return true;
        }

        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            if (!isCurrentOrigin(uri)) return request.isForMainFrame() ? missing() : null;
            String path = uri.getPath();
            if (path != null && path.startsWith("/api/")) return null;
            if (staffPath(path) && request.isForMainFrame()) return asset("index.html", "text/html");
            if (path != null && path.matches("/assets/[a-zA-Z0-9._-]+")) {
                String name = path.substring(1);
                String mime = name.endsWith(".js") ? "application/javascript" : name.endsWith(".css") ? "text/css" : "application/octet-stream";
                return asset(name, mime);
            }
            if (path != null && path.matches("/fonts/[a-zA-Z0-9._-]+\\.woff2")) return asset(path.substring(1), "font/woff2");
            if ("/manifest.webmanifest".equals(path)) return asset("manifest.webmanifest", "application/manifest+json");
            return missing();
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            if (resetHistory && isCurrentOrigin(Uri.parse(url))) {
                view.clearHistory();
                resetHistory = false;
            }
        }
    }

    private WebResourceResponse asset(String name, String mime) {
        try {
            Map<String, String> headers = Collections.singletonMap("Content-Security-Policy", POLICY);
            return new WebResourceResponse(mime, "UTF-8", 200, "OK", headers, getAssets().open(name));
        } catch (IOException error) { return missing(); }
    }

    private static WebResourceResponse missing() {
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
    }

    private void receiveJob(String kind) {
        if (!"print".equals(kind) && !"save".equals(kind)) return;
        browser.evaluateJavascript("(()=>{const j=window.foodHubStaffJob;return j&&{kind:j.kind,title:j.title,name:j.name,type:j.type,length:j.data.length}})()", result -> {
            try {
                Object parsed = new JSONTokener(result).nextValue();
                if (!(parsed instanceof JSONObject)) return;
                JSONObject job = (JSONObject) parsed;
                if (!kind.equals(job.optString("kind"))) return;
                int length = job.optInt("length", -1);
                if (length < 0 || length > ("print".equals(kind) ? 300_000 : MAX_EXPORT_LENGTH)) {
                    clearJob();
                    toast("This document is too large. Try a shorter date range.");
                    return;
                }
                readJobData(job, new StringBuilder(length), length);
            } catch (Exception error) { toast("FoodHub couldn’t complete that action."); }
        });
    }

    private void readJobData(JSONObject job, StringBuilder data, int length) {
        int offset = data.length();
        if (offset == length) {
            clearJob();
            if ("print".equals(job.optString("kind"))) print(job.optString("title"), data.toString());
            else save(job.optString("name"), job.optString("type"), data.toString());
            return;
        }
        int end = Math.min(offset + 32_000, length);
        browser.evaluateJavascript("window.foodHubStaffJob?.data.slice(" + offset + "," + end + ")", result -> {
            try {
                Object chunk = new JSONTokener(result).nextValue();
                if (!(chunk instanceof String) || ((String) chunk).length() != end - offset) throw new IOException("Invalid document fragment");
                data.append(chunk);
                readJobData(job, data, length);
            } catch (Exception error) {
                clearJob();
                toast("FoodHub couldn’t read the document.");
            }
        });
    }

    private void clearJob() { browser.evaluateJavascript("delete window.foodHubStaffJob", null); }

    private void print(String title, String html) {
        if (html.isEmpty() || html.length() > 300_000) return;
        if (printView != null) printView.destroy();
        printView = new WebView(this);
        printView.getSettings().setBlockNetworkLoads(true);
        printView.getSettings().setAllowFileAccess(false);
        printView.getSettings().setAllowContentAccess(false);
        printView.setWebViewClient(new WebViewClient() {
            private boolean ready;
            @Override public void onPageFinished(WebView view, String address) {
                if (ready || view != printView) return;
                ready = true;
                PrintManager manager = (PrintManager) getSystemService(PRINT_SERVICE);
                String name = title.isEmpty() ? "FoodHub receipt" : title;
                if (manager != null) manager.print(name, view.createPrintDocumentAdapter(name), new PrintAttributes.Builder().build());
            }
        });
        printView.loadDataWithBaseURL(null, html, "text/html", "UTF-8", null);
    }

    private void save(String name, String type, String text) {
        if (pendingExport != null) return;
        if (text.length() > MAX_EXPORT_LENGTH) { toast("This export is too large. Try a shorter date range."); return; }
        if (!"text/csv".equals(type) && !"application/json".equals(type)) return;
        pendingExport = text;
        Intent picker = new Intent(Intent.ACTION_CREATE_DOCUMENT);
        picker.addCategory(Intent.CATEGORY_OPENABLE);
        picker.setType(type);
        picker.putExtra(Intent.EXTRA_TITLE, name.replaceAll("[^\\p{L}\\p{N}._ -]", "_").trim());
        try { startActivityForResult(picker, SAVE_FILE); }
        catch (ActivityNotFoundException error) { pendingExport = null; toast("No app can save this file."); }
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request != SAVE_FILE) return;
        String text = pendingExport;
        pendingExport = null;
        if (result != RESULT_OK || data == null || data.getData() == null || text == null) return;
        Uri destination = data.getData();
        new Thread(() -> {
            try (OutputStream output = getContentResolver().openOutputStream(destination, "wt")) {
                if (output == null) throw new IOException("No output stream");
                output.write(text.getBytes(StandardCharsets.UTF_8));
                runOnUiThread(() -> toast("Export saved."));
            } catch (IOException error) { runOnUiThread(() -> toast("The export could not be saved.")); }
        }).start();
    }

    private void toast(String message) { Toast.makeText(this, message, Toast.LENGTH_SHORT).show(); }

    @Override
    protected void onSaveInstanceState(Bundle state) {
        browser.saveState(state);
        state.putString("portal", portal);
        // Android can recreate this screen while the system file picker is open.
        if (pendingExport != null && pendingExport.length() <= 100_000) state.putString("export", pendingExport);
        super.onSaveInstanceState(state);
    }

    @Override
    public void onBackPressed() {
        if (!resetHistory && browser.canGoBack()) browser.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        if (printView != null) printView.destroy();
        browser.destroy();
        super.onDestroy();
    }
}
