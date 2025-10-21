declare module './dist/di.js' {
  export function createProximityAlertsContainer(): Promise<import('../../../app/di').ProximityAlertsDIContainer>;
}
