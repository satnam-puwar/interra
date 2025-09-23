CREATE TABLE IF NOT EXISTS "incident"."counties" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    state_id UUID NOT NULL REFERENCES "incident"."states"(id) ON DELETE CASCADE,
    fips_county CHAR(3) NOT NULL,
    fips_code CHAR(5) UNIQUE NOT NULL,
    "name" TEXT NOT NULL,
    geom GEOMETRY(MultiPolygon, 4326) NOT NULL
);

CREATE INDEX idx_counties_state_id ON "incident"."counties" (state_id);
CREATE INDEX idx_counties_fips_county ON "incident"."counties" (fips_county);
CREATE UNIQUE INDEX idx_counties_fips_code ON "incident"."counties" (fips_code);
CREATE INDEX idx_counties_name ON "incident"."counties" ("name");
CREATE INDEX idx_counties_geom ON "incident"."counties" USING GIST (geom);

CREATE UNIQUE INDEX idx_counties_state_fips_unique ON "incident"."counties" (state_id, fips_county);

CREATE INDEX idx_counties_name_search ON "incident"."counties" USING GIN (to_tsvector('english', "name"));