CREATE TYPE "identity"."invitation_target_audience" AS ENUM (
  'MY_AGENCY_USERS',
  'EXTERNAL_INTERRA_USERS', 
  'ANY_AUTHENTICATED_USER'
);