plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// Keystore fija (la inyecta el workflow desde secretos). Sin ella se usa la clave debug.
val ksPath: String? = System.getenv("KEYSTORE_PATH")?.takeIf { it.isNotBlank() }

android {
    namespace = "com.stickersconsonido"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.stickersconsonido"
        minSdk = 26
        targetSdk = 34
        // versionCode debe subir en cada build para que Android acepte la actualización encima
        versionCode = System.getenv("VERSION_CODE")?.toIntOrNull() ?: 2
        versionName = System.getenv("VERSION_NAME") ?: "1.2"
    }

    signingConfigs {
        if (ksPath != null) {
            create("ci") {
                storeFile = File(ksPath)
                storePassword = System.getenv("KEYSTORE_PASSWORD")
                keyAlias = System.getenv("KEY_ALIAS")
                keyPassword = System.getenv("KEY_PASSWORD")
            }
        }
    }

    buildTypes {
        getByName("debug") {
            if (ksPath != null) signingConfig = signingConfigs.getByName("ci")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}
