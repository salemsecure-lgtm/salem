package com.salem.callguard;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.role.RoleManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Bundle;
import android.text.format.DateFormat;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.Switch;
import android.widget.TextView;

import java.util.ArrayList;
import java.util.Date;
import java.util.List;

public class MainActivity extends Activity {
    private static final int REQ_ROLE = 1;

    private Prefs prefs;
    private TextView status, roleText;
    private Button roleButton, blackBtn, whiteBtn, logBtn;
    private Switch master, black, white;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        prefs = new Prefs(this);
        LinearLayout p = Ui.page(this);

        status = Ui.banner(p);
        status.setOnClickListener(v -> refresh());

        Ui.header(p, "Call screening permission");
        roleText = Ui.text(p, "");
        roleButton = Ui.button(p, "Allow Call Guard to screen calls", v -> requestRole());

        Ui.header(p, "Service");
        master = Ui.toggle(p, "Protection enabled", prefs.enabled(), (v, on) -> {
            prefs.enabled(on);
            refresh();
        });
        LinearLayout pause = Ui.row(p);
        Ui.rowButton(pause, "Pause 1 h", v -> pauseFor(60 * 60 * 1000L));
        Ui.rowButton(pause, "Pause 8 h", v -> pauseFor(8 * 60 * 60 * 1000L));
        Ui.rowButton(pause, "Pause…", v -> pauseFor(Long.MAX_VALUE));
        Ui.button(p, "Resume now", v -> {
            prefs.pausedUntil(0);
            prefs.enabled(true);
            refresh();
        });

        Ui.header(p, "Lists");
        black = Ui.toggle(p, "Blacklist active", prefs.blacklistOn(), (v, on) -> {
            prefs.blacklistOn(on);
            refresh();
        });
        white = Ui.toggle(p, "Whitelist active (block everyone not on it)", prefs.whitelistOn(), (v, on) -> {
            prefs.whitelistOn(on);
            refresh();
        });
        blackBtn = Ui.button(p, "", v -> startActivity(new Intent(this, ListActivity.class)
                .putExtra(ListActivity.EXTRA_LIST, Db.LIST_BLACK)));
        whiteBtn = Ui.button(p, "", v -> startActivity(new Intent(this, ListActivity.class)
                .putExtra(ListActivity.EXTRA_LIST, Db.LIST_WHITE)));

        Ui.header(p, "More");
        logBtn = Ui.button(p, "", v -> startActivity(new Intent(this, LogActivity.class)));
        Ui.button(p, "Schedule", v -> startActivity(new Intent(this, ScheduleActivity.class)));
        Ui.button(p, "Settings (alerts, SMS reports, forwarding)",
                v -> startActivity(new Intent(this, SettingsActivity.class)));

        askRuntimePermissions();
    }

    @Override
    protected void onResume() {
        super.onResume();
        refresh();
    }

    private void pauseFor(long ms) {
        if (ms == Long.MAX_VALUE) {
            new AlertDialog.Builder(this)
                    .setTitle("Pause protection")
                    .setItems(new String[]{"15 minutes", "30 minutes", "2 hours", "24 hours", "Until I resume"},
                            (d, i) -> {
                                long[] v = {15 * 60_000L, 30 * 60_000L, 2 * 3_600_000L, 24 * 3_600_000L, -1};
                                prefs.pausedUntil(v[i] < 0 ? Long.MAX_VALUE : System.currentTimeMillis() + v[i]);
                                refresh();
                            })
                    .show();
            return;
        }
        prefs.pausedUntil(System.currentTimeMillis() + ms);
        refresh();
    }

    private boolean hasRole() {
        RoleManager rm = getSystemService(RoleManager.class);
        return rm != null && rm.isRoleHeld(RoleManager.ROLE_CALL_SCREENING);
    }

    private void requestRole() {
        RoleManager rm = getSystemService(RoleManager.class);
        if (rm != null && rm.isRoleAvailable(RoleManager.ROLE_CALL_SCREENING)) {
            startActivityForResult(rm.createRequestRoleIntent(RoleManager.ROLE_CALL_SCREENING), REQ_ROLE);
        } else {
            new AlertDialog.Builder(this).setMessage("Call screening is not available on this device.")
                    .setPositiveButton(android.R.string.ok, null).show();
        }
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        refresh();
    }

    private void askRuntimePermissions() {
        List<String> need = new ArrayList<>();
        need.add(Manifest.permission.RECEIVE_SMS);
        need.add(Manifest.permission.READ_CONTACTS);
        if (Build.VERSION.SDK_INT >= 33) need.add(Manifest.permission.POST_NOTIFICATIONS);
        List<String> missing = new ArrayList<>();
        for (String s : need) {
            if (checkSelfPermission(s) != PackageManager.PERMISSION_GRANTED) missing.add(s);
        }
        if (!missing.isEmpty()) requestPermissions(missing.toArray(new String[0]), 2);
    }

    private void refresh() {
        boolean role = hasRole();
        roleText.setText(role
                ? "✓ Call Guard is your call screening app."
                : "Call Guard needs the Call screening role to block calls. Tap below and choose Call Guard.");
        roleButton.setVisibility(role ? android.view.View.GONE : android.view.View.VISIBLE);

        master.setChecked(prefs.enabled());
        black.setChecked(prefs.blacklistOn());
        white.setChecked(prefs.whitelistOn());

        String s;
        int color;
        if (!prefs.enabled()) {
            s = "Protection OFF";
            color = 0xFF757575;
        } else if (prefs.isPaused()) {
            long until = prefs.pausedUntil();
            s = until == Long.MAX_VALUE ? "Paused until you resume"
                    : "Paused until " + DateFormat.getTimeFormat(this).format(new Date(until));
            color = 0xFFF57C00;
        } else if (!prefs.withinSchedule(java.util.Calendar.getInstance())) {
            s = "Outside schedule – not filtering now";
            color = 0xFF5E35B1;
        } else if (!prefs.blacklistOn() && !prefs.whitelistOn()) {
            s = "Active, but both lists are off";
            color = 0xFF757575;
        } else {
            s = "Protection ACTIVE" + (prefs.whitelistOn() ? " · whitelist mode" : "");
            color = 0xFF2E7D32;
        }
        if (!role) s += "\n(calls not screened – permission missing)";
        status.setText(s);
        Ui.bannerColor(status, color);

        Db db = Db.get(this);
        blackBtn.setText("Blacklist (" + db.count("rules", "list=?", Db.LIST_BLACK) + ")");
        whiteBtn.setText("Whitelist (" + db.count("rules", "list=?", Db.LIST_WHITE) + ")");
        logBtn.setText("Blocked calls & messages log (" + db.count("log", null) + ")");
    }
}
