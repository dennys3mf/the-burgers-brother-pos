CREATE TABLE IF NOT EXISTS staff_attendance (
  id TEXT PRIMARY KEY,
  business_date TEXT NOT NULL,
  employee_name TEXT NOT NULL,
  clock_in TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_iso TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_staff_attendance_date_time
  ON staff_attendance (business_date, clock_in, created_iso);
