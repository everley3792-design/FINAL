plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "app.ocshimeji"
    compileSdk = 36

    defaultConfig {
        applicationId = "app.ocshimeji"
        minSdk = 26 // TYPE_APPLICATION_OVERLAY
        targetSdk = 36
        versionCode = 6
        versionName = "4.0.0-p6"
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    buildFeatures { buildConfig = true }
    testOptions { unitTests.isReturnDefaultValues = true }
}

kotlin { compilerOptions { jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17) } }

dependencies {
    implementation("androidx.core:core-ktx:1.17.0")
    implementation("androidx.activity:activity-ktx:1.11.0")
    implementation("androidx.webkit:webkit:1.14.0")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20260814")
}

// The game is one self-contained HTML file built by Vite (`npm run build`).
val copyWeb by tasks.registering(Copy::class) {
    val dist = rootProject.file("../dist/index.html")
    doFirst { check(dist.exists()) { "Run `npm run build` in the repo root first (missing ${dist.path})" } }
    from(dist)
    into(layout.projectDirectory.dir("src/main/assets/www"))
}
tasks.named("preBuild") { dependsOn(copyWeb) }
