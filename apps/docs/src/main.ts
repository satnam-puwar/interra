/**
 * Horizon Platform API Documentation
 * 
 * This app displays OpenAPI specs for all Horizon Platform services using Scalar.
 * It can load specs from Azure Storage (production) or local files (development).
 */

import '@scalar/api-reference/style.css';

// Service configuration
interface Service {
  id: string;
  name: string;
  description: string;
  specFile: string; // Filename in openapi/ directory or Azure Storage
}

const services: Service[] = [
  {
    id: 'attachment',
    name: 'Attachment Service',
    description: 'File attachments and metadata',
    specFile: 'attachment-v1.json',
  },
  {
    id: 'event-log',
    name: 'Event Log Service',
    description: 'Audit trail and compliance',
    specFile: 'event-log-v1.json',
  },
  {
    id: 'identity',
    name: 'Identity Service',
    description: 'Authentication and user management',
    specFile: 'identity-v1.json',
  },
  {
    id: 'incident',
    name: 'Incident Service',
    description: 'Incident tracking and management',
    specFile: 'incident-v1.json',
  },
  {
    id: 'public-users',
    name: 'Public Users Service',
    description: 'Public user registration and profiles',
    specFile: 'public-users-v1.json',
  },
  {
    id: 'cad',
    name: 'CAD Service',
    description: 'Computer-Aided Dispatch integration',
    specFile: 'cad-v1.json',
  },
];

// Environment detection
const isProduction = import.meta.env.PROD;
const AZURE_STORAGE_BASE_URL = import.meta.env.VITE_AZURE_STORAGE_BASE_URL || 'https://your-storage-account.blob.core.windows.net/openapi';

/**
 * Get the URL for a service's OpenAPI spec
 */
function getSpecUrl(service: Service): string {
  if (isProduction) {
    // In production, load from Azure Storage
    return `${AZURE_STORAGE_BASE_URL}/${service.specFile}`;
  } else {
    // In development, load from local openapi/ directory
    return `/specs/${service.specFile}`;
  }
}

/**
 * Render service selector buttons
 */
function renderServiceButtons(): void {
  const container = document.getElementById('serviceButtons');
  if (!container) return;

  container.innerHTML = '';
  
  services.forEach(service => {
    const button = document.createElement('button');
    button.className = 'service-btn';
    button.textContent = service.name;
    button.setAttribute('data-service-id', service.id);
    button.onclick = () => loadService(service);
    container.appendChild(button);
  });
}

/**
 * Load and display OpenAPI spec for a service
 */
async function loadService(service: Service): Promise<void> {
  const apiDocsContainer = document.getElementById('apiDocs');
  if (!apiDocsContainer) return;

  // Update active button
  document.querySelectorAll('.service-btn').forEach(btn => {
    btn.classList.remove('active');
    if (btn.getAttribute('data-service-id') === service.id) {
      btn.classList.add('active');
    }
  });

  // Show loading state
  apiDocsContainer.innerHTML = '<div class="loading">Loading ' + service.name + ' API documentation</div>';

  try {
    const specUrl = getSpecUrl(service);
    console.log(`Loading spec from: ${specUrl}`);

    // Fetch the OpenAPI spec
    const response = await fetch(specUrl);
    if (!response.ok) {
      throw new Error(`Failed to fetch spec: ${response.statusText}`);
    }

    const spec = await response.json();

    // Import Scalar dynamically
    const { ApiReference } = await import('@scalar/api-reference');

    // Clear container
    apiDocsContainer.innerHTML = '';

    // Create Scalar API reference
    const reference = ApiReference({
      spec: {
        content: spec,
      },
      configuration: {
        theme: 'purple',
        layout: 'modern',
        defaultHttpClient: {
          targetKey: 'javascript',
          clientKey: 'fetch',
        },
        authentication: {
          preferredSecurityScheme: 'bearerAuth',
        },
      },
    });

    // Append to container
    apiDocsContainer.appendChild(reference.el);

  } catch (error) {
    console.error('Error loading service spec:', error);
    apiDocsContainer.innerHTML = `
      <div class="error">
        <h3>Failed to load ${service.name} documentation</h3>
        <p>${error instanceof Error ? error.message : 'Unknown error'}</p>
        <p>Spec URL: ${getSpecUrl(service)}</p>
      </div>
    `;
  }
}

/**
 * Initialize the app
 */
function init(): void {
  renderServiceButtons();
  
  // Load first service by default
  if (services.length > 0) {
    loadService(services[0]);
  }
}

// Start the app when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
