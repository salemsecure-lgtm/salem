package com.salem.callguard;

import android.content.Context;
import android.telephony.PhoneNumberUtils;
import android.telephony.TelephonyManager;
import android.text.TextUtils;

import java.util.Locale;

/** Normalising and matching local / international phone numbers. */
public final class NumberUtil {
    private NumberUtil() { }

    /** Keep digits, '+' (leading only) and a trailing '*' wildcard. "00" prefix becomes "+". */
    public static String clean(String raw) {
        if (raw == null) return "";
        String s = raw.trim();
        boolean wildcard = s.endsWith("*");
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < s.length(); i++) {
            char ch = s.charAt(i);
            if (Character.isDigit(ch)) b.append(ch);
            else if (ch == '+' && b.length() == 0) b.append('+');
        }
        String out = b.toString();
        if (out.startsWith("00")) out = "+" + out.substring(2);
        return wildcard ? out + "*" : out;
    }

    public static String countryIso(Context c) {
        TelephonyManager tm = c.getSystemService(TelephonyManager.class);
        String iso = null;
        if (tm != null) {
            iso = tm.getSimCountryIso();
            if (TextUtils.isEmpty(iso)) iso = tm.getNetworkCountryIso();
        }
        if (TextUtils.isEmpty(iso)) iso = Locale.getDefault().getCountry();
        return iso == null ? "" : iso.toUpperCase(Locale.ROOT);
    }

    /** Best-effort E.164 form; falls back to the cleaned number. */
    public static String e164(String number, String iso) {
        String c = clean(number);
        if (c.isEmpty() || c.endsWith("*")) return c;
        try {
            String e = PhoneNumberUtils.formatNumberToE164(c, iso);
            if (e != null) return e;
        } catch (Exception ignored) { }
        return c;
    }

    private static String digits(String s) {
        return s.replaceAll("[^0-9]", "");
    }

    /**
     * Does the incoming number match a stored pattern?
     * Patterns may be local ("0501234567"), international ("+966501234567", "00966...")
     * or prefixes ending in '*' ("+44*", "0800*").
     */
    public static boolean matches(String incoming, String pattern, String iso) {
        if (TextUtils.isEmpty(incoming) || TextUtils.isEmpty(pattern)) return false;
        String in = clean(incoming);
        String pat = clean(pattern);
        if (pat.isEmpty()) return false;

        if (pat.endsWith("*")) {
            String prefix = pat.substring(0, pat.length() - 1);
            if (prefix.isEmpty()) return true;
            if (in.startsWith(prefix)) return true;
            // Compare with the international form of the incoming number too.
            String inE = e164(in, iso);
            if (inE.startsWith(prefix)) return true;
            // Local prefix ("05*") against an international incoming number.
            if (!prefix.startsWith("+")) {
                String prefE = e164(prefix + "0000000", iso); // pad so it parses as a full number
                String prefDigits = digits(prefE);
                String stem = prefDigits.substring(0, Math.max(0, prefDigits.length() - 7));
                return !stem.isEmpty() && digits(inE).startsWith(stem);
            }
            return false;
        }

        if (in.equals(pat)) return true;
        String a = e164(in, iso), b = e164(pat, iso);
        if (a.equals(b)) return true;

        // Fallback: compare national significant digits (last 9) when both are long enough.
        String da = digits(a), db = digits(b);
        if (da.length() >= 9 && db.length() >= 9) {
            return da.substring(da.length() - 9).equals(db.substring(db.length() - 9));
        }
        return da.equals(db) && !da.isEmpty();
    }
}
