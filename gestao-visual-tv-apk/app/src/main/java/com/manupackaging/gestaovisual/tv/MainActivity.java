package com.manupackaging.gestaovisual.tv;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Context;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.ConsoleMessage;
import android.webkit.CookieManager;
import android.webkit.JsResult;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

public class MainActivity extends Activity {

    private static final String TARGET_URL = "https://gest-o-de-produ-o-2026.pages.dev/tv";
    private static final int NEUTRAL_TEXT_ZOOM = 100;
    private static final long AUTO_RETRY_DELAY_MS = 15000L;
    private static final long DOUBLE_BACK_EXIT_MS = 2000L;

    private WebView webView;
    private LinearLayout loadingOverlay;
    private LinearLayout errorOverlay;
    private TextView errorMessageView;
    private Button retryButton;

    private PowerManager.WakeLock wakeLock;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private boolean hasPageLoadedOnce = false;
    private boolean hasMainFrameError = false;
    private long lastBackPressedAt = 0L;

    private final Runnable autoRetryRunnable = new Runnable() {
        @Override
        public void run() {
            if (hasMainFrameError && webView != null) {
                reloadTargetUrl();
            }
        }
    };

    @Override
    protected void attachBaseContext(Context newBase) {
        // Keep system densityDpi untouched (100% neutral APK) and only lock fontScale = 1.0
        // so Android TV accessibility font settings do not distort web typography.
        Configuration config = new Configuration(newBase.getResources().getConfiguration());
        config.fontScale = 1.0f;
        Context normalizedContext = newBase.createConfigurationContext(config);
        super.attachBaseContext(normalizedContext);
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        requestWindowFeature(Window.FEATURE_NO_TITLE);
        configureWindowKeepAwake();

        FrameLayout root = new FrameLayout(this);
        root.setLayoutParams(new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));
        root.setBackgroundColor(Color.parseColor("#003E58"));
        root.setKeepScreenOn(true);

