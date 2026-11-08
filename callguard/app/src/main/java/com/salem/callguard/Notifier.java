package com.salem.callguard;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.telephony.SmsManager;
import android.text.TextUtils;
import android.text.format.DateFormat;
import android.util.Log;

import java.util.Date;

/** Records a blocked event and tells the user about it (notification and/or SMS report). */
public final class Notifier {
    private static final String CHANNEL = "blocked";
    private Notifier() { }

    public static void report(Context ctx, String kind, String number, Filter.Decision d, String body) {
        String shown = TextUtils.isEmpty(number) ? "Hidden number" : number;
        Db.get(ctx).log(kind, number, d.action, d.reason, body);

        String what;
        if (Db.KIND_SMS.equals(kind)) what = "Message from " + shown + " blocked";
        else if (Db.ACTION_VOICEMAIL.equals(d.action)) what = "Call from " + shown + " sent to voicemail";
        else if (Db.ACTION_FORWARD.equals(d.action)) what = "Call from " + shown + " forwarded";
        else what = "Call from " + shown + " blocked";

        Prefs prefs = new Prefs(ctx);
        if (prefs.notifyOn()) notifyLocal(ctx, what, d.reason);
        if (prefs.smsReport() && !TextUtils.isEmpty(prefs.smsReportNumber())) {
            String time = DateFormat.getDateFormat(ctx).format(new Date()) + " "
                    + DateFormat.getTimeFormat(ctx).format(new Date());
            sendSms(ctx, prefs.smsReportNumber(), "Call Guard: " + what + " at " + time + ". " + d.reason);
        }
    }

    private static void notifyLocal(Context ctx, String title, String text) {
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        if (nm == null) return;
        if (nm.getNotificationChannel(CHANNEL) == null) {
            nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Blocked calls & messages",
                    NotificationManager.IMPORTANCE_LOW));
        }
        if (ctx.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
                && android.os.Build.VERSION.SDK_INT >= 33) return;
        PendingIntent pi = PendingIntent.getActivity(ctx, 0,
                new Intent(ctx, LogActivity.class), PendingIntent.FLAG_IMMUTABLE);
        Notification n = new Notification.Builder(ctx, CHANNEL)
                .setSmallIcon(android.R.drawable.ic_menu_call)
                .setContentTitle(title)
                .setContentText(text)
                .setContentIntent(pi)
                .setAutoCancel(true)
                .build();
        nm.notify((int) (System.currentTimeMillis() & 0x7FFFFFF), n);
    }

    public static boolean sendSms(Context ctx, String to, String text) {
        if (ctx.checkSelfPermission(Manifest.permission.SEND_SMS) != PackageManager.PERMISSION_GRANTED) {
            return false;
        }
        try {
            SmsManager sms = ctx.getSystemService(SmsManager.class);
            if (sms == null) sms = SmsManager.getDefault();
            sms.sendMultipartTextMessage(to, null, sms.divideMessage(text), null, null);
            return true;
        } catch (Exception e) {
            Log.w("CallGuard", "SMS report failed", e);
            return false;
        }
    }
}
