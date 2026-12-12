package com.skillday.app;

import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(BlockerPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        WebView webView = getBridge().getWebView();
        ViewCompat.setOnApplyWindowInsetsListener(webView, (view, insets) -> {
            androidx.core.graphics.Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars());
            String js = String.format(
                "document.documentElement.style.setProperty('--safe-area-inset-top','%dpx');"
                    + "document.documentElement.style.setProperty('--safe-area-inset-right','%dpx');"
                    + "document.documentElement.style.setProperty('--safe-area-inset-bottom','%dpx');"
                    + "document.documentElement.style.setProperty('--safe-area-inset-left','%dpx');",
                bars.top, bars.right, bars.bottom, bars.left);
            webView.post(() -> webView.evaluateJavascript(js, null));
            return insets;
        });
    }
}
