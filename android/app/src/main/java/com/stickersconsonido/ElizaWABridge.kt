package com.stickersconsonido

import android.app.Activity
import android.content.ContentValues
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.os.ParcelFileDescriptor
import android.provider.DocumentsContract
import android.provider.MediaStore
import android.util.Base64
import android.util.Log
import android.webkit.JavascriptInterface
import android.webkit.WebView
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.util.concurrent.Executors

/** Acceso SAF explícito a la carpeta de estados que el usuario elija. */
class ElizaWABridge(private val activity: Activity, private val web: WebView) {
    companion object {
        const val NAME = "ElizaWA"
        const val REQ_FOLDER = 2002
        private const val TAG = "ElizaWA"
        private const val PREFS = "elizawa"
        private const val TREE = "statuses_tree"
        private const val SAVED = "saved_ids"        // estados ya copiados al archivo (por URI)
        private const val AUTO = "auto_save"         // guardado automático activado
        private const val THUMB_PX = 320            // lado mayor de la miniatura
        private const val MAX_PREVIEWS = 60             // máximo de miniaturas por lista de estados
        private const val THUMB_CACHE_MAX = 150
        private const val CHUNK_MAX = 1024 * 1024       // trozo máximo hacia JS (antes de base64)
    }

    private val pool = Executors.newSingleThreadExecutor()
    private val main = Handler(Looper.getMainLooper())
    private val archiveDir = File(activity.filesDir, "elizawa/archive").apply { mkdirs() }
    @Volatile private var treeUri: Uri? = activity.getSharedPreferences(PREFS, 0)
        .getString(TREE, null)?.let { Uri.parse(it) }
    private val thumbCache = LinkedHashMap<String, String>() // solo se usa desde el hilo del pool
    @Volatile private var autoSave: Boolean = activity.getSharedPreferences(PREFS, 0).getBoolean(AUTO, false)
    private class Row(val uri: Uri, val name: String, val mime: String, val size: Long, val modified: Long)

    @JavascriptInterface fun available(): Boolean = true

