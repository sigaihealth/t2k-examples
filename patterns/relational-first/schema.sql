-- Portable relational schema; manually reviewed demo schema.
-- PostgreSQL and SQLite use identical primary/foreign-key and null semantics.
CREATE TABLE stations (
  station_id TEXT PRIMARY KEY,
  display_name TEXT NOT NULL
);
CREATE TABLE reports (
  station_id TEXT NOT NULL REFERENCES stations(station_id),
  reported_at TEXT NOT NULL,
  raw_wtmp TEXT NOT NULL,
  temperature_c NUMERIC,
  source_url TEXT NOT NULL,
  raw_row_sha256 TEXT NOT NULL,
  PRIMARY KEY (station_id, reported_at),
  CHECK ((raw_wtmp = 'MM' AND temperature_c IS NULL) OR
         (raw_wtmp <> 'MM' AND temperature_c IS NOT NULL))
);
