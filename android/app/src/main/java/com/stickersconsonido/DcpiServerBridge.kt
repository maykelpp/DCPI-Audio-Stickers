package com.stickersconsonido

import android.app.Activity
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.webkit.JavascriptInterface
import android.webkit.WebView
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.io.InputStream
import java.net.SocketTimeoutException
import java.net.URL
import java.net.UnknownHostException
import java.util.concurrent.Executors
import javax.net.ssl.HttpsURLConnection
import javax.net.ssl.SSLException

/**
 * DCPI SERVER · transporte para ElizaWA.
 *
 * Kotlin SOLO hace tres cosas: (1) peticiones GET por HTTPS a una URL FIJA y una lista blanca de tres rutas públicas,
 * (2) guardar en disco el último estado válido que decide la interfaz (assets/dcpi.js) y (3) abrir la página de versiones.
 * La validación de las respuestas, el mantenimiento y la comparación de versiones se hacen en dcpi.js.
 *
 * Seguridad: no hay contraseñas, secretos ni tokens administrativos aquí; no se sigue ninguna redirección; el JavaScript de
 * la página NO puede elegir la URL ni el host (solo "health", "status" o "version"); no se descarga ni se instala nada.
 */
class DcpiServerBridge(private val activity: Activity, private val web: WebView) {

    companion object {
        const val NAME = "DcpiServer"
        private const val TAG = "WAAS"

        // URL base fija (HTTPS) y rutas públicas permitidas.
        private const val BASE_URL = "https://dcpi-server.dcpiurl.workers.dev"
        private const val PATH_HEALTH = "/api/health"
        private const val PATH_STATUS = "/api/status"
        private const val PATH_VERSION = "/api/version"

        private const val CONNECT_TIMEOUT_MS = 8_000
        private const val READ_TIMEOUT_MS = 8_000
        private const val MAX_BODY_BYTES = 64 * 1024
        private const val MAX_CACHE_CHARS = 32 * 1024
        private const val PREFS = "dcpi_server"
        private const val KEY_CACHE = "cache"

        // Futuras actualizaciones mediante GitHub Releases. Rellenar con TU repositorio de ElizaWA (propietario y nombre).
        // Mientras estén vacíos la función queda desactivada y NO se abre ninguna dirección.
        private const val RELEASES_OWNER = ""
        private const val RELEASES_REPO = ""
        private val SAFE_NAME = Regex("^[A-Za-z0-9](?:[A-Za-z0-9._-]{0,98}[A-Za-z0-9])?$")
    }

    private class TooLarge : IOException("respuesta demasiado grande")

    private val pool = Executors.newFixedThreadPool(3)
    private val main = Handler(Looper.getMainLooper())
    @Volatile private var closed = false

    // ------------------------------------------------------------ API para JavaScript
    /** Petición asíncrona: el resultado llega a window.__dcpiNative.onResult(callId, json). endpoint: "health" | "status" | "version". */
    @JavascriptInterface
    fun request(callId: String, endpoint: String) {
        val path = when (endpoint) {
            "health" -> PATH_HEALTH
            "status" -> PATH_STATUS
            "version" -> PATH_VERSION
            else -> null
        }
        if (path == null || callId.isEmpty() || callId.length > 64) {
            deliver(callId, err("unknown"))
            return
        }
        try {
            pool.execute { deliver(callId, fetch(path)) }
        } catch (e: Exception) {
            deliver(callId, err("unknown"))
        }
    }

    /** Último estado guardado por la interfaz (JSON) o cadena vacía. */
    @JavascriptInterface
    fun cacheGet(): String = activity.getSharedPreferences(PREFS, 0).getString(KEY_CACHE, "") ?: ""

    /** Guarda el estado (solo un objeto JSON válido y de tamaño razonable). */
    @JavascriptInterface
    fun cacheSet(json: String) {
        if (json.length > MAX_CACHE_CHARS) return
        try {
            JSONObject(json)
        } catch (e: Exception) {
            return
        }
        activity.getSharedPreferences(PREFS, 0).edit().putString(KEY_CACHE, json).apply()
    }

