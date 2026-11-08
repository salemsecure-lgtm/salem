package com.salem.callguard;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.os.Bundle;
import android.text.TextUtils;
import android.widget.LinearLayout;
import android.widget.TextView;

import java.text.DateFormat;
import java.util.Date;

/** Detailed list of blocked calls and messages with time of blocking. */
public class LogActivity extends Activity {
    private LinearLayout items;
    private String filter = null; // null = all
    private TextView summary;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        LinearLayout p = Ui.page(this);
        LinearLayout tabs = Ui.row(p);
        Ui.rowButton(tabs, "All", v -> { filter = null; reload(); });
        Ui.rowButton(tabs, "Calls", v -> { filter = Db.KIND_CALL; reload(); });
        Ui.rowButton(tabs, "Messages", v -> { filter = Db.KIND_SMS; reload(); });
        summary = Ui.text(p, "");
        items = new LinearLayout(this);
        items.setOrientation(LinearLayout.VERTICAL);
        p.addView(items);
        Ui.button(p, "Clear log", v -> new AlertDialog.Builder(this)
                .setMessage("Delete all log entries?")
                .setPositiveButton("Clear", (d, w) -> { Db.get(this).clearLog(); reload(); })
                .setNegativeButton(android.R.string.cancel, null).show());
    }

    @Override
    protected void onResume() {
        super.onResume();
        reload();
    }

    private void reload() {
        items.removeAllViews();
        DateFormat df = DateFormat.getDateTimeInstance(DateFormat.MEDIUM, DateFormat.MEDIUM);
        java.util.List<Db.LogEntry> list = Db.get(this).logEntries(filter);
        summary.setText(list.size() + " entr" + (list.size() == 1 ? "y" : "ies")
                + (filter == null ? "" : filter.equals(Db.KIND_CALL) ? " · calls" : " · messages")
                + "  (tap an entry for options)");
        for (Db.LogEntry e : list) {
            TextView t = new TextView(this);
            boolean sms = Db.KIND_SMS.equals(e.kind);
            String num = TextUtils.isEmpty(e.number) ? "Hidden number" : e.number;
            StringBuilder s = new StringBuilder();
            s.append(sms ? "✉  " : "☎  ").append(num).append("\n");
            s.append(df.format(new Date(e.time)));
            if (!sms) s.append(" · ").append(ListActivity.actionName(e.action));
            s.append("\n").append(e.reason == null ? "" : e.reason);
            if (sms && !TextUtils.isEmpty(e.body)) s.append("\n“").append(e.body).append("”");
            t.setText(s);
            t.setTextSize(14);
            int pad = Ui.dp(this, 10);
            t.setPadding(0, pad, 0, pad);
            t.setOnClickListener(v -> options(e));
            items.addView(t);
        }
        if (list.isEmpty()) Ui.text(items, "Nothing blocked yet.");
    }

    private void options(Db.LogEntry e) {
        String[] opts = {"Add to blacklist", "Add to whitelist (allow)", "Delete entry"};
        new AlertDialog.Builder(this)
                .setTitle(TextUtils.isEmpty(e.number) ? "Hidden number" : e.number)
                .setItems(opts, (d, i) -> {
                    if (i == 2) { Db.get(this).deleteLog(e.id); reload(); return; }
                    if (TextUtils.isEmpty(e.number)) return;
                    startActivity(new Intent(this, ListActivity.class)
                            .putExtra(ListActivity.EXTRA_LIST, i == 0 ? Db.LIST_BLACK : Db.LIST_WHITE)
                            .putExtra("prefill", e.number));
                })
                .show();
    }
}
