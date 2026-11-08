package com.salem.callguard;

import android.app.Activity;
import android.app.TimePickerDialog;
import android.os.Bundle;
import android.text.format.DateFormat;
import android.widget.Button;
import android.widget.CheckBox;
import android.widget.LinearLayout;
import android.widget.TextView;

/** Choose the days and hours during which blocking is applied. */
public class ScheduleActivity extends Activity {
    private Prefs prefs;
    private Button startBtn, endBtn;
    private TextView summary;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        prefs = new Prefs(this);
        LinearLayout p = Ui.page(this);
        Ui.text(p, "When the schedule is on, blocking (blacklist and whitelist) only happens during the "
                + "chosen hours on the chosen days. Outside the window, all calls and messages are received "
                + "normally. Windows can cross midnight (e.g. 22:00 → 07:00).");
        Ui.toggle(p, "Use schedule", prefs.scheduleOn(), (v, on) -> { prefs.scheduleOn(on); update(); });

        Ui.header(p, "Days");
        String[] days = {"Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"};
        for (int i = 0; i < 7; i++) {
            final int bit = 1 << i;
            CheckBox cb = new CheckBox(this);
            cb.setText(days[i]);
            cb.setChecked((prefs.scheduleDays() & bit) != 0);
            cb.setOnCheckedChangeListener((v, on) -> {
                int d = prefs.scheduleDays();
                prefs.scheduleDays(on ? d | bit : d & ~bit);
                update();
            });
            p.addView(cb);
        }

        Ui.header(p, "Hours");
        LinearLayout r = Ui.row(p);
        startBtn = Ui.rowButton(r, "", v -> pick(true));
        endBtn = Ui.rowButton(r, "", v -> pick(false));
        Ui.text(p, "Set start and end to the same time to block all day on the chosen days.");
        summary = Ui.text(p, "");
        update();
    }

    private void pick(boolean start) {
        int m = start ? prefs.scheduleStart() : prefs.scheduleEnd();
        new TimePickerDialog(this, (tp, h, min) -> {
            if (start) prefs.scheduleStart(h * 60 + min); else prefs.scheduleEnd(h * 60 + min);
            update();
        }, m / 60, m % 60, DateFormat.is24HourFormat(this)).show();
    }

    private void update() {
        startBtn.setText("From " + Ui.hm(prefs.scheduleStart()));
        endBtn.setText("To " + Ui.hm(prefs.scheduleEnd()));
        boolean in = prefs.withinSchedule(java.util.Calendar.getInstance());
        summary.setText(!prefs.scheduleOn() ? "Schedule off – blocking applies at all times."
                : in ? "Right now is inside the window: blocking is applied."
                : "Right now is outside the window: calls and messages are received normally.");
    }
}
