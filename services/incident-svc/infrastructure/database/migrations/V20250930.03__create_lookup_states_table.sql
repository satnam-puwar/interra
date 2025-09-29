CREATE TABLE lookup.states (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    fips_state CHAR(2) UNIQUE NOT NULL,
    name TEXT NOT NULL,
    geom GEOMETRY(MULTIPOLYGON, 4326) NOT NULL
);

CREATE INDEX idx_states_fips_state ON lookup.states (fips_state);