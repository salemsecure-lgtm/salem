package com.salem.callguard;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Context;
import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.os.Bundle;
import android.provider.ContactsContract;
import android.text.InputType;
import android.text.TextUtils;
import android.widget.CheckBox;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.RadioButton;
import android.widget.RadioGroup;
import android.widget.TextView;

import java.text.DateFormat;
import java.util.Date;

/** Shows and edits the blacklist or the whitelist. */
public class ListActivity extends Activity {
    public static final String EXTRA_LIST = "list";
    private static final int REQ_PICK = 10;

    private String list;
    private LinearLayout items;
    private EditText pendingNumberField, pendingLabelField;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        list = getIntent().getStringExtra(EXTRA_LIST);
        if (list == null) list = Db.LIST_BLACK;
        boolean isBlack = Db.LIST_BLACK.equals(list);
        setTitle(isBlack ? "Blacklist" : "Whitelist");

        LinearLayout p = Ui.page(this);
        Ui.text(p, isBlack
                ? "Calls and messages from these numbers are blocked. For each number choose: block, "
                  + "send to voicemail, or forward to your forwarding number."
                : "When the whitelist is active, only these numbers (and optionally your contacts) can call "
                  + "or text you; everyone else is blocked.");
        Ui.text(p, "Use local (0501234567) or international (+966501234567 / 00966…) numbers. "
                + "End with * to match a prefix, e.g. +44* or 0800*.");
        Ui.button(p, "+ Add number", v -> edit(null));
        Ui.header(p, "Numbers");
        items = new LinearLayout(this);
        items.setOrientation(LinearLayout.VERTICAL);
        p.addView(items);

