/**
 * Temporal Workflows
 * 
 * This directory will contain Temporal workflow definitions for ETL operations.
 * Workflows orchestrate the execution of activities in a fault-tolerant manner.
 * 
 * Planned workflows:
 * - CloudPullWorkflow: Orchestrates data extraction from cloud sources
 * 
 * Each workflow will:
 * - Define the business process flow
 * - Handle retries and compensation
 * - Coordinate multiple activities
 * - Maintain state across restarts
 * - Support pause/resume operations
 * 
 * Workflows are:
 * - Deterministic (pure functions of their inputs)
 * - Versioned for safe deployments
 * - Testable with mock activities
 */

export {};