    /** Datos de la instalación: versión, si es compilación de depuración, y si hay origen de versiones configurado. */
    @JavascriptInterface
    fun config(): String = JSONObject()
        .put("baseUrl", BASE_URL)
        .put("installedVersion", versionName() ?: JSONObject.NULL)
        .put("debuggable", (activity.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0)
        .put("releasesConfigured", releasesUrl() != null)
        .put("sdk", Build.VERSION.SDK_INT)
        .toString()

    /** Abre la página de versiones (GitHub Releases) en el navegador, solo si el repositorio está configurado. */
    @JavascriptInterface
    fun openReleases(): Boolean {
        val url = releasesUrl() ?: return false
        return try {
            activity.runOnUiThread {
                try {
                    activity.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                } catch (e: Exception) {
                    Log.w(TAG, "No se pudo abrir la página de versiones", e)
                }
            }
            true
        } catch (e: Exception) {
            false
        }
    }

    fun shutdown() {
        closed = true
        pool.shutdownNow()
        main.removeCallbacksAndMessages(null)
    }

    // ------------------------------------------------------------ interno
    private fun fetch(path: String): JSONObject {
        val t0 = System.currentTimeMillis()
        var conn: HttpsURLConnection? = null
        return try {
            val c = URL(BASE_URL + path).openConnection() as HttpsURLConnection
            conn = c
            c.requestMethod = "GET"
            c.connectTimeout = CONNECT_TIMEOUT_MS
            c.readTimeout = READ_TIMEOUT_MS
            c.instanceFollowRedirects = false
            c.useCaches = false
            c.setRequestProperty("Accept", "application/json")
            c.setRequestProperty("User-Agent", userAgent())
            val code = c.responseCode
            val stream: InputStream? = if (code in 200..299) c.inputStream else c.errorStream
            val body = if (stream == null) "" else readCapped(stream)
            JSONObject()
                .put("ok", code in 200..299)
                .put("code", code)
                .put("contentType", c.contentType ?: "")
                .put("body", body)
                .put("ms", System.currentTimeMillis() - t0)
        } catch (e: TooLarge) {
            err("toolarge")
        } catch (e: SocketTimeoutException) {
            err("timeout")
        } catch (e: UnknownHostException) {
            err("dns")
        } catch (e: SSLException) {
            err("ssl")
        } catch (e: IOException) {
            err("network")
        } catch (e: Exception) {
            Log.w(TAG, "dcpi fetch", e)
            err("unknown")
        } finally {
            try {
                conn?.disconnect()
            } catch (e: Exception) {
                // nada
            }
        }
    }

    private fun readCapped(stream: InputStream): String = stream.use { s ->
        val out = ByteArrayOutputStream()
        val buf = ByteArray(4096)
        var total = 0
        var n = s.read(buf)
        while (n >= 0) {
            total += n
            if (total > MAX_BODY_BYTES) throw TooLarge()
            out.write(buf, 0, n)
            n = s.read(buf)
        }
        String(out.toByteArray(), Charsets.UTF_8)
    }

    private fun err(kind: String): JSONObject = JSONObject().put("ok", false).put("code", 0).put("error", kind)

    private fun deliver(callId: String, json: JSONObject) {
        if (closed) return
        val js = "window.__dcpiNative&&window.__dcpiNative.onResult(" +
            JSONObject.quote(callId) + "," + JSONObject.quote(json.toString()) + ")"
        main.post { if (!closed) web.evaluateJavascript(js, null) }
    }

    private fun userAgent(): String = "ElizaWA/" + (versionName() ?: "?") + " (Android " + Build.VERSION.RELEASE + ")"

    @Suppress("DEPRECATION")
    private fun versionName(): String? = try {
        val pm = activity.packageManager
        val pi = if (Build.VERSION.SDK_INT >= 33) {
            pm.getPackageInfo(activity.packageName, PackageManager.PackageInfoFlags.of(0))
        } else {
            pm.getPackageInfo(activity.packageName, 0)
        }
        pi.versionName
    } catch (e: Exception) {
        null
    }

    /** Página de versiones verificada: solo https://github.com/<propietario>/<repositorio>/releases y solo si están configurados. */
    private fun releasesUrl(): String? {
        if (!SAFE_NAME.matches(RELEASES_OWNER) || !SAFE_NAME.matches(RELEASES_REPO)) return null
        return "https://github.com/$RELEASES_OWNER/$RELEASES_REPO/releases"
    }
}