        webView = createConfiguredWebView();
        root.addView(webView, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));

        loadingOverlay = createLoadingOverlay();
        root.addView(loadingOverlay, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));

        errorOverlay = createErrorOverlay();
        errorOverlay.setVisibility(View.GONE);
        root.addView(errorOverlay, new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
        ));

        setContentView(root);
        applyImmersiveFullscreen();

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl(TARGET_URL);
        }

        webView.requestFocus();
    }

    private String buildDesktopTvUserAgent(String defaultUa) {
        String chromeToken = "Chrome/124.0.0.0";
        if (defaultUa != null) {
            Matcher matcher = Pattern.compile("Chrome/[0-9.]+").matcher(defaultUa);
            if (matcher.find()) {
                chromeToken = matcher.group();
            }
        }
        return "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) "
                + chromeToken
                + " Safari/537.36";
    }

    @SuppressWarnings("deprecation")
    private void configureWindowKeepAwake() {
        Window window = getWindow();
        if (window != null) {
            window.addFlags(
                    WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
                            | WindowManager.LayoutParams.FLAG_FULLSCREEN
                            | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
            );
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    @SuppressWarnings("deprecation")
    private WebView createConfiguredWebView() {
        WebView wv = new WebView(this);
        wv.setBackgroundColor(Color.parseColor("#003E58"));
        wv.setKeepScreenOn(true);
        wv.setFocusable(true);
        wv.setFocusableInTouchMode(true);
        wv.setScrollBarStyle(View.SCROLLBARS_INSIDE_OVERLAY);
        wv.setHorizontalScrollBarEnabled(false);
        wv.setVerticalScrollBarEnabled(false);
        wv.setLayerType(View.LAYER_TYPE_HARDWARE, null);

        WebSettings settings = wv.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(false);

        // 100% neutral scaling: the web page (/tv) is the sole authority for stage scaling.
        // No setInitialScale override, no viewport injection, textZoom=100, loadWithOverviewMode=false.
        settings.setTextZoom(NEUTRAL_TEXT_ZOOM);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(false);
        settings.setLayoutAlgorithm(WebSettings.LayoutAlgorithm.NORMAL);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);

        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        settings.setAllowContentAccess(true);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
        settings.setUserAgentString(buildDesktopTvUserAgent(settings.getUserAgentString()));

        CookieManager cookieManager = CookieManager.getInstance();
        cookieManager.setAcceptCookie(true);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            cookieManager.setAcceptThirdPartyCookies(wv, true);
        }

        wv.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP && request != null) {
                    return handleUrlNavigation(view, request.getUrl());
                }
                return false;
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return handleUrlNavigation(view, url != null ? Uri.parse(url) : null);
            }

            private boolean handleUrlNavigation(WebView view, Uri uri) {
                if (uri == null) {
                    return false;
                }
                String scheme = uri.getScheme();
                if ("https".equalsIgnoreCase(scheme) || "http".equalsIgnoreCase(scheme)) {
                    return false;
                }
                return true;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                if (!hasMainFrameError) {
                    hasPageLoadedOnce = true;
                    mainHandler.removeCallbacks(autoRetryRunnable);
                    loadingOverlay.setVisibility(View.GONE);
                    errorOverlay.setVisibility(View.GONE);
                    injectTvDpadFocusOutline(view);
                    view.requestFocus();
                }
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                super.onReceivedError(view, request, error);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && request != null && request.isForMainFrame()) {
                    String desc = (error != null && error.getDescription() != null)
                            ? error.getDescription().toString()
                            : "Sem conexão com a internet";
                    showConnectionError(desc);
                }
            }

            @Override
            public void onReceivedError(WebView view, int errorCode, String description, String failingUrl) {
                super.onReceivedError(view, errorCode, description, failingUrl);
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) {
                    showConnectionError(description != null ? description : "Sem conexão com a internet");
                }
            }
        });

        wv.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int newProgress) {
                super.onProgressChanged(view, newProgress);
                if (newProgress >= 85 && !hasMainFrameError) {
                    loadingOverlay.setVisibility(View.GONE);
                }
            }

            @Override
            public boolean onJsAlert(WebView view, String url, String message, JsResult result) {
                if (result != null) {
                    result.confirm();
                }
                return true;
            }

            @Override
            public boolean onConsoleMessage(ConsoleMessage consoleMessage) {
                return true;
            }
        });

        return wv;
    }

    private void injectTvDpadFocusOutline(WebView view) {
        String js = "(function(){"
                + "if(document.getElementById('gv-tv-dpad-style')) return;"
                + "var s=document.createElement('style');"
                + "s.id='gv-tv-dpad-style';"
                + "s.textContent='button:focus,a:focus,[tabindex]:focus,input:focus,select:focus{"
                + "outline:3px solid #38bdf8 !important;outline-offset:2px !important;"
                + "box-shadow:0 0 0 4px rgba(56,189,248,0.35) !important;}';"
                + "(document.head||document.documentElement).appendChild(s);"
                + "})();";
        view.evaluateJavascript(js, null);
    }

    private LinearLayout createLoadingOverlay() {
        // Subtle brand-colored background with small spinner only (no oversized text jump before web paint)
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.setGravity(Gravity.CENTER);
        layout.setBackgroundColor(Color.parseColor("#003E58"));

        ProgressBar progress = new ProgressBar(this);
        progress.setIndeterminate(true);
        layout.addView(progress);

        return layout;
    }

    private LinearLayout createErrorOverlay() {
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.setGravity(Gravity.CENTER);
        layout.setBackgroundColor(Color.parseColor("#003E58"));
        layout.setPadding(dp(32), dp(24), dp(32), dp(24));

        TextView title = new TextView(this);
        title.setText("Sem conexão com o Gestão Visual");
        title.setTextColor(Color.WHITE);
        title.setTextSize(22f);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        title.setGravity(Gravity.CENTER);
        layout.addView(title);

        errorMessageView = new TextView(this);
        errorMessageView.setText("Verifique o Wi-Fi da TV. Tentando reconectar automaticamente a cada 15 segundos...");
        errorMessageView.setTextColor(Color.parseColor("#CBE7F2"));
        errorMessageView.setTextSize(15f);
        errorMessageView.setGravity(Gravity.CENTER);
        errorMessageView.setPadding(0, dp(10), 0, dp(20));
        layout.addView(errorMessageView);

        retryButton = new Button(this);
        retryButton.setText("Tentar novamente agora");
        retryButton.setTextColor(Color.WHITE);
        retryButton.setTextSize(15f);
        retryButton.setAllCaps(false);
        retryButton.setFocusable(true);
        retryButton.setFocusableInTouchMode(true);
        retryButton.setPadding(dp(24), dp(12), dp(24), dp(12));

        GradientDrawable btnBg = new GradientDrawable();
        btnBg.setColor(Color.parseColor("#006784"));
        btnBg.setCornerRadius(dp(10));
        btnBg.setStroke(dp(2), Color.parseColor("#A8D419"));
        retryButton.setBackground(btnBg);

        retryButton.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                reloadTargetUrl();
            }
        });
        layout.addView(retryButton);

        return layout;
    }

    private void showConnectionError(String reason) {
        hasMainFrameError = true;
        loadingOverlay.setVisibility(View.GONE);
        errorOverlay.setVisibility(View.VISIBLE);
        if (errorMessageView != null) {
            errorMessageView.setText(
                    "Não foi possível carregar o painel (" + reason + ").\n"
                            + "Reconectando automaticamente a cada 15 segundos..."
            );
        }
        if (retryButton != null) {
            retryButton.requestFocus();
        }
        mainHandler.removeCallbacks(autoRetryRunnable);
        mainHandler.postDelayed(autoRetryRunnable, AUTO_RETRY_DELAY_MS);
    }

    private void reloadTargetUrl() {
        hasMainFrameError = false;
        mainHandler.removeCallbacks(autoRetryRunnable);
        errorOverlay.setVisibility(View.GONE);
        if (!hasPageLoadedOnce) {
            loadingOverlay.setVisibility(View.VISIBLE);
        }
        if (webView != null) {
            webView.loadUrl(TARGET_URL);
            webView.requestFocus();
        }
    }

    @SuppressWarnings("deprecation")
    private void applyImmersiveFullscreen() {
        Window window = getWindow();
        if (window == null) {
            return;
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.setDecorFitsSystemWindows(false);
            WindowInsetsController controller = window.getInsetsController();
            if (controller != null) {
                controller.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                controller.setSystemBarsBehavior(
                        WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                );
            }
        } else {
            View decorView = window.getDecorView();
            if (decorView != null) {
                decorView.setSystemUiVisibility(
                        View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                                | View.SYSTEM_UI_FLAG_FULLSCREEN
                                | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                                | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                                | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                                | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                );
            }
        }
    }

    @SuppressLint("WakelockTimeout")
    @SuppressWarnings("deprecation")
    private void acquireWakeLock() {
        try {
            if (wakeLock == null) {
                PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
                if (pm != null) {
                    wakeLock = pm.newWakeLock(
                            PowerManager.SCREEN_BRIGHT_WAKE_LOCK | PowerManager.ON_AFTER_RELEASE,
                            "GestaoVisualTV:KeepScreenOn"
                    );
                    wakeLock.setReferenceCounted(false);
                }
            }
            if (wakeLock != null && !wakeLock.isHeld()) {
                wakeLock.acquire();
            }
        } catch (Throwable ignored) {
            // FLAG_KEEP_SCREEN_ON on Window + View remains active as primary wake mechanism
        }
    }

    private void releaseWakeLock() {
        try {
            if (wakeLock != null && wakeLock.isHeld()) {
                wakeLock.release();
            }
        } catch (Throwable ignored) {
        }
    }

    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        if (event != null && event.getAction() == KeyEvent.ACTION_DOWN) {
            int keyCode = event.getKeyCode();

            if (keyCode == KeyEvent.KEYCODE_MENU
                    || keyCode == KeyEvent.KEYCODE_INFO
                    || keyCode == KeyEvent.KEYCODE_F5) {
                Toast.makeText(this, "Atualizando Gestão Visual...", Toast.LENGTH_SHORT).show();
                reloadTargetUrl();
                return true;
            }

            if (errorOverlay.getVisibility() != View.VISIBLE && webView != null && !webView.hasFocus()) {
                webView.requestFocus();
            }
        }
        return super.dispatchKeyEvent(event);
    }

    @Override
    public void onBackPressed() {
        if (errorOverlay.getVisibility() == View.VISIBLE) {
            finish();
            return;
        }
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
            return;
        }
        long now = System.currentTimeMillis();
        if (now - lastBackPressedAt < DOUBLE_BACK_EXIT_MS) {
            super.onBackPressed();
        } else {
            lastBackPressedAt = now;
            Toast.makeText(this, "Pressione Voltar novamente para sair", Toast.LENGTH_SHORT).show();
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        configureWindowKeepAwake();
        applyImmersiveFullscreen();
        acquireWakeLock();
        if (webView != null) {
            webView.onResume();
            webView.resumeTimers();
            webView.requestFocus();
        }
    }

    @Override
    protected void onPause() {
        releaseWakeLock();
        if (webView != null) {
            webView.onPause();
        }
        super.onPause();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            applyImmersiveFullscreen();
            if (errorOverlay.getVisibility() != View.VISIBLE && webView != null) {
                webView.requestFocus();
            }
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) {
            webView.saveState(outState);
        }
    }

    @Override
    protected void onDestroy() {
        mainHandler.removeCallbacks(autoRetryRunnable);
        releaseWakeLock();
        if (webView != null) {
            webView.stopLoading();
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    private int dp(int value) {
        float density = getResources().getDisplayMetrics().density;
        return Math.round(value * density);
    }
}
