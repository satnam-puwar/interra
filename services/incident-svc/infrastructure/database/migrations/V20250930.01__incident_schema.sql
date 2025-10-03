-- Create the core, public_app, and lookup schemas
CREATE SCHEMA IF NOT EXISTS core;
CREATE SCHEMA IF NOT EXISTS public_app;
CREATE SCHEMA IF NOT EXISTS lookup;

CREATE EXTENSION IF NOT EXISTS postgis;