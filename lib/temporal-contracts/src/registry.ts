/**
 * Activity Registry
 * 
 * Central registry of all activities available across services.
 * This provides discoverability and helps prevent activity name collisions.
 */

import {
  EXTRACT_ACTIVITY,
  TRANSFORM_ACTIVITY,
} from './etl';

import {
  LOAD_CALLS_FOR_SERVICE_ACTIVITY,
} from './cad';

/**
 * Registry of all activities organized by service
 */
export const ACTIVITY_REGISTRY = {
  etl: {
    extract: EXTRACT_ACTIVITY,
    transform: TRANSFORM_ACTIVITY,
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
 */
export type ActivityName = typeof ACTIVITY_REGISTRY[keyof typeof ACTIVITY_REGISTRY][keyof typeof ACTIVITY_REGISTRY[keyof typeof ACTIVITY_REGISTRY]];

/**
 * Type helper to extract task queue names
 */
export type TaskQueue = typeof TASK_QUEUES[keyof typeof TASK_QUEUES];