        String prefill = getIntent().getStringExtra("prefill");
        if (prefill != null) {
            Db.Rule r = new Db.Rule();
            r.list = list;
            r.number = prefill;
            r.calls = r.sms = true;
            r.action = Db.ACTION_BLOCK;
            edit(r);
        }
    }

    @Override
    protected void onResume() {
        super.onResume();
        reload();
    }

    private void reload() {
        items.removeAllViews();
        DateFormat df = DateFormat.getDateTimeInstance(DateFormat.SHORT, DateFormat.SHORT);
        boolean isBlack = Db.LIST_BLACK.equals(list);
        for (Db.Rule r : Db.get(this).rules(list)) {
            TextView t = new TextView(this);
            StringBuilder s = new StringBuilder();
            s.append(r.number);
            if (!TextUtils.isEmpty(r.label)) s.append("  ·  ").append(r.label);
            s.append("\n");
            s.append(r.calls && r.sms ? "Calls + messages" : r.calls ? "Calls only" : "Messages only");
            if (isBlack && r.calls) s.append(" · ").append(actionName(r.action));
            s.append(" · added ").append(df.format(new Date(r.created)));
            t.setText(s);
            t.setTextSize(15);
            int pad = Ui.dp(this, 12);
            t.setPadding(0, pad, 0, pad);
            t.setOnClickListener(v -> edit(r));
            t.setOnLongClickListener(v -> { confirmDelete(r); return true; });
            items.addView(t);
        }
        if (items.getChildCount() == 0) Ui.text(items, "No numbers yet.");
    }

    static String actionName(String a) {
        if (Db.ACTION_VOICEMAIL.equals(a)) return "→ voicemail";
        if (Db.ACTION_FORWARD.equals(a)) return "→ forward";
        return "block";
    }

    private void confirmDelete(Db.Rule r) {
        new AlertDialog.Builder(this)
                .setMessage("Remove " + r.number + " from the list?")
                .setPositiveButton("Remove", (d, w) -> { Db.get(this).deleteRule(r.id); reload(); })
                .setNegativeButton(android.R.string.cancel, null)
                .show();
    }

    private void edit(Db.Rule existing) {
        boolean isBlack = Db.LIST_BLACK.equals(list);
        Context c = this;
        LinearLayout f = new LinearLayout(c);
        f.setOrientation(LinearLayout.VERTICAL);
        int pad = Ui.dp(c, 20);
        f.setPadding(pad, Ui.dp(c, 8), pad, 0);

        EditText num = new EditText(c);
        num.setHint("Phone number (local or +international, * = prefix)");
        num.setInputType(InputType.TYPE_CLASS_PHONE);
        f.addView(num);
        EditText label = new EditText(c);
        label.setHint("Name / note (optional)");
        f.addView(label);
        Ui.button(f, "Pick from contacts", v -> {
            pendingNumberField = num;
            pendingLabelField = label;
            startActivityForResult(new Intent(Intent.ACTION_PICK,
                    ContactsContract.CommonDataKinds.Phone.CONTENT_URI), REQ_PICK);
        });

        CheckBox calls = new CheckBox(c);
        calls.setText("Calls");
        f.addView(calls);
        CheckBox sms = new CheckBox(c);
        sms.setText("Messages (SMS)");
        f.addView(sms);

        RadioGroup actions = new RadioGroup(c);
        String[] names = {"Block the call", "Send to voicemail (phone stays silent)",
                "Forward to my forwarding number"};
        String[] codes = {Db.ACTION_BLOCK, Db.ACTION_VOICEMAIL, Db.ACTION_FORWARD};
        int[] ids = new int[names.length];
        for (int i = 0; i < names.length; i++) {
            RadioButton rb = new RadioButton(c);
            ids[i] = android.view.View.generateViewId();
            rb.setId(ids[i]);
            rb.setText(names[i]);
            actions.addView(rb);
        }
        if (isBlack) {
            Ui.text(f, "What to do with calls:");
            f.addView(actions);
        }

        String curAction = existing == null ? Db.ACTION_BLOCK : existing.action;
        for (int i = 0; i < codes.length; i++) if (codes[i].equals(curAction)) actions.check(ids[i]);
        if (existing != null) {
            num.setText(existing.number);
            label.setText(existing.label);
            calls.setChecked(existing.calls);
            sms.setChecked(existing.sms);
        } else {
            calls.setChecked(true);
            sms.setChecked(true);
        }

        android.widget.ScrollView sv = new android.widget.ScrollView(c);
        sv.addView(f);
        AlertDialog dlg = new AlertDialog.Builder(c)
                .setTitle(existing == null || existing.id == 0 ? "Add number" : "Edit number")
                .setView(sv)
                .setPositiveButton("Save", null)
                .setNegativeButton(android.R.string.cancel, null)
                .create();
        if (existing != null && existing.id != 0) {
            dlg.setButton(AlertDialog.BUTTON_NEUTRAL, "Delete", (d, w) -> {
                Db.get(this).deleteRule(existing.id);
                reload();
            });
        }
        dlg.setOnShowListener(d -> dlg.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
            String n = NumberUtil.clean(num.getText().toString());
            if (n.isEmpty() || n.equals("+")) { num.setError("Enter a number"); return; }
            if (!calls.isChecked() && !sms.isChecked()) { sms.setError("Pick calls and/or messages"); return; }
            int checked = actions.getCheckedRadioButtonId(), sel = -1;
            for (int i = 0; i < ids.length; i++) if (ids[i] == checked) sel = i;
            Db.Rule r = existing != null ? existing : new Db.Rule();
            r.list = list;
            r.number = n;
            r.label = label.getText().toString().trim();
            r.calls = calls.isChecked();
            r.sms = sms.isChecked();
            r.action = isBlack && sel >= 0 && sel < codes.length ? codes[sel] : Db.ACTION_BLOCK;
            if (r.id != 0) Db.get(this).updateRule(r); else Db.get(this).addRule(r);
            if (Db.ACTION_FORWARD.equals(r.action) && TextUtils.isEmpty(new Prefs(this).forwardNumber())) {
                new AlertDialog.Builder(this)
                        .setMessage("Set your forwarding number in Settings so forwarded calls have somewhere to go.")
                        .setPositiveButton("Open Settings",
                                (x, y) -> startActivity(new Intent(this, SettingsActivity.class)))
                        .setNegativeButton("Later", null).show();
            }
            dlg.dismiss();
            reload();
        }));
        dlg.show();
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req != REQ_PICK || res != RESULT_OK || data == null || data.getData() == null) return;
        Uri uri = data.getData();
        try (Cursor cur = getContentResolver().query(uri, new String[]{
                ContactsContract.CommonDataKinds.Phone.NUMBER,
                ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME}, null, null, null)) {
            if (cur != null && cur.moveToFirst()) {
                if (pendingNumberField != null) pendingNumberField.setText(cur.getString(0));
                if (pendingLabelField != null && pendingLabelField.getText().length() == 0) {
                    pendingLabelField.setText(cur.getString(1));
                }
            }
        } catch (Exception ignored) { }
    }
}
