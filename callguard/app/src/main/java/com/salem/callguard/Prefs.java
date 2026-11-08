package com.salem.callguard;

import android.content.Context;
import android.content.SharedPreferences;

import java.util.Calendar;

/** All user settings, backed by SharedPreferences. */
public class Prefs {
    private final SharedPreferences p;

    public Prefs(Context c) {
        p = c.getSharedPreferences("settings", Context.MODE_PRIVATE);
    }

    private boolean b(String k, boolean d) { return p.getBoolean(k, d); }
    private void put(String k, boolean v) { p.edit().putBoolean(k, v).apply(); }

    // Master switch / pause
    public boolean enabled() { return b("enabled", true); }
    public void enabled(boolean v) { put("enabled", v); if (v) pausedUntil(0); }
    /** 0 = not paused, Long.MAX_VALUE = paused until manually resumed. */
    public long pausedUntil() { return p.getLong("paused_until", 0); }
    public void pausedUntil(long t) { p.edit().putLong("paused_until", t).apply(); }
    public boolean isPaused() { return pausedUntil() > System.currentTimeMillis(); }

    // Lists
    public boolean blacklistOn() { return b("blacklist_on", true); }
    public void blacklistOn(boolean v) { put("blacklist_on", v); }
    public boolean whitelistOn() { return b("whitelist_on", false); }
    public void whitelistOn(boolean v) { put("whitelist_on", v); }
    public boolean whitelistAllowsContacts() { return b("wl_contacts", true); }
    public void whitelistAllowsContacts(boolean v) { put("wl_contacts", v); }
    public boolean blockHidden() { return b("block_hidden", false); }
    public void blockHidden(boolean v) { put("block_hidden", v); }

    // Notifications / SMS reports
    public boolean notifyOn() { return b("notify", true); }
    public void notifyOn(boolean v) { put("notify", v); }
    public boolean smsReport() { return b("sms_report", false); }
    public void smsReport(boolean v) { put("sms_report", v); }
    public String smsReportNumber() { return p.getString("sms_report_number", ""); }
    public void smsReportNumber(String v) { p.edit().putString("sms_report_number", v).apply(); }

    // Forwarding
    public String forwardNumber() { return p.getString("forward_number", ""); }
    public void forwardNumber(String v) { p.edit().putString("forward_number", v).apply(); }

    // Schedule
    public boolean scheduleOn() { return b("schedule_on", false); }
    public void scheduleOn(boolean v) { put("schedule_on", v); }
    /** Bitmask, bit (Calendar.DAY_OF_WEEK - 1). Default: every day. */
    public int scheduleDays() { return p.getInt("schedule_days", 0x7F); }
    public void scheduleDays(int v) { p.edit().putInt("schedule_days", v).apply(); }
    /** Minutes since midnight. */
    public int scheduleStart() { return p.getInt("schedule_start", 22 * 60); }
    public void scheduleStart(int v) { p.edit().putInt("schedule_start", v).apply(); }
    public int scheduleEnd() { return p.getInt("schedule_end", 7 * 60); }
    public void scheduleEnd(int v) { p.edit().putInt("schedule_end", v).apply(); }

    /** True when the schedule is off, or now falls inside the scheduled window. */
    public boolean withinSchedule(Calendar now) {
        if (!scheduleOn()) return true;
        int start = scheduleStart(), end = scheduleEnd();
        int mins = now.get(Calendar.HOUR_OF_DAY) * 60 + now.get(Calendar.MINUTE);
        int day = now.get(Calendar.DAY_OF_WEEK) - 1; // 0 = Sunday
        int days = scheduleDays();
        if (start == end) return (days & (1 << day)) != 0; // whole day
        if (start < end) {
            return (days & (1 << day)) != 0 && mins >= start && mins < end;
        }
        // Window crosses midnight: evening part belongs to today, morning part to yesterday.
        if (mins >= start) return (days & (1 << day)) != 0;
        if (mins < end) return (days & (1 << ((day + 6) % 7))) != 0;
        return false;
    }

    /** Whether filtering is currently in force. */
    public boolean activeNow() {
        return enabled() && !isPaused() && withinSchedule(Calendar.getInstance());
    }
}
