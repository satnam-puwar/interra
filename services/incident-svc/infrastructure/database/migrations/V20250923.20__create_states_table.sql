CREATE TABLE IF NOT EXISTS "incident"."states" (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    fips_state CHAR(2) UNIQUE NOT NULL,
    "name" TEXT NOT NULL,
    geom GEOMETRY(MultiPolygon, 4326) NOT NULL
);

CREATE UNIQUE INDEX idx_states_fips_state ON "incident"."states" (fips_state);
CREATE INDEX idx_states_name ON "incident"."states" ("name");
CREATE INDEX idx_states_geom ON "incident"."states" USING GIST (geom);

CREATE INDEX idx_states_name_search ON "incident"."states" USING GIN (to_tsvector('english', "name"));