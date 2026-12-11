package com.skillday.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

import androidx.core.content.ContextCompat;

public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        boolean enabled = BlockGate.prefs(context).getBoolean("enabled", false);
        if (!enabled || !BlockGate.hasUsageAccess(context)) return;
        ContextCompat.startForegroundService(
                context,
                new Intent(context, BlockerService.class));
    }
}
