package com.skillday.app;

import android.app.AppOpsManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Process;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.format.DateTimeFormatter;
import java.util.HashSet;
import java.util.Set;

final class BlockGate {
    static final String PREFS = "skillday_blocker";

    private BlockGate() {}

    static SharedPreferences prefs(Context context) {
        return context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    static boolean hasUsageAccess(Context context) {
        AppOpsManager appOps = (AppOpsManager) context.getSystemService(Context.APP_OPS_SERVICE);
        if (appOps == null) return false;
        int mode = appOps.checkOpNoThrow(
                AppOpsManager.OPSTR_GET_USAGE_STATS,
                Process.myUid(),
                context.getPackageName());
        return mode == AppOpsManager.MODE_ALLOWED;
    }

    static boolean hasTaskToday(Context context) {
        return LocalDate.now().toString().equals(prefs(context).getString("taskDate", ""));
    }

    static boolean taskCompleteToday(Context context) {
        SharedPreferences prefs = prefs(context);
        return prefs.getBoolean("taskComplete", false) && hasTaskToday(context);
    }

    static boolean shouldMonitorToday(Context context) {
        return prefs(context).getBoolean("enabled", false)
                && hasUsageAccess(context)
                && hasTaskToday(context)
                && !taskCompleteToday(context);
    }

    static boolean deadlinePassed(Context context) {
        String raw = prefs(context).getString("deadlineTime", "19:00");
        try {
            LocalTime deadline = LocalTime.parse(raw, DateTimeFormatter.ofPattern("HH:mm"));
            return !LocalTime.now().isBefore(deadline);
        } catch (RuntimeException ignored) {
            return false;
        }
    }

    static Set<String> blockedPackages(Context context) {
        return new HashSet<>(prefs(context).getStringSet("packages", new HashSet<>()));
    }

    static boolean shouldBlock(Context context, String packageName) {
        if (packageName == null || packageName.isEmpty()) return false;
        if (packageName.equals(context.getPackageName())) return false;
        if (!prefs(context).getBoolean("enabled", false)) return false;
        if (!hasTaskToday(context)) return false;
        if (!blockedPackages(context).contains(packageName)) return false;
        return deadlinePassed(context) && !taskCompleteToday(context);
    }
}
