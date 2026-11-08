package com.salem.callguard;

import android.Manifest;
import android.content.Context;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.provider.ContactsContract;
import android.text.TextUtils;

import java.util.List;

/** Decides what to do with an incoming call or message. */
public final class Filter {

    public static final class Decision {
        public final boolean block;
        public final String action; // Db.ACTION_*
        public final String reason;

        Decision(boolean block, String action, String reason) {
            this.block = block;
            this.action = action;
            this.reason = reason;
        }

        static Decision allow() { return new Decision(false, null, null); }
    }

    private Filter() { }

    /** @param kind Db.KIND_CALL or Db.KIND_SMS */
    public static Decision decide(Context ctx, String number, String kind) {
        Prefs prefs = new Prefs(ctx);
        if (!prefs.activeNow()) return Decision.allow();

        boolean isCall = Db.KIND_CALL.equals(kind);
        String iso = NumberUtil.countryIso(ctx);
        Db db = Db.get(ctx);

        if (TextUtils.isEmpty(NumberUtil.clean(number))) {
            if (prefs.blockHidden()) return new Decision(true, Db.ACTION_BLOCK, "Hidden / private number");
            if (prefs.whitelistOn()) return new Decision(true, Db.ACTION_BLOCK, "Not on whitelist (hidden number)");
            return Decision.allow();
        }

        // 1. Whitelist entries always win.
        if (prefs.whitelistOn()) {
            for (Db.Rule r : db.rules(Db.LIST_WHITE)) {
                if ((isCall ? r.calls : r.sms) && NumberUtil.matches(number, r.number, iso)) {
                    return Decision.allow();
                }
            }
        }

        // 2. Blacklist.
        if (prefs.blacklistOn()) {
            List<Db.Rule> black = db.rules(Db.LIST_BLACK);
            for (Db.Rule r : black) {
                if ((isCall ? r.calls : r.sms) && NumberUtil.matches(number, r.number, iso)) {
                    String action = isCall ? r.action : Db.ACTION_BLOCK;
                    String who = TextUtils.isEmpty(r.label) ? r.number : r.label + " (" + r.number + ")";
                    return new Decision(true, action, "Blacklist: " + who);
                }
            }
        }

        // 3. Whitelist mode: everything else is blocked.
        if (prefs.whitelistOn()) {
            if (prefs.whitelistAllowsContacts() && isContact(ctx, number)) return Decision.allow();
            return new Decision(true, Db.ACTION_BLOCK, "Not on whitelist");
        }
        return Decision.allow();
    }

    public static boolean isContact(Context ctx, String number) {
        if (ctx.checkSelfPermission(Manifest.permission.READ_CONTACTS) != PackageManager.PERMISSION_GRANTED) {
            return false;
        }
        Uri uri = Uri.withAppendedPath(ContactsContract.PhoneLookup.CONTENT_FILTER_URI, Uri.encode(number));
        try (Cursor c = ctx.getContentResolver().query(uri,
                new String[]{ContactsContract.PhoneLookup._ID}, null, null, null)) {
            return c != null && c.moveToFirst();
        } catch (Exception e) {
            return false;
        }
    }
}
