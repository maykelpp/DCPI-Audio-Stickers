#!/data/data/com.termux/files/usr/bin/sh
# Compila el APK debug desde Termux sin tocar los archivos de Gradle del proyecto.
# Requisitos: pkg install openjdk-17 gradle aapt2 (y el SDK de Android configurado en ANDROID_HOME o android/local.properties).
set -e
cd "$(dirname "$0")/android"
EXTRA=""
if [ -x /data/data/com.termux/files/usr/bin/aapt2 ]; then
  EXTRA="-Pandroid.aapt2FromMavenOverride=/data/data/com.termux/files/usr/bin/aapt2"
fi
gradle assembleDebug --no-daemon --stacktrace $EXTRA
cp app/build/outputs/apk/debug/app-debug.apk ../stickers-con-sonido.apk
echo "APK listo: $(cd .. && pwd)/stickers-con-sonido.apk"
