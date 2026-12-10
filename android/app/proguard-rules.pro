# JS bridge methods are called by name from the WebView.
-keepclassmembers class app.ocshimeji.Bridge {
    @android.webkit.JavascriptInterface <methods>;
}
