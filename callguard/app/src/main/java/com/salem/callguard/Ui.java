package com.salem.callguard;

import android.app.Activity;
import android.content.Context;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.widget.Button;
import android.widget.CompoundButton;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.Switch;
import android.widget.TextView;

/** Small helpers for building screens in code (no XML layouts / no libraries). */
public final class Ui {
    private Ui() { }

    public static int dp(Context c, int v) {
        return (int) TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, v, c.getResources().getDisplayMetrics());
    }

    public static LinearLayout page(Activity a) {
        ScrollView sv = new ScrollView(a);
        sv.setFitsSystemWindows(true);
        LinearLayout root = new LinearLayout(a);
        root.setOrientation(LinearLayout.VERTICAL);
        int p = dp(a, 16);
        root.setPadding(p, p, p, p);
        sv.addView(root);
        a.setContentView(sv);
        return root;
    }

    public static TextView header(LinearLayout parent, String text) {
        TextView t = new TextView(parent.getContext());
        t.setText(text);
        t.setTextSize(13);
        t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setTextColor(0xFF1E88E5);
        t.setAllCaps(true);
        t.setPadding(0, dp(parent.getContext(), 20), 0, dp(parent.getContext(), 6));
        parent.addView(t);
        return t;
    }

    public static TextView text(LinearLayout parent, String text) {
        TextView t = new TextView(parent.getContext());
        t.setText(text);
        t.setTextSize(14);
        t.setPadding(0, dp(parent.getContext(), 4), 0, dp(parent.getContext(), 4));
        parent.addView(t);
        return t;
    }

    public static TextView banner(LinearLayout parent) {
        Context c = parent.getContext();
        TextView t = new TextView(c);
        t.setTextSize(17);
        t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setTextColor(0xFFFFFFFF);
        t.setGravity(Gravity.CENTER);
        int p = dp(c, 16);
        t.setPadding(p, p, p, p);
        parent.addView(t, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT));
        return t;
    }

    public static void bannerColor(TextView t, int color) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(color);
        g.setCornerRadius(dp(t.getContext(), 12));
        t.setBackground(g);
    }

    public static Switch toggle(LinearLayout parent, String label, boolean checked,
                                CompoundButton.OnCheckedChangeListener l) {
        Switch s = new Switch(parent.getContext());
        s.setText(label);
        s.setTextSize(16);
        s.setChecked(checked);
        int p = dp(parent.getContext(), 10);
        s.setPadding(0, p, 0, p);
        s.setOnCheckedChangeListener(l);
        parent.addView(s, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT));
        return s;
    }

    public static Button button(LinearLayout parent, String label, View.OnClickListener l) {
        Button b = new Button(parent.getContext());
        b.setText(label);
        b.setAllCaps(false);
        b.setOnClickListener(l);
        parent.addView(b, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT));
        return b;
    }

    public static LinearLayout row(LinearLayout parent) {
        LinearLayout r = new LinearLayout(parent.getContext());
        r.setOrientation(LinearLayout.HORIZONTAL);
        parent.addView(r, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.WRAP_CONTENT));
        return r;
    }

    public static Button rowButton(LinearLayout row, String label, View.OnClickListener l) {
        Button b = new Button(row.getContext());
        b.setText(label);
        b.setAllCaps(false);
        b.setOnClickListener(l);
        row.addView(b, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        return b;
    }

    public static String hm(int minutes) {
        return String.format(java.util.Locale.getDefault(), "%02d:%02d", minutes / 60, minutes % 60);
    }
}
