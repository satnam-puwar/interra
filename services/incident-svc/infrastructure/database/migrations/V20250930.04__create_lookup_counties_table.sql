CREATE TABLE lookup.counties (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    state_id UUID NOT NULL REFERENCES lookup.states(id),
    fips_county CHAR(3) NOT NULL,
    fips_code CHAR(5) UNIQUE NOT NULL,
    name TEXT NOT NULL,
    geom GEOMETRY(MULTIPOLYGON, 4326)
);

CREATE INDEX idx_counties_state_id ON lookup.counties (state_id);
CREATE INDEX idx_counties_fips_code ON lookup.counties (fips_code);
CREATE UNIQUE INDEX idx_counties_state_fips_county ON lookup.counties (state_id, fips_county);