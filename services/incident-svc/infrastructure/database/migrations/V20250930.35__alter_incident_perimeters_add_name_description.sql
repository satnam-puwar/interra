ALTER TABLE "core"."incident_perimeters"
ADD COLUMN name TEXT,
ADD COLUMN description TEXT;

CREATE INDEX idx_incident_perimeters_name ON "core"."incident_perimeters" (name);
