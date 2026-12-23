package io.github.selvabenz.suvadi;

import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.view.View;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * The colour behind the web app. On an older WebView (before 140) Capacitor
 * keeps the page clear of the status and gesture bars by padding it, and those
 * strips show the window behind: without this they stay white under a dark
 * theme. The web app sends its theme's background (src/lib/native.ts).
 */
@CapacitorPlugin(name = "Shell")
public class ShellPlugin extends Plugin {

    @PluginMethod
    public void setBackground(PluginCall call) {
        final int color;
        try {
            color = Color.parseColor(call.getString("color", ""));
        } catch (IllegalArgumentException e) {
            call.reject("not a colour");
            return;
        }
        getActivity().runOnUiThread(() -> {
            getActivity().getWindow().setBackgroundDrawable(new ColorDrawable(color));
            if (bridge.getWebView().getParent() instanceof View parent) {
                parent.setBackgroundColor(color);
            }
            call.resolve();
        });
    }
}
