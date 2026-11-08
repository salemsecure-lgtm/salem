package com.salem.callguard;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.text.InputType;
import android.text.TextUtils;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.Switch;
import android.widget.Toast;

public class SettingsActivity extends Activity {
    private Prefs prefs;
    private Button reportNumBtn, fwdNumBtn;
    private Switch smsSwitch;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        prefs = new Prefs(this);
        LinearLayout p = Ui.page(this);

        Ui.header(p, "Filtering");
        Ui.toggle(p, "Block hidden / private numbers", prefs.blockHidden(), (v, on) -> prefs.blockHidden(on));
        Ui.toggle(p, "Whitelist mode also allows my contacts", prefs.whitelistAllowsContacts(),
                (v, on) -> prefs.whitelistAllowsContacts(on));

        Ui.header(p, "Alerts");
        Ui.toggle(p, "Show a notification for each blocked call / message", prefs.notifyOn(),
                (v, on) -> prefs.notifyOn(on));
        smsSwitch = Ui.toggle(p, "Send me a text message with details of blocked calls", prefs.smsReport(),
                (v, on) -> {
                    prefs.smsReport(on);
                    if (on) {
                        if (checkSelfPermission(Manifest.permission.SEND_SMS) != PackageManager.PERMISSION_GRANTED) {
                            requestPermissions(new String[]{Manifest.permission.SEND_SMS}, 5);
                        }
                        if (TextUtils.isEmpty(prefs.smsReportNumber())) askReportNumber();
                    }
                });
        reportNumBtn = Ui.button(p, "", v -> askReportNumber());
        Ui.text(p, "Reports are sent as SMS to the number above (e.g. your second phone). "
                + "Normal SMS charges apply.");
        Ui.button(p, "Send a test report", v -> {
            if (TextUtils.isEmpty(prefs.smsReportNumber())) { askReportNumber(); return; }
            boolean ok = Notifier.sendSms(this, prefs.smsReportNumber(), "Call Guard: test report.");
            Toast.makeText(this, ok ? "Test SMS sent" : "Could not send – allow SMS permission",
                    Toast.LENGTH_SHORT).show();
            if (!ok) requestPermissions(new String[]{Manifest.permission.SEND_SMS}, 5);
        });

        Ui.header(p, "Forwarding");
        Ui.text(p, "Calls from numbers set to \"Forward\" are rejected as busy, so your carrier sends "
                + "them to your \"forward when busy\" number. Save the number, then tap Enable to "
                + "register it with your carrier (dials *67*number#). Disable restores the carrier default "
                + "(usually voicemail). Works on most GSM/LTE carriers.");
        fwdNumBtn = Ui.button(p, "", v -> askForwardNumber());
        LinearLayout r = Ui.row(p);
        Ui.rowButton(r, "Enable at carrier", v -> {
            String n = prefs.forwardNumber();
            if (TextUtils.isEmpty(n)) { askForwardNumber(); return; }
            dial("*67*" + n + "#");
        });
        Ui.rowButton(r, "Disable", v -> dial("##67#"));
        Ui.button(p, "Check carrier status", v -> dial("*#67#"));

        Ui.header(p, "About");
        Ui.text(p, "Message blocking: Android only lets the default messaging app remove texts. "
                + "Call Guard records every message from a blocked number (with its text and time) in the "
                + "log and alerts you, so you can see what was filtered.");
        refresh();
    }

    private void dial(String code) {
        try {
            startActivity(new Intent(Intent.ACTION_DIAL, Uri.parse("tel:" + Uri.encode(code))));
        } catch (Exception e) {
            Toast.makeText(this, "No dialer available", Toast.LENGTH_SHORT).show();
        }
    }

    private void askNumber(String title, String current, java.util.function.Consumer<String> done) {
        EditText e = new EditText(this);
        e.setInputType(InputType.TYPE_CLASS_PHONE);
        e.setHint("+966501234567");
        e.setText(current);
        int pad = Ui.dp(this, 20);
        LinearLayout box = new LinearLayout(this);
        box.setPadding(pad, 0, pad, 0);
        box.addView(e, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT));
        new AlertDialog.Builder(this).setTitle(title).setView(box)
                .setPositiveButton("Save", (d, w) -> { done.accept(NumberUtil.clean(e.getText().toString())); refresh(); })
                .setNegativeButton(android.R.string.cancel, null).show();
    }

    private void askReportNumber() {
        askNumber("Send reports to", prefs.smsReportNumber(), prefs::smsReportNumber);
    }

    private void askForwardNumber() {
        askNumber("Forward calls to", prefs.forwardNumber(), prefs::forwardNumber);
    }

    private void refresh() {
        String rn = prefs.smsReportNumber();
        reportNumBtn.setText("Report number: " + (TextUtils.isEmpty(rn) ? "not set" : rn));
        String fn = prefs.forwardNumber();
        fwdNumBtn.setText("Forwarding number: " + (TextUtils.isEmpty(fn) ? "not set" : fn));
        smsSwitch.setChecked(prefs.smsReport());
    }
}
