package com.skillday.app;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.provider.Settings;

import androidx.core.content.ContextCompat;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import org.json.JSONException;

import java.util.HashSet;
import java.util.Set;

@CapacitorPlugin(name = "Blocker")
public class BlockerPlugin extends Plugin {

    @PluginMethod
    public void setConfig(PluginCall call) {
        SharedPreferences prefs = BlockGate.prefs(getContext());
        Set<String> packages = new HashSet<>();
        JSArray array = call.getArray("packages");
        if (array != null) {
            try {
                for (Object item : array.toList()) {
                    if (item != null) packages.add(item.toString());
                }
            } catch (JSONException ignored) {
            }
        }
        prefs.edit()
                .putBoolean("enabled", call.getBoolean("enabled", false))
                .putInt("screenTimeLimitMinutes", call.getInt("screenTimeLimitMinutes", 120))
                .putStringSet("packages", packages)
                .putString("taskTitle", call.getString("taskTitle", "today's task"))
                .putString("taskDate", call.getString("taskDate", ""))
                .putBoolean("taskComplete", call.getBoolean("taskComplete", false))
                .apply();
        call.resolve(status());
    }

    @PluginMethod
    public void startMonitoring(PluginCall call) {
        if (!BlockGate.hasUsageAccess(getContext())) {
            call.reject("Usage access is not granted.", "usage_access");
            return;
        }
        ContextCompat.startForegroundService(
                getContext(),
                new Intent(getContext(), BlockerService.class));
        call.resolve(status());
    }

    @PluginMethod
    public void stopMonitoring(PluginCall call) {
        getContext().stopService(new Intent(getContext(), BlockerService.class));
        BlockGate.prefs(getContext()).edit().putBoolean("monitoring", false).apply();
        call.resolve(status());
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        call.resolve(status());
    }

    @PluginMethod
    public void isTaskCompleteToday(PluginCall call) {
        JSObject result = new JSObject();
        result.put("complete", BlockGate.taskCompleteToday(getContext()));
        call.resolve(result);
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        String target = call.getString("target", "usage");
        Intent intent;
        if ("overlay".equals(target)) {
            intent = new Intent(
                    Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                    Uri.parse("package:" + getContext().getPackageName()));
        } else if ("notifications".equals(target)) {
            intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                    .putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName());
        } else {
            intent = new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS);
        }
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(intent);
        call.resolve();
    }

    @PluginMethod
    public void openApp(PluginCall call) {
        Intent intent = new Intent(getContext(), MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        getContext().startActivity(intent);
        call.resolve();
    }

    private JSObject status() {
        Context context = getContext();
        SharedPreferences prefs = BlockGate.prefs(context);
        boolean enabled = prefs.getBoolean("enabled", false);
        JSObject result = new JSObject();
        result.put("usageAccess", BlockGate.hasUsageAccess(context));
        result.put("overlay", Settings.canDrawOverlays(context));
        android.app.NotificationManager manager =
                (android.app.NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        result.put("notifications", manager == null || manager.areNotificationsEnabled());
        result.put("monitoring", prefs.getBoolean("monitoring", false));
        result.put("screenTimeMinutes", BlockGate.screenTimeTodayMinutes(context));
        result.put("screenTimeLimitMinutes", BlockGate.screenTimeLimitMinutes(context));
        result.put("blocked", enabled
                && BlockGate.hasUsageAccess(context)
                && BlockGate.hasTaskToday(context)
                && !BlockGate.blockedPackages(context).isEmpty()
                && BlockGate.screenTimeLimitPassed(context)
                && !BlockGate.taskCompleteToday(context));
        return result;
    }
}
