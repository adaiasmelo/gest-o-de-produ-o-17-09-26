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
import android.util.DisplayMetrics;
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
    private static final int FIXED_VIEWPORT_WIDTH = 2560;
    private static final int FIXED_INITIAL_SCALE_PERCENT = 75;
    private static final int FIXED_DENSITY_DPI = DisplayMetrics.DENSITY_MEDIUM; // 160 dpi (mdpi, density = 1.0)
    private static final int FIXED_TEXT_ZOOM = 75;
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
        // Force fixed mdpi (160 dpi, density = 1.0) and neutral fontScale = 1.0
        // so Android TV does not upscale the WebView as a 960x540 xhdpi mobile/tablet screen.
        Configuration config = new Configuration(newBase.getResources().getConfiguration());
        config.densityDpi = FIXED_DENSITY_DPI;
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
        root.setBackgroundColor(Color.parseColor("#090D16"));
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
        wv.setBackgroundColor(Color.parseColor("#090D16"));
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

        // Fixed aggressive TV scale settings (never dynamically reverted to 100%)
        settings.setTextZoom(FIXED_TEXT_ZOOM);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setLayoutAlgorithm(WebSettings.LayoutAlgorithm.NORMAL);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setMinimumFontSize(1);
        settings.setMinimumLogicalFontSize(1);

        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        settings.setAllowContentAccess(true);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);

        // Desktop Linux Chrome UA prevents mobile/tablet responsive layouts on Android TV
        settings.setUserAgentString(buildDesktopTvUserAgent(settings.getUserAgentString()));

        // Fixed 50% initial scale — no dynamic recalculation or layout listener can revert this
        wv.setInitialScale(FIXED_INITIAL_SCALE_PERCENT);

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
            public void onPageCommitVisible(WebView view, String url) {
                super.onPageCommitVisible(view, url);
                if (!hasMainFrameError) {
                    applyFixedWideViewport2560(view);
                }
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                if (!hasMainFrameError) {
                    hasPageLoadedOnce = true;
                    mainHandler.removeCallbacks(autoRetryRunnable);
                    loadingOverlay.setVisibility(View.GONE);
                    errorOverlay.setVisibility(View.GONE);
                    applyFixedWideViewport2560(view);
                    injectTvDpadAndTextAdjustStyles(view);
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

    /**
     * Replaces the page's default device-width/initial-scale=1.0 meta viewport with a fixed
     * 2560px wide viewport coherent with initialScale=75 (0.75) and no devicePixelRatio math.
     */
    private void applyFixedWideViewport2560(WebView view) {
        if (view == null) {
            return;
        }
        String js = "(function(){"
                + "var content='width=" + FIXED_VIEWPORT_WIDTH + ", minimum-scale=0.1, maximum-scale=0.75, user-scalable=no';"
                + "var meta=document.querySelector('meta[name=\"viewport\"]');"
                + "if(!meta){meta=document.createElement('meta');meta.name='viewport';(document.head||document.documentElement).appendChild(meta);}"
                + "if(meta.getAttribute('content')!==content){meta.setAttribute('content', content);}"
                + "window.dispatchEvent(new Event('resize'));"
                + "})();";
        view.evaluateJavascript(js, null);
    }

    private void injectTvDpadAndTextAdjustStyles(WebView view) {
        String js = "(function(){"
                + "if(document.getElementById('gv-tv-dpad-style')) return;"
                + "var s=document.createElement('style');"
                + "s.id='gv-tv-dpad-style';"
                + "s.textContent='html,body{-webkit-text-size-adjust:none !important;text-size-adjust:none !important;}"
                + "button:focus,a:focus,[tabindex]:focus,input:focus,select:focus{"
                + "outline:3px solid #38bdf8 !important;outline-offset:2px !important;"
                + "box-shadow:0 0 0 4px rgba(56,189,248,0.35) !important;}';"
                + "(document.head||document.documentElement).appendChild(s);"
                + "})();";
        view.evaluateJavascript(js, null);
    }

    private LinearLayout createLoadingOverlay() {
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.setGravity(Gravity.CENTER);
        layout.setBackgroundColor(Color.parseColor("#090D16"));

        ProgressBar progress = new ProgressBar(this);
        progress.setIndeterminate(true);
        layout.addView(progress);

        TextView title = new TextView(this);
        title.setText("Gestão Visual");
        title.setTextColor(Color.WHITE);
        title.setTextSize(36f);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        title.setPadding(0, 24, 0, 10);
        title.setGravity(Gravity.CENTER);
        layout.addView(title);

        TextView subtitle = new TextView(this);
        subtitle.setText("Conectando ao painel de produção...");
        subtitle.setTextColor(Color.parseColor("#94A3B8"));
        subtitle.setTextSize(22f);
        subtitle.setGravity(Gravity.CENTER);
        layout.addView(subtitle);

        return layout;
    }

    private LinearLayout createErrorOverlay() {
        LinearLayout layout = new LinearLayout(this);
        layout.setOrientation(LinearLayout.VERTICAL);
        layout.setGravity(Gravity.CENTER);
        layout.setBackgroundColor(Color.parseColor("#090D16"));
        layout.setPadding(64, 40, 64, 40);

        TextView title = new TextView(this);
        title.setText("Sem conexão com o Gestão Visual");
        title.setTextColor(Color.WHITE);
        title.setTextSize(36f);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        title.setGravity(Gravity.CENTER);
        layout.addView(title);

        errorMessageView = new TextView(this);
        errorMessageView.setText("Verifique o Wi-Fi da TV. Tentando reconectar automaticamente a cada 15 segundos...");
        errorMessageView.setTextColor(Color.parseColor("#94A3B8"));
        errorMessageView.setTextSize(22f);
        errorMessageView.setGravity(Gravity.CENTER);
        errorMessageView.setPadding(0, 18, 0, 32);
        layout.addView(errorMessageView);

        retryButton = new Button(this);
        retryButton.setText("Tentar novamente agora");
        retryButton.setTextColor(Color.WHITE);
        retryButton.setTextSize(22f);
        retryButton.setAllCaps(false);
        retryButton.setFocusable(true);
        retryButton.setFocusableInTouchMode(true);
        retryButton.setPadding(36, 18, 36, 18);

        GradientDrawable btnBg = new GradientDrawable();
        btnBg.setColor(Color.parseColor("#006784"));
        btnBg.setCornerRadius(12);
        btnBg.setStroke(3, Color.parseColor("#38BDF8"));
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
            webView.setInitialScale(FIXED_INITIAL_SCALE_PERCENT);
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
}
