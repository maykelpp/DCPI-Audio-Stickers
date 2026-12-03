package com.stickersconsonido

import android.annotation.SuppressLint
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Log
import android.webkit.ConsoleMessage
import android.webkit.CookieManager
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient

class MainActivity : Activity() {

    companion object {
        private const val TAG = "WAAS"
        private const val START_URL = "https://web.whatsapp.com"
        private const val DESKTOP_UA =
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
                "(KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36"
        private const val REQ_FILE = 1001
        private const val POLL_MS = 500L
        private const val POLL_MAX_MS = 30_000L

        // Orden de inyección (assets/)
        private val SCRIPTS = listOf("shim.js", "logger.js", "dcpi.js", "anime.js", "convert.js", "wa.js", "ui.js", "main.js")
        private val INTERNAL_HOSTS = listOf("whatsapp.com", "whatsapp.net")
    }

    private lateinit var web: WebView
    private lateinit var tiktok: TikTokBridge
    private lateinit var elizaWA: ElizaWABridge
    private lateinit var dcpi: DcpiServerBridge
    private val handler = Handler(Looper.getMainLooper())
    private var pollGen = 0
    private var fileCallback: ValueCallback<Array<Uri>>? = null

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        web = WebView(this)
        setContentView(web)

        WebView.setWebContentsDebuggingEnabled(true) // chrome://inspect para depurar
        CookieManager.getInstance().apply {
            setAcceptCookie(true)
            setAcceptThirdPartyCookies(web, true)
        }

        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            userAgentString = DESKTOP_UA
            setSupportZoom(true)
            builtInZoomControls = true
            displayZoomControls = false
            useWideViewPort = true
            loadWithOverviewMode = false
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = false
            javaScriptCanOpenWindowsAutomatically = false
            cacheMode = WebSettings.LOAD_DEFAULT
        }

        web.webViewClient = object : WebViewClient() {
            override fun onPageFinished(view: WebView, url: String?) {
                if (url != null && url.startsWith(START_URL)) startPolling(view)
            }

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val host = request.url.host ?: return false
                if (INTERNAL_HOSTS.any { host == it || host.endsWith(".$it") }) return false
                return try {
                    startActivity(Intent(Intent.ACTION_VIEW, request.url))
                    true
                } catch (e: ActivityNotFoundException) {
                    false
                }
            }
        }

        web.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                webView: WebView,
                callback: ValueCallback<Array<Uri>>,
                params: FileChooserParams
            ): Boolean {
                fileCallback?.onReceiveValue(null)
                fileCallback = callback
                val intent = Intent(Intent.ACTION_GET_CONTENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = "*/*"
                    putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("video/*", "image/*", "audio/*"))
                    putExtra(
                        Intent.EXTRA_ALLOW_MULTIPLE,
                        params.mode == FileChooserParams.MODE_OPEN_MULTIPLE
                    )
                }
                return try {
                    @Suppress("DEPRECATION")
                    startActivityForResult(intent, REQ_FILE)
                    true
                } catch (e: ActivityNotFoundException) {
                    fileCallback = null
                    callback.onReceiveValue(null)
                    false
                }
            }

            override fun onConsoleMessage(m: ConsoleMessage): Boolean {
                Log.d(TAG, "${m.messageLevel()} ${m.message()} (${m.sourceId()}:${m.lineNumber()})")
                return false
            }
        }

        // Pestaña TikTok: Kotlin hace la red (TikWM por HTTPS) y entrega los archivos locales al editor.
        tiktok = TikTokBridge(this, web)
        web.addJavascriptInterface(tiktok, TikTokBridge.NAME)
        elizaWA = ElizaWABridge(this, web)
        web.addJavascriptInterface(elizaWA, ElizaWABridge.NAME)
        // DCPI SERVER: estado, mantenimiento y versiones (solo endpoints públicos; la lógica está en assets/dcpi.js).
        dcpi = DcpiServerBridge(this, web)
        web.addJavascriptInterface(dcpi, DcpiServerBridge.NAME)

        web.loadUrl(START_URL)
    }

    /** Sondea cada 500 ms (máx. 30 s) hasta que existan window.require y window.__d. */
    private fun startPolling(view: WebView) {
        val gen = ++pollGen
        val start = SystemClock.uptimeMillis()
        val tick = object : Runnable {
            override fun run() {
                if (gen != pollGen) return
                view.evaluateJavascript("(function(){return !!(window.require&&window.__d)})()") { r ->
                    if (gen != pollGen) return@evaluateJavascript
                    if (r == "true") {
                        inject(view)
                    } else if (SystemClock.uptimeMillis() - start < POLL_MAX_MS) {
                        handler.postDelayed(this, POLL_MS)
                    } else {
                        Log.w(TAG, "Timeout: window.require/__d no aparecieron en 30 s")
                    }
                }
            }
        }
        handler.post(tick)
    }

    /** Inyecta UNA sola vez. Cada script es una evaluación independiente: si uno falla, los demás siguen. */
    private fun inject(view: WebView) {
        view.evaluateJavascript(
            "(function(){if(window.__waasInjected)return false;window.__waasInjected=true;return true})()"
        ) { r ->
            if (r == "true") runScript(view, 0)
        }
    }

    private fun runScript(view: WebView, index: Int) {
        if (index >= SCRIPTS.size) return
        val name = SCRIPTS[index]
        val src = try {
            assets.open(name).bufferedReader().use { it.readText() }
        } catch (e: Exception) {
            Log.e(TAG, "No se pudo leer $name", e)
            null
        }
        if (src == null) {
            runScript(view, index + 1)
            return
        }
        try {
            view.evaluateJavascript(src) { runScript(view, index + 1) }
        } catch (e: Exception) {
            Log.e(TAG, "Error ejecutando $name", e)
            runScript(view, index + 1)
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        if (requestCode == REQ_FILE) {
            val result = if (resultCode == RESULT_OK) {
                WebChromeClient.FileChooserParams.parseResult(resultCode, data)
            } else null
            fileCallback?.onReceiveValue(result)
            fileCallback = null
        } else if (requestCode == ElizaWABridge.REQ_FOLDER) {
            elizaWA.onFolderResult(resultCode, data)
        } else {
            @Suppress("DEPRECATION")
            super.onActivityResult(requestCode, resultCode, data)
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (web.canGoBack()) web.goBack() else {
            @Suppress("DEPRECATION")
            super.onBackPressed()
        }
    }

    override fun onDestroy() {
        handler.removeCallbacksAndMessages(null)
        tiktok.shutdown()
        elizaWA.shutdown()
        dcpi.shutdown()
        fileCallback?.onReceiveValue(null)
        fileCallback = null
        web.destroy()
        super.onDestroy()
    }
}
