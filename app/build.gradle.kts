plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.example.screenmirror"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.example.screenmirror"
        minSdk = 26
        targetSdk = 34
        versionCode = 3
        versionName = "1.2"
        buildConfigField("String", "GITHUB_OWNER", "\"sabahatfaizan\"")
        buildConfigField("String", "GITHUB_REPO", "\"Mirrzr\"")
    }

    // A fixed debug keystore, committed to the repo, so every build from GitHub
    // Actions (or from Android Studio) is signed the same way. Without this, a
    // freshly-generated debug key on each CI run would make the in-app updater's
    // installs fail with "App not installed" / signature mismatch.
    signingConfigs {
        getByName("debug") {
            storeFile = file("$rootDir/keystore/debug.keystore")
            storePassword = "android"
            keyAlias = "androiddebugkey"
            keyPassword = "android"
        }
    }

    buildTypes {
        debug {
            signingConfig = signingConfigs.getByName("debug")
        }
        release {
            isMinifyEnabled = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
    buildFeatures {
        viewBinding = true
        buildConfig = true
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("com.google.android.material:material:1.12.0")
    implementation("androidx.constraintlayout:constraintlayout:2.1.4")
}
