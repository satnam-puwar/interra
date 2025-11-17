// Core schema tables
import type { IncidentTypeTable } from './schemas/incident-type-table';
import type { IncidentSubTypeTable } from './schemas/incident-sub-type-table';
import type { IncidentStatusTable } from './schemas/incident-status-table';
import type { CommandTeamsTable } from './schemas/command-teams-table';
import type { AgenciesTable } from './schemas/agencies-table';
import type { IncidentsTable } from './schemas/incidents-table';
import type { AssignedResourceTypesTable } from './schemas/assigned-resource-types-table';
import type { ResourceCategoriesTable } from './schemas/resource-categories-table';
import type { RadioChannelsTable } from './schemas/radio-channels-table';
import type { CauseOfFireTable } from './schemas/cause-of-fire-table';
import type { EvacuationOrderTypesTable } from './schemas/evacuation-order-types-table';
import type { PublicIncidentMetadataTable } from './schemas/public-incident-metadata-table';
import type { IncidentAgenciesTable } from './schemas/incident-agencies-table';
import type { IncidentCountiesTable } from './schemas/incident-counties-table';
import type { IncidentPerimetersTable } from './schemas/incident-perimeters-table';
import type { IncidentRadioChannelsTable } from './schemas/incident-radio-channels-table';
import type { IncidentMetadataWildfireTable } from './schemas/incident-metadata-wildfire-table';
import type { IncidentCommunityImpactTable } from './schemas/incident-community-impact-table';
import type { IncidentAssignedResourcesTable } from './schemas/incident-assigned-resources-table';
import type { IncidentEvacuationOrdersDetailsTable } from './schemas/incident-evacuation-orders-details-table';

// Lookup schema tables
import type { StatesTable } from './schemas/states-table';
import type { CountiesTable } from './schemas/counties-table';

// Public app schema tables
import type { PublicIncidentsTable } from './schemas/public-incidents-table';
import type { IncidentPostTypesTable } from './schemas/incident-post-types-table';
import type { IncidentPostsTable } from './schemas/incident-posts-table';
import type { ResourceUrlTable } from './schemas/resource-url-table';

export interface IncidentDatabase {
  // Core schema tables
  'core.incident_type': IncidentTypeTable;
  'core.incident_sub_type': IncidentSubTypeTable;
  'core.incident_status': IncidentStatusTable;
  'core.command_teams': CommandTeamsTable;
  'core.agencies': AgenciesTable;
  'core.incidents': IncidentsTable;
  'core.assigned_resource_types': AssignedResourceTypesTable;
  'core.resource_categories': ResourceCategoriesTable;
  'core.radio_channels': RadioChannelsTable;
  'core.cause_of_fire': CauseOfFireTable;
  'core.evacuation_order_types': EvacuationOrderTypesTable;
  'core.public_incident_metadata': PublicIncidentMetadataTable;
  'core.incident_agencies': IncidentAgenciesTable;
  'core.incident_counties': IncidentCountiesTable;
  'core.incident_perimeters': IncidentPerimetersTable;
  'core.incident_radio_channels': IncidentRadioChannelsTable;
  'core.incident_metadata_wildfire': IncidentMetadataWildfireTable;
  'core.incident_community_impact': IncidentCommunityImpactTable;
  'core.incident_assigned_resources': IncidentAssignedResourcesTable;
  'core.incident_evacuation_orders_details': IncidentEvacuationOrdersDetailsTable;
  'core.resource_url': ResourceUrlTable;

  // Lookup schema tables
  'lookup.states': StatesTable;
  'lookup.counties': CountiesTable;

  // Public app schema tables
  'public_app.incidents': PublicIncidentsTable;
  'public_app.incident_post_types': IncidentPostTypesTable;
  'public_app.incident_posts': IncidentPostsTable;
}
