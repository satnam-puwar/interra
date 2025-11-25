/**
 * Activity Registry
 *
 * Central registry of all activities available across services.
 * This provides discoverability and helps prevent activity name collisions.
 */

import {
  FETCH_FROM_DATABASE_ACTIVITY,
  FETCH_FROM_WEB_SERVICE_ACTIVITY,
  FETCH_FROM_ESRI_SERVICE_ACTIVITY,
  FETCH_FROM_FILE_LOCATION_ACTIVITY,
  INGEST_ENTITIES_TO_ODS_ACTIVITY,
} from './etl';

import { LOAD_CALLS_FOR_SERVICE_ACTIVITY } from './cad';

/**
 * Registry of all activities organized by service
 */
export const ACTIVITY_REGISTRY = {
  etl: {
    fetchFromDatabase: FETCH_FROM_DATABASE_ACTIVITY,
    fetchFromWebService: FETCH_FROM_WEB_SERVICE_ACTIVITY,
    fetchFromESRIService: FETCH_FROM_ESRI_SERVICE_ACTIVITY,
    fetchFromFileLocation: FETCH_FROM_FILE_LOCATION_ACTIVITY,
    ingestEntitiesToODS: INGEST_ENTITIES_TO_ODS_ACTIVITY,
  },
  cad: {
    loadCallsForService: LOAD_CALLS_FOR_SERVICE_ACTIVITY,
  },
} as const;

/**
 * Task queues for each service
 */
export const TASK_QUEUES = {
  etl: 'etl-task-queue',
  cad: 'cad-task-queue',
  incident: 'incident-task-queue',
  // Add more as needed
} as const;

/**
 * Type helper to extract all activity names
 * Uses a mapped type to properly distribute across the union of services
 */
export type ActivityName = {
  [Service in keyof typeof ACTIVITY_REGISTRY]: (typeof ACTIVITY_REGISTRY)[Service][keyof (typeof ACTIVITY_REGISTRY)[Service]];
}[keyof typeof ACTIVITY_REGISTRY];

/**
 * Type helper to extract task queue names
 */
export type TaskQueue = (typeof TASK_QUEUES)[keyof typeof TASK_QUEUES];
