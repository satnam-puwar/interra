ALTER TABLE "incident"."incidents"
ADD CONSTRAINT fk_incidents_state_fips
FOREIGN KEY ("state") REFERENCES "incident"."states"(fips_state);

ALTER TABLE "incident"."incident_counties"
ADD CONSTRAINT fk_incident_counties_county_id
FOREIGN KEY (county_id) REFERENCES "incident"."counties"(id);