    @JavascriptInterface fun pickFolder() {
        main.post {
            val intent = Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).apply {
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION)
            }
            try { activity.startActivityForResult(intent, REQ_FOLDER) }
            catch (e: Exception) { Log.e(TAG, "No se pudo abrir selector", e); event("error", "No se pudo abrir el selector de carpetas") }
        }
    }

    fun onFolderResult(resultCode: Int, data: Intent?) {
        if (resultCode != Activity.RESULT_OK || data?.data == null) {
            event("error", "No se seleccionó ninguna carpeta")
            return
        }
        val uri = data.data!!
        val flags = data.flags and (Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION)
        try {
            activity.contentResolver.takePersistableUriPermission(uri, flags)
            treeUri = uri
            activity.getSharedPreferences(PREFS, 0).edit().putString(TREE, uri.toString()).apply()
            event("folder", "Carpeta de estados vinculada")
        } catch (e: Exception) {
            Log.e(TAG, "Permiso SAF", e)
            event("error", "Android no permitió conservar el acceso a esa carpeta")
        }
    }

    @JavascriptInterface fun hasFolder(): Boolean = treeUri != null

    @JavascriptInterface fun listStatuses() {
        val tree = treeUri
        if (tree == null) { event("error", "Primero selecciona la carpeta .Statuses") ; return }
        pool.execute {
            try {
                val rootId = DocumentsContract.getTreeDocumentId(tree)
                val children = DocumentsContract.buildChildDocumentsUriUsingTree(tree, rootId)
                val rows = mutableListOf<Row>()
                activity.contentResolver.query(children,
                    arrayOf(DocumentsContract.Document.COLUMN_DOCUMENT_ID, DocumentsContract.Document.COLUMN_DISPLAY_NAME,
                        DocumentsContract.Document.COLUMN_MIME_TYPE, DocumentsContract.Document.COLUMN_SIZE,
                        DocumentsContract.Document.COLUMN_LAST_MODIFIED), null, null,
                    "${DocumentsContract.Document.COLUMN_LAST_MODIFIED} DESC")?.use { c ->
                    val idCol = c.getColumnIndex(DocumentsContract.Document.COLUMN_DOCUMENT_ID)
                    val nameCol = c.getColumnIndex(DocumentsContract.Document.COLUMN_DISPLAY_NAME)
                    val mimeCol = c.getColumnIndex(DocumentsContract.Document.COLUMN_MIME_TYPE)
                    val sizeCol = c.getColumnIndex(DocumentsContract.Document.COLUMN_SIZE)
                    val dateCol = c.getColumnIndex(DocumentsContract.Document.COLUMN_LAST_MODIFIED)
                    while (c.moveToNext()) {
                        val mime = c.getString(mimeCol) ?: ""
                        if (!mime.startsWith("image/") && !mime.startsWith("video/")) continue
                        val id = c.getString(idCol)
                        val uri = DocumentsContract.buildDocumentUriUsingTree(tree, id)
                        rows.add(Row(uri, c.getString(nameCol) ?: "Estado", mime,
                            if (c.isNull(sizeCol)) 0L else c.getLong(sizeCol),
                            if (c.isNull(dateCol)) 0L else c.getLong(dateCol)))
                    }
                }
                // Primero la lista sin miniaturas (rápida) y después la misma con vista previa.
                postStatuses(rows, false)
                autoSaveNew(rows)
                if (rows.isNotEmpty()) postStatuses(rows, true)
            } catch (e: Exception) {
                Log.e(TAG, "listStatuses", e)
                event("error", "No se pudo leer la carpeta. Comprueba que siga autorizada.")
            }
        }
    }

    private fun postStatuses(rows: List<Row>, withThumbs: Boolean) {
        val arr = JSONArray()
        for ((i, r) in rows.withIndex()) {
            val obj = JSONObject().put("id", r.uri.toString()).put("name", r.name)
                .put("mime", r.mime).put("size", r.size).put("modified", r.modified)
            if (withThumbs && i < MAX_PREVIEWS) {
                val th = cachedThumb(r.uri.toString() + "#" + r.modified + "#" + r.size, r.uri, r.mime)
                if (th != null) obj.put("preview", th)
            }
            arr.put(obj)
        }
        val payload = JSONObject().put("items", arr)
        main.post { web.evaluateJavascript("window.__elizaWA && window.__elizaWA.onList(${JSONObject.quote(payload.toString())})", null) }
    }

    @JavascriptInterface fun archive(uriText: String) {
        val uri = try { Uri.parse(uriText) } catch (_: Exception) { event("error", "Archivo no válido"); return }
        if (!insideTree(uri)) { event("error", "Ese archivo no está en la carpeta autorizada"); return }
        pool.execute {
            try {
                val name = safeName(queryName(uri) ?: "estado_${System.currentTimeMillis()}")
                var dest = File(archiveDir, name)
                if (dest.exists()) dest = File(archiveDir, "${System.currentTimeMillis()}_$name")
                activity.contentResolver.openInputStream(uri).use { input ->
                    requireNotNull(input) { "No se pudo abrir el estado" }
                    FileOutputStream(dest).use { output -> input.copyTo(output) }
                }
                remember(listOf(uriText))
                val obj = JSONObject().put("name", dest.name).put("size", dest.length()).put("path", dest.absolutePath)
                main.post { web.evaluateJavascript("window.__elizaWA && window.__elizaWA.onArchived(${JSONObject.quote(obj.toString())})", null) }
            } catch (e: Exception) {
                Log.e(TAG, "archive", e)
                event("error", "No se pudo guardar el estado")
            }
        }
    }

    // ---- guardado automático y registro de estados ya guardados
    @JavascriptInterface fun autoSaveEnabled(): Boolean = autoSave

    @JavascriptInterface fun setAutoSave(on: Boolean) {
        autoSave = on
        activity.getSharedPreferences(PREFS, 0).edit().putBoolean(AUTO, on).apply()
    }

    /** URIs de estados que ya están copiados en el archivo (JSON). */
    @JavascriptInterface fun savedIds(): String = JSONArray(savedSet()).toString()

    private fun savedSet(): MutableSet<String> =
        HashSet<String>(activity.getSharedPreferences(PREFS, 0).getStringSet(SAVED, emptySet()) ?: emptySet())

    private fun remember(ids: Collection<String>) {
        val set = savedSet()
        if (set.size > 3000) set.clear()
        set.addAll(ids)
        activity.getSharedPreferences(PREFS, 0).edit().putStringSet(SAVED, set).apply()
    }

    private fun copyToArchive(uri: Uri, displayName: String): File? = try {
        val name = safeName(displayName)
        var dest = File(archiveDir, name)
        if (dest.exists()) dest = File(archiveDir, "${System.currentTimeMillis()}_$name")
        activity.contentResolver.openInputStream(uri).use { input ->
            requireNotNull(input) { "No se pudo abrir el estado" }
            FileOutputStream(dest).use { output -> input.copyTo(output) }
        }
        dest
    } catch (e: Exception) {
        Log.w(TAG, "copyToArchive", e)
        null
    }

    /** Copia al archivo los estados que aún no se habían guardado (solo si el guardado automático está activo). */
    private fun autoSaveNew(rows: List<Row>) {
        if (!autoSave) return
        val done = savedSet()
        val fresh = ArrayList<String>()
        for (r in rows) {
            val key = r.uri.toString()
            if (done.contains(key)) continue
            if (copyToArchive(r.uri, r.name) != null) fresh.add(key)
        }
        if (fresh.isNotEmpty()) {
            remember(fresh)
            event("info", "Guardado automático: ${fresh.size} " + (if (fresh.size == 1) "estado nuevo" else "estados nuevos"))
            postArchiveList()
        }
    }

    // ---- guardar en la galería del teléfono
    /** Copia un estado o un archivo guardado a la galería (Imágenes/Vídeos › ElizaWA). */
    @JavascriptInterface fun saveToGallery(source: String, id: String, name: String, mime: String) {
        pool.execute {
            try {
                val display = safeName(name)
                val where: String = when (source) {
                    "status" -> {
                        val uri = Uri.parse(id)
                        if (!insideTree(uri)) { event("error", "Ese archivo no está en la carpeta autorizada"); return@execute }
                        toGallery(display, mime) { out ->
                            activity.contentResolver.openInputStream(uri).use { input ->
                                requireNotNull(input) { "No se pudo abrir el archivo" }
                                input.copyTo(out)
                            }
                        }
                    }
                    "archive" -> {
                        val f = archiveFile(id)
                        if (f == null) { event("error", "Archivo no encontrado"); return@execute }
                        toGallery(display, mime) { out -> FileInputStream(f).use { input -> input.copyTo(out) } }
                    }
                    else -> { event("error", "Origen no válido"); return@execute }
                }
                event("info", "Guardado en la galería: $where")
            } catch (e: Exception) {
                Log.e(TAG, "saveToGallery", e)
                event("error", "No se pudo guardar en la galería")
            }
        }
    }

    /** Guarda en la galería datos generados en la interfaz (sticker .webp, audio .ogg), recibidos en base64. */
    @JavascriptInterface fun saveDataToGallery(name: String, mime: String, base64: String) {
        pool.execute {
            try {
                val bytes = Base64.decode(base64, Base64.DEFAULT)
                val where = toGallery(safeName(name), mime) { out -> out.write(bytes) }
                event("info", "Guardado en la galería: $where")
            } catch (e: Exception) {
                Log.e(TAG, "saveDataToGallery", e)
                event("error", "No se pudo guardar en la galería")
            }
        }
    }

    /** Android 10+: MediaStore (Imágenes/Vídeos/Música › ElizaWA). Android 8–9: carpeta de la app, sin permisos. */
    private fun toGallery(displayName: String, mime: String, write: (java.io.OutputStream) -> Unit): String {
        val kind = when {
            mime.startsWith("video/") -> "video"
            mime.startsWith("audio/") -> "audio"
            mime.startsWith("image/") -> "image"
            else -> throw IllegalArgumentException("Tipo de archivo no permitido")
        }
        if (Build.VERSION.SDK_INT >= 29) {
            val folder = when (kind) {
                "video" -> Environment.DIRECTORY_MOVIES
                "audio" -> Environment.DIRECTORY_MUSIC
                else -> Environment.DIRECTORY_PICTURES
            }
            val rel = "$folder/ElizaWA"
            val collection = when (kind) {
                "video" -> MediaStore.Video.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
                "audio" -> MediaStore.Audio.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
                else -> MediaStore.Images.Media.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY)
            }
            val values = ContentValues().apply {
                put(MediaStore.MediaColumns.DISPLAY_NAME, displayName)
                put(MediaStore.MediaColumns.MIME_TYPE, mime)
                put(MediaStore.MediaColumns.RELATIVE_PATH, rel)
                put(MediaStore.MediaColumns.IS_PENDING, 1)
            }
            val resolver = activity.contentResolver
            val uri = resolver.insert(collection, values) ?: throw IllegalStateException("MediaStore no creó el archivo")
            try {
                val out = resolver.openOutputStream(uri) ?: throw IllegalStateException("Sin salida de escritura")
                out.use { write(it) }
                values.clear()
                values.put(MediaStore.MediaColumns.IS_PENDING, 0)
                resolver.update(uri, values, null, null)
            } catch (e: Exception) {
                try { resolver.delete(uri, null, null) } catch (_: Exception) { }
                throw e
            }
            return "$rel/$displayName"
        }
        val dir = File(activity.getExternalFilesDir(Environment.DIRECTORY_PICTURES), "ElizaWA").apply { mkdirs() }
        FileOutputStream(File(dir, displayName)).use { write(it) }
        return "Android/data/${activity.packageName}/files/Pictures/ElizaWA/$displayName (en Android 8–9 no aparece en la galería)"
    }

    @JavascriptInterface fun listArchive() {
        pool.execute { postArchiveList() }
    }

    private fun postArchiveList() {
        val arr = JSONArray()
        archiveDir.listFiles()?.filter { it.isFile }?.sortedByDescending { it.lastModified() }?.forEach {
            val mime = mimeFor(it.name)
            val obj = JSONObject().put("id", it.name).put("name", it.name).put("size", it.length())
                .put("modified", it.lastModified()).put("mime", mime)
            val th = cachedThumb("archive/" + it.name + "#" + it.lastModified() + "#" + it.length(), Uri.fromFile(it), mime)
            if (th != null) obj.put("preview", th)
            arr.put(obj)
        }
        val payload = JSONObject().put("items", arr)
        main.post { web.evaluateJavascript("window.__elizaWA && window.__elizaWA.onArchiveList(${JSONObject.quote(payload.toString())})", null) }
    }

    /** Borra un archivo guardado en el almacenamiento privado de la app (nunca toca la carpeta de WhatsApp). */
    @JavascriptInterface fun deleteArchive(name: String) {
        pool.execute {
            try {
                val f = archiveFile(name)
                if (f == null || !f.delete()) {
                    event("error", "No se pudo borrar el archivo guardado")
                } else {
                    event("info", "Eliminado del archivo: " + f.name)
                    postArchiveList()
                }
            } catch (e: Exception) {
                Log.e(TAG, "deleteArchive", e)
                event("error", "No se pudo borrar el archivo guardado")
            }
        }
    }

    /**
     * Devuelve un trozo del archivo en base64 para pasarlo al editor (JavaScript).
     * source = "status" (id = URI dentro de la carpeta autorizada) o "archive" (id = nombre del archivo guardado).
     * Cadena vacía = error o fin del archivo.
     */
    @JavascriptInterface fun readChunk(source: String, id: String, offset: Int, length: Int): String {
        if (offset < 0 || length <= 0) return ""
        val want = minOf(length, CHUNK_MAX)
        return try {
            when (source) {
                "status" -> {
                    val uri = Uri.parse(id)
                    if (!insideTree(uri)) {
                        ""
                    } else {
                        val pfd = activity.contentResolver.openFileDescriptor(uri, "r")
                        if (pfd == null) "" else ParcelFileDescriptor.AutoCloseInputStream(pfd).use { input -> encodeRange(input, offset, want) }
                    }
                }
                "archive" -> {
                    val f = archiveFile(id)
                    if (f == null) "" else FileInputStream(f).use { input -> encodeRange(input, offset, want) }
                }
                else -> ""
            }
        } catch (e: Exception) {
            Log.w(TAG, "readChunk", e)
            ""
        }
    }

    private fun encodeRange(input: FileInputStream, offset: Int, want: Int): String {
        val ch = input.channel
        val size = ch.size()
        if (offset.toLong() >= size) return ""
        val n = minOf(want.toLong(), size - offset).toInt()
        val buf = ByteArray(n)
        ch.position(offset.toLong())
        var got = 0
        while (got < n) {
            val r = input.read(buf, got, n - got)
            if (r < 0) break
            got += r
        }
        return if (got <= 0) "" else Base64.encodeToString(buf, 0, got, Base64.NO_WRAP)
    }

    /** Solo se leen documentos que están dentro de la carpeta que el usuario autorizó. */
    private fun insideTree(uri: Uri): Boolean {
        val tree = treeUri ?: return false
        return try {
            if (uri.authority != tree.authority) return false
            val rootId = DocumentsContract.getTreeDocumentId(tree)
            val docId = DocumentsContract.getDocumentId(uri)
            docId == rootId || docId.startsWith(rootId.trimEnd('/') + "/")
        } catch (_: Exception) { false }
    }

    /** Archivo guardado por nombre, solo si está directamente dentro de la carpeta privada de archivo. */
    private fun archiveFile(name: String): File? {
        if (name.isBlank() || name.contains('/') || name.contains('\\')) return null
        val f = File(archiveDir, name)
        return if (f.isFile && f.canonicalFile.parentFile == archiveDir.canonicalFile) f else null
    }

    private fun mimeFor(name: String): String {
        val n = name.lowercase()
        return when {
            n.endsWith(".mp4") || n.endsWith(".m4v") -> "video/mp4"
            n.endsWith(".3gp") -> "video/3gpp"
            n.endsWith(".webm") -> "video/webm"
            n.endsWith(".mkv") -> "video/x-matroska"
            n.endsWith(".mov") -> "video/quicktime"
            n.endsWith(".png") -> "image/png"
            n.endsWith(".webp") -> "image/webp"
            n.endsWith(".gif") -> "image/gif"
            else -> "image/jpeg"
        }
    }

    // ---- miniaturas (JPEG pequeño en base64)
    private fun cachedThumb(key: String, uri: Uri, mime: String): String? {
        thumbCache[key]?.let { return it }
        val t = makeThumb(uri, mime) ?: return null
        if (thumbCache.size >= THUMB_CACHE_MAX) thumbCache.clear()
        thumbCache[key] = t
        return t
    }

    private fun makeThumb(uri: Uri, mime: String): String? = try {
        val bmp: Bitmap? = if (mime.startsWith("video/")) videoFrame(uri) else imageThumb(uri)
        if (bmp == null) {
            null
        } else {
            val out = ByteArrayOutputStream()
            bmp.compress(Bitmap.CompressFormat.JPEG, 72, out)
            bmp.recycle()
            Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
        }
    } catch (_: Exception) { null }

    private fun imageThumb(uri: Uri): Bitmap? {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        activity.contentResolver.openFileDescriptor(uri, "r")?.use { pfd ->
            BitmapFactory.decodeFileDescriptor(pfd.fileDescriptor, null, bounds)
        }
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null
        var sample = 1
        while (bounds.outWidth / sample > THUMB_PX * 2 || bounds.outHeight / sample > THUMB_PX * 2) sample *= 2
        val opts = BitmapFactory.Options().apply { inSampleSize = sample }
        val bmp = activity.contentResolver.openFileDescriptor(uri, "r")?.use { pfd ->
            BitmapFactory.decodeFileDescriptor(pfd.fileDescriptor, null, opts)
        } ?: return null
        return scaleDown(bmp)
    }

    private fun videoFrame(uri: Uri): Bitmap? {
        val r = MediaMetadataRetriever()
        return try {
            r.setDataSource(activity, uri)
            val f = r.getFrameAtTime(0, MediaMetadataRetriever.OPTION_CLOSEST_SYNC)
            if (f == null) null else scaleDown(f)
        } catch (_: Exception) {
            null
        } finally {
            try { r.release() } catch (_: Exception) { }
        }
    }

    private fun scaleDown(src: Bitmap): Bitmap {
        val longest = maxOf(src.width, src.height)
        if (longest <= THUMB_PX) return src
        val f = THUMB_PX.toFloat() / longest
        val w = maxOf(1, (src.width * f).toInt())
        val h = maxOf(1, (src.height * f).toInt())
        val out = Bitmap.createScaledBitmap(src, w, h, true)
        if (out !== src) src.recycle()
        return out
    }

    private fun queryName(uri: Uri): String? = try {
        activity.contentResolver.query(uri, arrayOf(DocumentsContract.Document.COLUMN_DISPLAY_NAME), null, null, null)?.use {
            if (it.moveToFirst()) it.getString(0) else null
        }
    } catch (_: Exception) { null }

    private fun safeName(s: String): String = s.replace(Regex("[^A-Za-z0-9._-]"), "_").take(100).ifBlank { "estado" }
    private fun event(type: String, message: String) {
        val t = JSONObject.quote(type); val m = JSONObject.quote(message)
        main.post { web.evaluateJavascript("window.__elizaWA && window.__elizaWA.onEvent($t,$m)", null) }
    }

    fun shutdown() { pool.shutdownNow() }
}
