/**
 * Activity Registry
 *
 * Central registry of all activities available across services.
 * This provides discoverability and helps prevent activity name collisions.
 */

import { EXTRACT_ACTIVITY, TRANSFORM_ACTIVITY } from './etl';

import { LOAD_CALLS_FOR_SERVICE_ACTIVITY } from './cad';

/**
 * Supported services in the platform
 */
export const SERVICES = ['etl', 'cad', 'incident'] as const;
export type ServiceName = (typeof SERVICES)[number];

/**
 * Type for activity registry structure
 */
type Registry = {
  [K in ServiceName]: Record<string, unknown>;
};

/**
 * Type for task queues structure
 */
type TaskQueues = {
  [K in ServiceName]: string;
};

/**
 * Registry of all activities organized by service
 */
export const ACTIVITY_REGISTRY: Registry = {
  etl: {
    extract: EXTRACT_ACTIVITY,
    transform: TRANSFORM_ACTIVITY,
  },
  cad: {
    loadCallsForService: LOAD_CALLS_FOR_SERVICE_ACTIVITY,
  },
  incident: {}, // must exist, type-required
};

/**
 * Task queues for each service
 */
export const TASK_QUEUES: TaskQueues = {
  etl: 'etl-task-queue',
  cad: 'cad-task-queue',
  incident: 'incident-task-queue',
};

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
