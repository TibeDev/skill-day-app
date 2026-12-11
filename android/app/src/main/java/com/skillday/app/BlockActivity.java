package com.skillday.app;

import android.content.Intent;
import android.graphics.Color;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

import androidx.appcompat.app.AppCompatActivity;

public class BlockActivity extends AppCompatActivity {
    static volatile boolean active;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        active = true;
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        setContentView(buildView(getIntent().getStringExtra("taskTitle")));
    }

    @Override
    protected void onStop() {
        super.onStop();
        finish();
    }

    @Override
    protected void onDestroy() {
        active = false;
        super.onDestroy();
    }

    @Override
    public void onBackPressed() {}

    private View buildView(String taskTitle) {
        int pad = (int) (28 * getResources().getDisplayMetrics().density);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setBackgroundColor(Color.parseColor("#0F172A"));
        root.setPadding(pad, pad, pad, pad);

        TextView mark = new TextView(this);
        mark.setText("SKILL DAY");
        mark.setTextColor(Color.parseColor("#A5B4FC"));
        mark.setTextSize(14);
        mark.setLetterSpacing(0.2f);
        root.addView(mark);

        TextView title = new TextView(this);
        title.setText("Finish today's task to unlock");
        title.setTextColor(Color.WHITE);
        title.setTextSize(26);
        title.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams titleParams = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT);
        titleParams.topMargin = pad;
        root.addView(title, titleParams);

        TextView task = new TextView(this);
        task.setText(taskTitle == null || taskTitle.isEmpty() ? "Today's task" : taskTitle);
        task.setTextColor(Color.parseColor("#CBD5E1"));
        task.setTextSize(18);
        task.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams taskParams = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT);
        taskParams.topMargin = pad / 2;
        root.addView(task, taskParams);

        TextView note = new TextView(this);
        note.setText("Open Skill Day, complete the work, then mark it done.");
        note.setTextColor(Color.parseColor("#94A3B8"));
        note.setTextSize(14);
        note.setGravity(Gravity.CENTER);
        LinearLayout.LayoutParams noteParams = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT);
        noteParams.topMargin = pad;
        root.addView(note, noteParams);

        Button open = new Button(this);
        open.setText("Open Skill Day");
        open.setTextSize(16);
        open.setAllCaps(false);
        open.setOnClickListener(view -> {
            Intent intent = new Intent(this, MainActivity.class);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            startActivity(intent);
            finish();
        });
        LinearLayout.LayoutParams buttonParams = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                (int) (56 * getResources().getDisplayMetrics().density));
        buttonParams.topMargin = pad;
        root.addView(open, buttonParams);

        return root;
    }
}
