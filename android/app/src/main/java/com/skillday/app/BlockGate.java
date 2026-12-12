package com.skillday.app;

import android.app.AppOpsManager;
import android.app.usage.UsageStats;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Process;

import java.time.LocalDate;
import java.util.Calendar;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

final class BlockGate {
    static final String PREFS = "skillday_blocker";

    private static long cachedAt;
    private static long cachedMinutes;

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

    static int screenTimeLimitMinutes(Context context) {
        return prefs(context).getInt("screenTimeLimitMinutes", 120);
    }

    static long screenTimeTodayMinutes(Context context) {
        long now = System.currentTimeMillis();
        if (now - cachedAt < 15000) return cachedMinutes;

        Calendar start = Calendar.getInstance();
        start.set(Calendar.HOUR_OF_DAY, 0);
        start.set(Calendar.MINUTE, 0);
        start.set(Calendar.SECOND, 0);
        start.set(Calendar.MILLISECOND, 0);

        long total = 0;
        UsageStatsManager manager =
                (UsageStatsManager) context.getSystemService(Context.USAGE_STATS_SERVICE);
        if (manager != null) {
            try {
                List<UsageStats> stats = manager.queryUsageStats(
                        UsageStatsManager.INTERVAL_BEST,
                        start.getTimeInMillis(),
                        now);
                if (stats != null) {
                    for (UsageStats stat : stats) {
                        if (stat.getPackageName().equals(context.getPackageName())) continue;
                        total += Math.max(0, stat.getTotalTimeInForeground());
                    }
                }
            } catch (RuntimeException ignored) {
            }
        }

        cachedMinutes = total / 60000;
        cachedAt = now;
        return cachedMinutes;
    }

    static boolean screenTimeLimitPassed(Context context) {
        int limit = screenTimeLimitMinutes(context);
        return limit > 0 && screenTimeTodayMinutes(context) >= limit;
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
        return screenTimeLimitPassed(context) && !taskCompleteToday(context);
    }
}
