CREATE TABLE IF NOT EXISTS staff_employees (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  created_iso TEXT NOT NULL,
  updated_iso TEXT NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_staff_employees_name_unique
  ON staff_employees (name COLLATE NOCASE);

INSERT OR IGNORE INTO staff_employees (id, name, created_iso, updated_iso)
SELECT lower(hex(randomblob(4))) || '-' || lower(hex(randomblob(2))) || '-4' ||
       substr(lower(hex(randomblob(2))), 2) || '-' || substr('89ab', (random() & 3) + 1, 1) ||
       substr(lower(hex(randomblob(2))), 2) || '-' || lower(hex(randomblob(6))),
       MIN(trim(employee_name)), MIN(created_iso), MIN(created_iso)
FROM staff_attendance
WHERE trim(employee_name) <> ''
GROUP BY lower(trim(employee_name));

ALTER TABLE staff_attendance ADD COLUMN employee_id TEXT REFERENCES staff_employees(id);
ALTER TABLE staff_attendance ADD COLUMN clock_out TEXT;

UPDATE staff_attendance
SET employee_id = (
  SELECT id FROM staff_employees
  WHERE lower(trim(name)) = lower(trim(staff_attendance.employee_name))
  LIMIT 1
)
WHERE employee_id IS NULL;
