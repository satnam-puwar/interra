export interface EnvironmentVariables {
  /** Android Asset Links SHA256 certificate fingerprints (comma-separated). Default: FA:C6:17:45:DC:09:03:78:6F:B9:ED:E6:2A:96:2B:39:9F:73:48:F0:BB:6F:89:9B:83:32:66:75:91:03:3B:9C */
  ANDROID_ASSETLINKS_SHA256_FINGERPRINTS: string;
  /** Android Asset Links package name. Default: com.intterra.app.staging */
  ANDROID_ASSETLINKS_PACKAGE_NAME: string;
  /** Apple App Site Association app IDs (comma-separated). Default: EFDLFD34RW.com.intterra.app.staging */
  APPLE_APP_SITE_ASSOCIATION_APP_IDS: string;
}

export type AndroidAssetLinksConfig = {
  sha256CertFingerprints: string[];
  packageName: string;
};

export type AppleAppSiteAssociationConfig = {
  appIDs: string[];
};

export function getAndroidAssetLinksConfig(): AndroidAssetLinksConfig {
  const env = process.env as unknown as Partial<EnvironmentVariables>;

  return {
    sha256CertFingerprints:
      env.ANDROID_ASSETLINKS_SHA256_FINGERPRINTS != null
        ? env.ANDROID_ASSETLINKS_SHA256_FINGERPRINTS.split(',').map(s => s.trim())
        : ['FA:C6:17:45:DC:09:03:78:6F:B9:ED:E6:2A:96:2B:39:9F:73:48:F0:BB:6F:89:9B:83:32:66:75:91:03:3B:9C'],
    packageName: env.ANDROID_ASSETLINKS_PACKAGE_NAME?.trim() ?? 'com.intterra.app.staging',
  };
}

export function getAppleAppSiteAssociationConfig(): AppleAppSiteAssociationConfig {
  const env = process.env as unknown as Partial<EnvironmentVariables>;

  return {
    appIDs:
      env.APPLE_APP_SITE_ASSOCIATION_APP_IDS != null
        ? env.APPLE_APP_SITE_ASSOCIATION_APP_IDS.split(',').map(s => s.trim())
        : ['EFDLFD34RW.com.intterra.app.staging'],
  };
}

export interface ServiceConfig {
  androidAssetLinks: AndroidAssetLinksConfig;
  appleAppSiteAssociation: AppleAppSiteAssociationConfig;
}

export function loadEnvironment(): ServiceConfig {
  return {
    androidAssetLinks: getAndroidAssetLinksConfig(),
    appleAppSiteAssociation: getAppleAppSiteAssociationConfig(),
  };
}

// Create a singleton instance for use throughout the application
let environmentInstance: ServiceConfig | null = null;

/**
 * Get the environment configuration.
 * Loads configuration on first call and caches for subsequent calls.
 */
export function getConfigFromEnvironment(): ServiceConfig {
  environmentInstance ??= loadEnvironment();
  return environmentInstance;
}

/**
 * Reset the environment configuration cache.
 * Useful for testing to reload configuration between tests.
 */
export function resetEnvironment(): void {
  environmentInstance = null;
}
