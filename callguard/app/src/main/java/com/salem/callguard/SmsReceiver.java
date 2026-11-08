package com.salem.callguard;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.provider.Telephony;
import android.telephony.SmsMessage;

/**
 * Checks incoming SMS against the lists. Matching messages are recorded in the
 * blocked log (with their text) and reported. Note: Android only lets the
 * default SMS app remove a message from the inbox; see README.
 */
public class SmsReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context ctx, Intent intent) {
        if (!Telephony.Sms.Intents.SMS_RECEIVED_ACTION.equals(intent.getAction())) return;
        SmsMessage[] parts = Telephony.Sms.Intents.getMessagesFromIntent(intent);
        if (parts == null || parts.length == 0) return;
        String from = parts[0].getOriginatingAddress();
        StringBuilder body = new StringBuilder();
        for (SmsMessage m : parts) body.append(m.getMessageBody());

        PendingResult pr = goAsync();
        new Thread(() -> {
            try {
                Filter.Decision d = Filter.decide(ctx, from, Db.KIND_SMS);
                if (d.block) {
                    Notifier.report(ctx, Db.KIND_SMS, from, d, body.toString());
                }
            } finally {
                pr.finish();
            }
        }).start();
    }
}
