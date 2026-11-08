package com.salem.callguard;

import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import android.database.sqlite.SQLiteOpenHelper;

import java.util.ArrayList;
import java.util.List;

/** SQLite storage for black/white list rules and the blocked-events log. */
public class Db extends SQLiteOpenHelper {

    public static final String LIST_BLACK = "BLACK";
    public static final String LIST_WHITE = "WHITE";

    public static final String ACTION_BLOCK = "BLOCK";
    public static final String ACTION_VOICEMAIL = "VOICEMAIL";
    public static final String ACTION_FORWARD = "FORWARD";

    public static final String KIND_CALL = "CALL";
    public static final String KIND_SMS = "SMS";

    private static Db instance;

    public static synchronized Db get(Context c) {
        if (instance == null) instance = new Db(c.getApplicationContext());
        return instance;
    }

    private Db(Context c) {
        super(c, "callguard.db", null, 1);
    }

    @Override
    public void onCreate(SQLiteDatabase db) {
        db.execSQL("CREATE TABLE rules (" +
                "_id INTEGER PRIMARY KEY AUTOINCREMENT," +
                "list TEXT NOT NULL," +
                "number TEXT NOT NULL," +
                "label TEXT," +
                "action TEXT NOT NULL DEFAULT 'BLOCK'," +
                "calls INTEGER NOT NULL DEFAULT 1," +
                "sms INTEGER NOT NULL DEFAULT 1," +
                "created INTEGER NOT NULL)");
        db.execSQL("CREATE TABLE log (" +
                "_id INTEGER PRIMARY KEY AUTOINCREMENT," +
                "kind TEXT NOT NULL," +
                "number TEXT," +
                "action TEXT," +
                "reason TEXT," +
                "body TEXT," +
                "time INTEGER NOT NULL)");
    }

    @Override
    public void onUpgrade(SQLiteDatabase db, int oldV, int newV) { }

    // ---------------- Rules ----------------

    public static class Rule {
        public long id;
        public String list, number, label, action;
        public boolean calls, sms;
        public long created;
    }

    public long addRule(Rule r) {
        ContentValues v = new ContentValues();
        v.put("list", r.list);
        v.put("number", r.number);
        v.put("label", r.label);
        v.put("action", r.action == null ? ACTION_BLOCK : r.action);
        v.put("calls", r.calls ? 1 : 0);
        v.put("sms", r.sms ? 1 : 0);
        v.put("created", System.currentTimeMillis());
        return getWritableDatabase().insert("rules", null, v);
    }

    public void updateRule(Rule r) {
        ContentValues v = new ContentValues();
        v.put("number", r.number);
        v.put("label", r.label);
        v.put("action", r.action);
        v.put("calls", r.calls ? 1 : 0);
        v.put("sms", r.sms ? 1 : 0);
        getWritableDatabase().update("rules", v, "_id=?", new String[]{String.valueOf(r.id)});
    }

    public void deleteRule(long id) {
        getWritableDatabase().delete("rules", "_id=?", new String[]{String.valueOf(id)});
    }

    public List<Rule> rules(String list) {
        List<Rule> out = new ArrayList<>();
        try (Cursor c = getReadableDatabase().query("rules", null, "list=?",
                new String[]{list}, null, null, "created DESC")) {
            while (c.moveToNext()) {
                Rule r = new Rule();
                r.id = c.getLong(c.getColumnIndexOrThrow("_id"));
                r.list = c.getString(c.getColumnIndexOrThrow("list"));
                r.number = c.getString(c.getColumnIndexOrThrow("number"));
                r.label = c.getString(c.getColumnIndexOrThrow("label"));
                r.action = c.getString(c.getColumnIndexOrThrow("action"));
                r.calls = c.getInt(c.getColumnIndexOrThrow("calls")) == 1;
                r.sms = c.getInt(c.getColumnIndexOrThrow("sms")) == 1;
                r.created = c.getLong(c.getColumnIndexOrThrow("created"));
                out.add(r);
            }
        }
        return out;
    }

    // ---------------- Log ----------------

    public static class LogEntry {
        public long id;
        public String kind, number, action, reason, body;
        public long time;
    }

    public void log(String kind, String number, String action, String reason, String body) {
        ContentValues v = new ContentValues();
        v.put("kind", kind);
        v.put("number", number);
        v.put("action", action);
        v.put("reason", reason);
        v.put("body", body);
        v.put("time", System.currentTimeMillis());
        getWritableDatabase().insert("log", null, v);
    }

    /** @param kind null for all kinds */
    public List<LogEntry> logEntries(String kind) {
        List<LogEntry> out = new ArrayList<>();
        try (Cursor c = getReadableDatabase().query("log", null,
                kind == null ? null : "kind=?", kind == null ? null : new String[]{kind},
                null, null, "time DESC", "1000")) {
            while (c.moveToNext()) {
                LogEntry e = new LogEntry();
                e.id = c.getLong(c.getColumnIndexOrThrow("_id"));
                e.kind = c.getString(c.getColumnIndexOrThrow("kind"));
                e.number = c.getString(c.getColumnIndexOrThrow("number"));
                e.action = c.getString(c.getColumnIndexOrThrow("action"));
                e.reason = c.getString(c.getColumnIndexOrThrow("reason"));
                e.body = c.getString(c.getColumnIndexOrThrow("body"));
                e.time = c.getLong(c.getColumnIndexOrThrow("time"));
                out.add(e);
            }
        }
        return out;
    }

    public int count(String table, String where, String... args) {
        try (Cursor c = getReadableDatabase().rawQuery(
                "SELECT COUNT(*) FROM " + table + (where == null ? "" : " WHERE " + where), args)) {
            return c.moveToFirst() ? c.getInt(0) : 0;
        }
    }

    public void deleteLog(long id) {
        getWritableDatabase().delete("log", "_id=?", new String[]{String.valueOf(id)});
    }

    public void clearLog() {
        getWritableDatabase().delete("log", null, null);
    }
}
