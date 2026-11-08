package com.salem.callguard;

import android.net.Uri;
import android.telecom.Call;
import android.telecom.CallScreeningService;

/** Screens every incoming call (requires the "Call screening" role). */
public class GuardScreeningService extends CallScreeningService {

    @Override
    public void onScreenCall(Call.Details details) {
        if (details.getCallDirection() != Call.Details.DIRECTION_INCOMING) {
            respondToCall(details, new CallResponse.Builder().build());
            return;
        }
        Uri handle = details.getHandle();
        String number = handle == null ? null : handle.getSchemeSpecificPart();

        Filter.Decision d = Filter.decide(this, number, Db.KIND_CALL);
        CallResponse.Builder r = new CallResponse.Builder();
        if (d.block) {
            if (Db.ACTION_VOICEMAIL.equals(d.action)) {
                // Phone does not ring; the unanswered call falls through to voicemail.
                r.setSilenceCall(true);
            } else {
                // BLOCK: hang up. FORWARD: rejected as "busy", so the carrier's
                // call-forward-on-busy target (set in Settings) receives the call.
                r.setDisallowCall(true)
                 .setRejectCall(true)
                 .setSkipNotification(true)
                 .setSkipCallLog(Db.ACTION_BLOCK.equals(d.action));
            }
            Notifier.report(this, Db.KIND_CALL, number, d, null);
        }
        respondToCall(details, r.build());
    }
}
