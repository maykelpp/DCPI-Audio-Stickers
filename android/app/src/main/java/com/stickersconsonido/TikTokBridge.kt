package com.stickersconsonido

import android.app.Activity
import android.content.ClipboardManager
import android.content.ContentValues
import android.content.Context
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import android.util.Log
import android.webkit.JavascriptInterface
import android.webkit.WebView
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.io.RandomAccessFile
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.URL
import java.net.URLEncoder
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Pestaña TikTok de DCPI. Todo el trabajo de red lo hace Kotlin por HTTPS:
 *  1. Pregunta a TikWM (https://www.tikwm.com/api/) por el enlace pegado.
 *  2. Descarga vídeo, audio y portada a almacenamiento LOCAL de la app.
 *  3. Entrega los archivos al editor (JavaScript) por trozos base64, sin red y sin servidores propios.
 * TikWM solo se usa para resolver el enlace y obtener los archivos; nada se sube a ningún sitio.
 */
class TikTokBridge(private val activity: Activity, private val web: WebView) {

    companion object {
        const val NAME = "DCPITikTok"
        private const val TAG = "WAAS-TT"
        private const val API = "https://www.tikwm.com/api/"
        private const val API_REFERER = "https://www.tikwm.com/"
        private const val UA =
            "Mozilla/5.0 (Linux; Android 14; SM-A156B) AppleWebKit/537.36 " +
                "(KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36"
        private const val MAX_BYTES = 250L * 1024 * 1024   // tope por archivo
        private const val CHUNK_MAX = 1024 * 1024          // trozo máximo hacia JS (antes de base64)
        private const val KEEP_JOBS = 8                    // descargas locales conservadas
        private const val MAX_AGE_MS = 7L * 24 * 3600 * 1000
        private val ID_RE = Regex("^[A-Za-z0-9_-]{1,40}$")
        private val KIND_RE = Regex("^(video|audio|cover|photo_[0-9]{1,2})$")
        private val LINK_RE = Regex(
            "(?<![A-Za-z0-9.@-])(?:https?://)?(?:[a-z0-9-]+\\.)*tiktok\\.com/[^\\s\"'<>]*",
            RegexOption.IGNORE_CASE
        )
    }

    private class Cancelled : Exception()
    private class TikError(msg: String) : Exception(msg)

    private class Job(val id: String, val dir: File) {
        val cancelled = AtomicBoolean(false)
        val files = ConcurrentHashMap<String, File>()
        val mimes = ConcurrentHashMap<String, String>()
        var base = "tiktok"
    }

    private val root = File(activity.filesDir, "tiktok").apply { mkdirs() }
    private val pool: ExecutorService = Executors.newFixedThreadPool(2)
    private val jobs = ConcurrentHashMap<String, Job>()

    init {
        pruneOld(keepNewest = KEEP_JOBS, protect = null)
    }

    // ------------------------------------------------------------------ API para JavaScript

    @JavascriptInterface
    fun available(): Boolean = true

    /** Texto del portapapeles (para el botón «Pegar»). */
    @JavascriptInterface
    fun clipboard(): String = try {
        val cm = activity.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        cm.primaryClip?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.coerceToText(activity)?.toString().orEmpty()
    } catch (e: Exception) {
        Log.w(TAG, "portapapeles", e)
        ""
    }

    /** Analiza el enlace con TikWM y descarga vídeo + audio. El progreso llega por window.__dcpiTT(evento). */
    @JavascriptInterface
    fun start(rawUrl: String, reqId: String, saveCopy: Boolean) {
        if (!ID_RE.matches(reqId)) return
        val job = Job(reqId, File(root, reqId))
        jobs.put(reqId, job)?.cancelled?.set(true) // sustituye una descarga previa con el mismo id
        pool.execute {
            try {
                job.dir.deleteRecursively()
                job.dir.mkdirs()
                process(job, rawUrl, saveCopy)
            } catch (e: Cancelled) {
                discard(job)
                emit(job, "cancelled")
            } catch (e: TikError) {
                discard(job)
                emit(job, "error") { put("msg", e.message ?: "Error") }
            } catch (e: Exception) {
                Log.e(TAG, "fallo", e)
                discard(job)
                emit(job, "error") { put("msg", friendly(e)) }
            }
        }
    }

    @JavascriptInterface
    fun cancel(reqId: String) {
        jobs[reqId]?.cancelled?.set(true)
    }

    /** Devuelve un trozo del archivo local en base64 (sin saltos de línea). Cadena vacía = error o fin. */
    @JavascriptInterface
    fun readChunk(reqId: String, kind: String, offset: Int, length: Int): String {
        if (!ID_RE.matches(reqId) || !KIND_RE.matches(kind) || offset < 0 || length <= 0) return ""
        val f = jobs[reqId]?.files?.get(kind) ?: return ""
        return try {
            RandomAccessFile(f, "r").use { raf ->
                if (offset >= raf.length()) return ""
                val n = minOf(length, CHUNK_MAX, (raf.length() - offset).toInt())
                val buf = ByteArray(n)
                raf.seek(offset.toLong())
                raf.readFully(buf)
                Base64.encodeToString(buf, Base64.NO_WRAP)
            }
        } catch (e: Exception) {
            Log.w(TAG, "readChunk", e)
            ""
        }
    }

    /** Copia vídeo y audio a Descargas/DCPI (a petición, o automática si saveCopy=true en start). */
    @JavascriptInterface
    fun saveCopy(reqId: String) {
        val job = jobs[reqId] ?: return
        pool.execute {
            val saved = exportJob(job)
            emit(job, "saved") { put("paths", org.json.JSONArray(saved)) }
        }
    }

    /** Borra la descarga local de este identificador (la copia de Descargas no se toca). */
    @JavascriptInterface
    fun release(reqId: String) {
        if (!ID_RE.matches(reqId)) return
        jobs.remove(reqId)?.let { it.cancelled.set(true) }
        File(root, reqId).deleteRecursively()
    }

    private fun discard(job: Job) {
        job.dir.deleteRecursively()
        jobs.remove(job.id, job)
    }

    fun shutdown() {
        jobs.values.forEach { it.cancelled.set(true) }
        pool.shutdownNow()
    }

    // ------------------------------------------------------------------ flujo principal

    private fun process(job: Job, rawUrl: String, saveCopy: Boolean) {
        emit(job, "status") { put("msg", "Analizando el enlace con TikWM…") }
        val link = firstTikTokLink(rawUrl)
            ?: throw TikError("Eso no parece un enlace de TikTok. Pega uno de tiktok.com, vm.tiktok.com o vt.tiktok.com.")
        check(job)

        val data = queryTikwm(job, link)
        val id = data.optString("id").ifBlank { System.currentTimeMillis().toString() }
        val authorObj = data.optJSONObject("author")
        val author = authorObj?.optString("unique_id").orEmpty().ifBlank { authorObj?.optString("nickname").orEmpty() }
        job.base = sanitize("tiktok_" + (if (author.isNotBlank()) author + "_" else "") + id)

        val videoUrls = listOf(data.optString("hdplay"), data.optString("play"), data.optString("wmplay"))
            .mapNotNull { resolveMediaUrl(it) }.distinct()
        val music = data.optJSONObject("music_info")
        val audioUrls = listOf(data.optString("music"), music?.optString("play").orEmpty())
            .mapNotNull { resolveMediaUrl(it) }.distinct()
        val coverUrls = listOf(data.optString("origin_cover"), data.optString("cover"))
            .mapNotNull { resolveMediaUrl(it) }.distinct()
        val images = data.optJSONArray("images")
        val isPhotos = (images?.length() ?: 0) > 0

        emit(job, "info") {
            put("id", id)
            put("title", data.optString("title"))
            put("author", author)
            put("duration", data.optDouble("duration", 0.0))
            put("videoBytes", maxOf(data.optLong("hd_size"), data.optLong("size")))
            put("hasVideo", videoUrls.isNotEmpty() && !isPhotos)
            put("hasAudio", audioUrls.isNotEmpty())
            put("music", music?.optString("title").orEmpty())
            put("photoCount", images?.length() ?: 0)
        }

        // Descarga cada foto por separado para permitir selección individual.
        if (images != null) {
            for (i in 0 until minOf(images.length(), 30)) {
                check(job)
                val imageItem = images.opt(i)
                val imageUrl = when (imageItem) {
                    is JSONObject -> {
                        val list = imageItem.optJSONArray("url_list")
                        imageItem.optString("url").takeIf { it.isNotBlank() }
                            ?: imageItem.optString("url_list").takeIf { it.startsWith("http") }
                            ?: list?.optString(0)
                    }
                    else -> images.optString(i)
                }
                val url = resolveMediaUrl(imageUrl) ?: continue
                val kind = "photo_" + i
                val photo = try { download(job, listOf(url), kind, progress = true) }
                    catch (e: Cancelled) { throw e } catch (e: Exception) { null }
                if (photo != null) emit(job, "photo") {
                    put("kind", kind); put("name", photo.name); put("size", photo.length()); put("mime", job.mimes[kind]); put("index", i)
                }
            }
        }

        // Portada: pequeña, sirve de vista previa inmediata. Si falla no pasa nada.
        if (coverUrls.isNotEmpty()) {
            val c = try { download(job, coverUrls, "cover", progress = false) } catch (e: Cancelled) { throw e } catch (e: Exception) { null }
            if (c != null) emit(job, "file") { put("kind", "cover"); put("size", c.length()); put("mime", job.mimes["cover"]) }
        }

        var hasVideo = false
        var hasAudio = false
        if (videoUrls.isNotEmpty() && !isPhotos) {
            emit(job, "status") { put("msg", "Descargando el vídeo…") }
            val v = download(job, videoUrls, "video", progress = true)
            if (v == null) throw TikError("No se pudo descargar el vídeo. Prueba otra vez en unos segundos.")
            hasVideo = true
            emit(job, "file") { put("kind", "video"); put("size", v.length()); put("mime", job.mimes["video"]); put("name", v.name) }
        } else if (isPhotos) {
            emit(job, "status") { put("msg", "Esta publicación es de fotos: no tiene vídeo. Se descarga solo el audio.") }
        } else {
            throw TikError("TikWM no devolvió ningún vídeo para este enlace (¿es privado o fue borrado?).")
        }

        if (audioUrls.isNotEmpty()) {
            val trackTitle = music?.optString("title").orEmpty().trim()
            if (trackTitle.isNotBlank()) job.base = sanitize(trackTitle + "_" + id)
            emit(job, "status") { put("msg", "Descargando el audio…") }
            val a = try { download(job, audioUrls, "audio", progress = true, wantAudio = true) } catch (e: Cancelled) { throw e } catch (e: Exception) { null }
            if (a != null) {
                hasAudio = true
                emit(job, "file") { put("kind", "audio"); put("size", a.length()); put("mime", job.mimes["audio"]); put("name", a.name) }
            } else {
                emit(job, "warn") { put("msg", "No se pudo obtener el audio por separado; el vídeo conserva su sonido.") }
            }
        }
        val hasPhotos = job.files.keys.any { it.startsWith("photo_") }\n        if (!hasVideo && !hasAudio && !hasPhotos) throw TikError("No se pudo descargar ningún archivo de esta publicación.")

        var saved: List<String> = emptyList()
        if (saveCopy) {
            emit(job, "status") { put("msg", "Guardando copia en Descargas/DCPI…") }
            saved = exportJob(job)
        }
        pruneOld(keepNewest = KEEP_JOBS, protect = job.id)
        emit(job, "ready") {
            put("hasVideo", hasVideo)
            put("hasAudio", hasAudio)
            put("hasPhotos", hasPhotos)
            put("saved", org.json.JSONArray(saved))
        }
    }

    // ------------------------------------------------------------------ TikWM

    private fun queryTikwm(job: Job, link: String): JSONObject {
        val api = API + "?url=" + URLEncoder.encode(link, "UTF-8") + "&hd=1"
        var lastMsg = ""
        for (attempt in 1..4) {
            check(job)
            val text = openFollowing(api, API_REFERER).use { c ->
                if (c.responseCode !in 200..299) throw TikError("TikWM respondió HTTP ${c.responseCode}.")
                c.inputStream.bufferedReader().readText()
            }
            val json = try { JSONObject(text) } catch (e: Exception) { throw TikError("Respuesta inesperada de TikWM.") }
            val code = json.optInt("code", -1)
            if (code == 0) {
                return json.optJSONObject("data") ?: throw TikError("TikWM no devolvió datos para este enlace.")
            }
            lastMsg = json.optString("msg")
            // Límite gratuito de TikWM: 1 petición por segundo → reintentar.
            if (lastMsg.contains("limit", ignoreCase = true) && attempt < 4) {
                emit(job, "status") { put("msg", "TikWM está limitando peticiones; reintentando…") }
                sleepCancelable(job, 1300)
                continue
            }
            break
        }
        throw TikError(
            when {
                lastMsg.contains("limit", true) -> "TikWM limita las peticiones gratuitas. Espera unos segundos y vuelve a intentarlo."
                lastMsg.contains("url", true) || lastMsg.contains("pars", true) -> "TikWM no pudo leer ese enlace. Revisa que sea público y esté completo."
                lastMsg.isNotBlank() -> "TikWM: $lastMsg"
                else -> "TikWM no pudo resolver el enlace."
            }
        )
    }

    /** Primer enlace de TikTok válido dentro de un texto pegado. */
    private fun firstTikTokLink(raw: String): String? {
        for (m in LINK_RE.findAll(raw)) {
            var s = m.value.trimEnd('.', ',', ';', ')', ']', '!', '?')
            if (!s.startsWith("http", ignoreCase = true)) s = "https://$s"
            val u = try { URL(s) } catch (e: Exception) { continue }
            val host = u.host.lowercase()
            if (host == "tiktok.com" || host.endsWith(".tiktok.com")) return "https://" + s.substringAfter("://")
        }
        return null
    }

    private fun resolveMediaUrl(raw: String?): String? {
        val s = raw?.trim().orEmpty()
        if (s.isEmpty()) return null
        return try {
            val abs = if (s.startsWith("//")) "https:$s" else URL(URL(API), s).toString()
            val https = if (abs.startsWith("http://")) "https://" + abs.removePrefix("http://") else abs
            if (https.startsWith("https://")) https else null
        } catch (e: Exception) {
            null
        }
    }

    // ------------------------------------------------------------------ descarga

    /** Prueba cada URL en orden hasta que una funcione. Devuelve el archivo local o null. */
    private fun download(job: Job, urls: List<String>, kind: String, progress: Boolean, wantAudio: Boolean = false): File? {
        for (u in urls) {
            check(job)
            try {
                val conn = openFollowing(u, API_REFERER)
                conn.use { c ->
                    if (c.responseCode !in 200..299) throw IOException("HTTP ${c.responseCode}")
                    val mime = (c.contentType ?: "").substringBefore(';').trim().lowercase()
                    if (mime.startsWith("text/") || mime.contains("json")) throw IOException("no es un archivo multimedia ($mime)")
                    if (kind == "video" && mime.startsWith("audio/")) throw IOException("tipo inesperado ($mime)")
                    if (wantAudio && mime.startsWith("image/")) throw IOException("tipo inesperado ($mime)")
                    val total = c.contentLengthLong
                    if (total > MAX_BYTES) throw TikError("El archivo es demasiado grande (${total / 1_000_000} MB).")
                    val finalMime = normalizeMime(kind, mime, u)
                    val dest = File(job.dir, job.base + "." + extFor(kind, finalMime))
                    val part = File(job.dir, dest.name + ".part")
                    var done = 0L
                    var lastEmit = 0L
                    c.inputStream.use { input ->
                        FileOutputStream(part).use { out ->
                            val buf = ByteArray(64 * 1024)
                            while (true) {
                                check(job)
                                val n = input.read(buf)
                                if (n < 0) break
                                out.write(buf, 0, n)
                                done += n
                                if (done > MAX_BYTES) throw TikError("El archivo supera el límite de ${MAX_BYTES / 1_000_000} MB.")
                                val now = System.currentTimeMillis()
                                if (progress && now - lastEmit > 150) {
                                    lastEmit = now
                                    emit(job, "progress") { put("kind", kind); put("done", done); put("total", total) }
                                }
                            }
                        }
                    }
                    if (done <= 0L) throw IOException("archivo vacío")
                    if (!part.renameTo(dest)) throw IOException("no se pudo guardar")
                    job.files[kind] = dest
                    job.mimes[kind] = finalMime
                    if (progress) emit(job, "progress") { put("kind", kind); put("done", done); put("total", done) }
                    Unit
                }
                return job.files[kind]
            } catch (e: Cancelled) {
                throw e
            } catch (e: TikError) {
                throw e
            } catch (e: Exception) {
                Log.w(TAG, "descarga $kind falló: ${e.message}")
            }
        }
        return null
    }

    /** Abre HTTPS siguiendo redirecciones a mano: solo https y nunca hacia direcciones internas. */
    private fun openFollowing(start: String, referer: String?): HttpURLConnection {
        var current = start
        repeat(6) {
            val u = URL(current)
            if (u.protocol != "https") throw IOException("solo se permite HTTPS")
            assertPublicHost(u.host)
            val c = u.openConnection() as HttpURLConnection
            c.instanceFollowRedirects = false
            c.connectTimeout = 15_000
            c.readTimeout = 30_000
            c.setRequestProperty("User-Agent", UA)
            c.setRequestProperty("Accept", "*/*")
            c.setRequestProperty("Accept-Language", "es,en;q=0.8")
            if (referer != null) c.setRequestProperty("Referer", referer)
            val code = c.responseCode
            if (code in 300..399) {
                val loc = c.getHeaderField("Location")
                c.disconnect()
                if (loc.isNullOrBlank()) throw IOException("redirección sin destino")
                current = URL(u, loc).toString()
                return@repeat
            }
            return c
        }
        throw IOException("demasiadas redirecciones")
    }

    private fun assertPublicHost(host: String) {
        val addrs = InetAddress.getAllByName(host)
        for (a in addrs) {
            if (a.isAnyLocalAddress || a.isLoopbackAddress || a.isLinkLocalAddress || a.isSiteLocalAddress)
                throw IOException("destino no permitido")
        }
    }

    private inline fun <T> HttpURLConnection.use(block: (HttpURLConnection) -> T): T =
        try { block(this) } finally { try { disconnect() } catch (_: Exception) {} }

    private fun normalizeMime(kind: String, mime: String, url: String): String {
        val path = url.substringBefore('?').lowercase()
        return when (kind) {
            "video" -> if (mime.startsWith("video/")) mime else "video/mp4"
            "cover" -> if (mime.startsWith("image/")) mime else "image/jpeg"
            else -> if (kind.startsWith("photo_")) {
                if (mime.startsWith("image/")) mime else "image/jpeg"
            } else when {
                mime.startsWith("audio/") -> mime
                path.endsWith(".m4a") || path.endsWith(".mp4") -> "audio/mp4"
                path.endsWith(".ogg") -> "audio/ogg"
                path.endsWith(".wav") -> "audio/wav"
                else -> "audio/mpeg"
            }
        }
    }

    private fun extFor(kind: String, mime: String): String = when {
        kind == "video" -> if (mime.contains("webm")) "webm" else "mp4"
        kind.startsWith("photo_") || kind == "photo" -> when { mime.contains("webp") -> "webp"; mime.contains("png") -> "png"; else -> "jpg" }
        kind == "cover" -> when { mime.contains("webp") -> "webp"; mime.contains("png") -> "png"; else -> "jpg" }
        mime.contains("mp4") || mime.contains("m4a") || mime.contains("aac") -> "m4a"
        mime.contains("ogg") -> "ogg"
        mime.contains("wav") -> "wav"
        else -> "mp3"
    }

    // ------------------------------------------------------------------ copia en Descargas

    @JavascriptInterface
    fun savePhotos(reqId: String, selectedJson: String) {
        val job = jobs[reqId] ?: return
        pool.execute {
            val selected = try { org.json.JSONArray(selectedJson) } catch (_: Exception) { org.json.JSONArray() }
            val paths = mutableListOf<String>()
            for (i in 0 until selected.length()) {
                val kind = selected.optString(i)
                if (!kind.matches(Regex("^photo_[0-9]{1,2}$"))) continue
                val src = job.files[kind] ?: continue
                exportToMediaLibrary(src, src.name, job.mimes[kind] ?: "image/jpeg", "photo")?.let { paths.add(it) }
            }
            emit(job, "photos_saved") { put("paths", org.json.JSONArray(paths)) }
        }
    }

    private fun exportJob(job: Job): List<String> {
        val out = mutableListOf<String>()
        for (kind in listOf("video", "audio")) {
            val src = job.files[kind] ?: continue
            val mime = job.mimes[kind] ?: "application/octet-stream"
            val saved = exportToMediaLibrary(src, src.name, mime, kind)
            if (saved != null) out.add(saved)
        }
        return out
    }

    /**
     * Guarda en las colecciones públicas de Android: vídeo en Movies/DCPI y audio en Music/DCPI.
     * MediaStore hace que aparezcan en Galería y en el reproductor de música sin permisos amplios.
     */
    private fun exportToMediaLibrary(src: File, displayName: String, mime: String, kind: String): String? = try {
        val folder = when (kind) { "audio" -> Environment.DIRECTORY_MUSIC; "photo" -> Environment.DIRECTORY_PICTURES; else -> Environment.DIRECTORY_MOVIES }
        if (Build.VERSION.SDK_INT >= 29) {
            val values = ContentValues().apply {
                put(MediaStore.MediaColumns.DISPLAY_NAME, displayName)
                put(MediaStore.MediaColumns.MIME_TYPE, mime)
                put(MediaStore.MediaColumns.RELATIVE_PATH, "$folder/DCPI")
                put(MediaStore.MediaColumns.IS_PENDING, 1)
            }
            val resolver = activity.contentResolver
            val collection = when (kind) { "audio" -> MediaStore.Audio.Media.EXTERNAL_CONTENT_URI; "photo" -> MediaStore.Images.Media.EXTERNAL_CONTENT_URI; else -> MediaStore.Video.Media.EXTERNAL_CONTENT_URI }
            val uri = resolver.insert(collection, values) ?: return null
            val ok = resolver.openOutputStream(uri)?.use { output ->
                src.inputStream().use { input -> input.copyTo(output) }
                true
            } ?: false
            values.clear()
            values.put(MediaStore.MediaColumns.IS_PENDING, 0)
            resolver.update(uri, values, null, null)
            if (ok) "$folder/DCPI/$displayName" else null
        } else {
            val dir = File(activity.getExternalFilesDir(folder), "DCPI").apply { mkdirs() }
            src.copyTo(File(dir, displayName), overwrite = true)
            "Android/data/${activity.packageName}/files/$folder/DCPI/$displayName"
        }
    } catch (e: Exception) {
        Log.w(TAG, "guardar en biblioteca multimedia", e)
        null
    }

    // ------------------------------------------------------------------ utilidades

    private fun check(job: Job) {
        if (job.cancelled.get() || Thread.currentThread().isInterrupted) throw Cancelled()
    }

    private fun sleepCancelable(job: Job, ms: Long) {
        val end = System.currentTimeMillis() + ms
        while (System.currentTimeMillis() < end) {
            check(job)
            try { Thread.sleep(100) } catch (e: InterruptedException) { throw Cancelled() }
        }
    }

    private fun sanitize(s: String): String =
        s.replace(Regex("[^A-Za-z0-9._-]"), "_").take(80).ifBlank { "tiktok" }

    private fun friendly(e: Exception): String = when (e) {
        is java.net.UnknownHostException -> "Sin conexión a Internet (no se pudo contactar con TikWM)."
        is java.net.SocketTimeoutException -> "TikWM tardó demasiado en responder. Inténtalo de nuevo."
        is javax.net.ssl.SSLException -> "Error de conexión segura (HTTPS) con TikWM."
        else -> "Error: " + (e.message ?: e.javaClass.simpleName)
    }

    private fun pruneOld(keepNewest: Int, protect: String?) {
        try {
            val dirs = root.listFiles { f -> f.isDirectory }?.sortedByDescending { it.lastModified() } ?: return
            val now = System.currentTimeMillis()
            dirs.forEachIndexed { i, d ->
                if (d.name == protect) return@forEachIndexed
                if (i >= keepNewest || now - d.lastModified() > MAX_AGE_MS) {
                    jobs.remove(d.name)
                    d.deleteRecursively()
                }
            }
        } catch (e: Exception) {
            Log.w(TAG, "limpieza", e)
        }
    }

    private fun emit(job: Job, type: String, fill: (JSONObject.() -> Unit)? = null) {
        val o = JSONObject()
        o.put("req", job.id)
        o.put("type", type)
        if (fill != null) o.fill()
        val js = "window.__dcpiTT&&window.__dcpiTT($o)"
        activity.runOnUiThread {
            try { web.evaluateJavascript(js, null) } catch (e: Exception) { Log.w(TAG, "emit", e) }
        }
    }
}
