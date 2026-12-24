-- One explicit, read-only snapshot lookup. Parameters, never interpolated SQL.
-- A LEFT JOIN preserves station identity even for a missing report.
SELECT s.station_id, s.display_name, r.reported_at, r.raw_wtmp,
       r.temperature_c, r.source_url, r.raw_row_sha256
FROM stations s
LEFT JOIN reports r ON r.station_id = s.station_id AND r.reported_at = $1
WHERE s.station_id IN ($2,$3)
ORDER BY s.station_id;
