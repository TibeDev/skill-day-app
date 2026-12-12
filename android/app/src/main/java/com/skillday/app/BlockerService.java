package com.skillday.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStats;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;

import androidx.core.app.NotificationCompat;

import java.util.List;

public class BlockerService extends Service {
    private static final String CHANNEL_ID = "skillday_blocker";
    private static final int NOTIFICATION_ID = 1001;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private String lastForeground;
    private final Runnable poll = new Runnable() {
        @Override
        public void run() {
            checkForeground();
            handler.postDelayed(this, 700);
        }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        createChannel();
        startForeground(NOTIFICATION_ID, buildNotification());
        BlockGate.prefs(this).edit().putBoolean("monitoring", true).apply();
        handler.post(poll);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (!BlockGate.shouldMonitorToday(this)) {
            stopSelf();
        }
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        handler.removeCallbacks(poll);
        BlockGate.prefs(this).edit().putBoolean("monitoring", false).apply();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void checkForeground() {
        UsageStatsManager manager =
                (UsageStatsManager) getSystemService(Context.USAGE_STATS_SERVICE);
        if (manager == null) return;
        long now = System.currentTimeMillis();
        UsageEvents events = manager.queryEvents(now - 15000, now);
        if (events == null) return;
        UsageEvents.Event event = new UsageEvents.Event();
        while (events.hasNextEvent()) {
            events.getNextEvent(event);
            int type = event.getEventType();
            if (type == UsageEvents.Event.ACTIVITY_RESUMED
                    || type == UsageEvents.Event.MOVE_TO_FOREGROUND) {
                lastForeground = event.getPackageName();
            }
        }
        if (lastForeground == null) {
            List<UsageStats> stats = manager.queryUsageStats(
                    UsageStatsManager.INTERVAL_DAILY,
                    now - 60000,
                    now);
            long latest = 0;
            if (stats != null) {
                for (UsageStats stat : stats) {
                    if (stat.getLastTimeUsed() > latest) {
                        latest = stat.getLastTimeUsed();
                        lastForeground = stat.getPackageName();
                    }
                }
            }
        }
        if (lastForeground == null) return;
        if (!BlockGate.shouldBlock(this, lastForeground)) return;
        if (BlockActivity.active) return;
        Intent intent = new Intent(this, BlockActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK
                | Intent.FLAG_ACTIVITY_CLEAR_TOP
                | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        intent.putExtra("taskTitle", BlockGate.prefs(this).getString("taskTitle", "today's task"));
        startActivity(intent);
    }

    private void createChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager manager =
                (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (manager == null) return;
        NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "Skill Day blocking",
                NotificationManager.IMPORTANCE_LOW);
        channel.setDescription("Keeps app blocking active until today's task is done.");
        manager.createNotificationChannel(channel);
    }

    private Notification buildNotification() {
        Intent open = new Intent(this, MainActivity.class);
        open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent pending = PendingIntent.getActivity(
                this,
                0,
                open,
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        return new NotificationCompat.Builder(this, CHANNEL_ID)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle("Skill Day blocking is active")
                .setContentText("Blocked apps stay locked until today's task is done.")
                .setContentIntent(pending)
                .setOngoing(true)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .build();
    }
}
