import { Entity } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { BadValueError } from '@intterra/errors';
import type { Point } from 'geojson';

export interface IncidentAttributes {
  tenantId: UUID;
  name: string;
  description?: string;
  incidentTypeId: UUID;
  incidentSubTypeId?: UUID;
  incidentStatus: UUID;
  state: string;
  counties?: string[];
  startedAt: Date;
  endedAt?: Date;
  workspaceId?: UUID;
  incidentCommandTeam?: UUID;
  adminUnits?: string[];
  locationDescription?: string;
  geom?: Point;
  isPublic: boolean;
  hasAttachments: boolean;
  parentIncidentId?: UUID;
  // TODO: Define a proper type for hyperlinks instead of unknown[]
  hyperlinks?: unknown[];
}

export class Incident extends Entity<IncidentAttributes> {
  static create(
    attributes: {
      tenantId: UUID;
      name: string;
      description?: string;
      incidentTypeId: UUID;
      incidentSubTypeId?: UUID;
      incidentStatus: UUID;
      state: string;
      counties?: string[];
      startedAt: Date;
      endedAt?: Date;
      workspaceId?: UUID;
      incidentCommandTeam?: UUID;
      adminUnits?: string[];
      locationDescription?: string;
      geom?: Point;
      isPublic?: boolean;
      hasAttachments?: boolean;
      parentIncidentId?: UUID;
      hyperlinks?: unknown[];
    },
    createdBy: UUID,
    updatedBy: UUID,
  ): Incident {
    if (attributes.name.trim().length === 0) {
      throw new BadValueError('Incident name cannot be empty');
    }

    if (attributes.state.trim().length === 0) {
      throw new BadValueError('State cannot be empty');
    }

    // Build incident attributes with required fields first
    const incidentAttrs: IncidentAttributes = {
      tenantId: attributes.tenantId,
      name: attributes.name.trim(),
      incidentTypeId: attributes.incidentTypeId,
      incidentStatus: attributes.incidentStatus,
      state: attributes.state.trim(),
      startedAt: attributes.startedAt,
      isPublic: attributes.isPublic ?? false,
      hasAttachments: attributes.hasAttachments ?? false,
    };

    // Add optional fields only if defined
    if (attributes.description !== undefined) incidentAttrs.description = attributes.description;
    if (attributes.incidentSubTypeId !== undefined)
      incidentAttrs.incidentSubTypeId = attributes.incidentSubTypeId;
    if (attributes.counties !== undefined) incidentAttrs.counties = attributes.counties;
    if (attributes.endedAt !== undefined) incidentAttrs.endedAt = attributes.endedAt;
    if (attributes.workspaceId !== undefined) incidentAttrs.workspaceId = attributes.workspaceId;
    if (attributes.incidentCommandTeam !== undefined)
      incidentAttrs.incidentCommandTeam = attributes.incidentCommandTeam;
    if (attributes.adminUnits !== undefined) incidentAttrs.adminUnits = attributes.adminUnits;
    if (attributes.locationDescription !== undefined)
      incidentAttrs.locationDescription = attributes.locationDescription;
    if (attributes.geom !== undefined) incidentAttrs.geom = attributes.geom;
    if (attributes.parentIncidentId !== undefined)
      incidentAttrs.parentIncidentId = attributes.parentIncidentId;
    if (attributes.hyperlinks !== undefined) incidentAttrs.hyperlinks = attributes.hyperlinks;

    return new Incident(incidentAttrs, {
      createdBy,
      updatedBy,
    });
  }

  updateName(newName: string, actorId: UUID): void {
    if (newName.trim().length === 0) {
      throw new BadValueError('Incident name cannot be empty');
    }
    this.attributes.name = newName.trim();
    this.touch(actorId);
  }

  updateDescription(description?: string, actorId?: UUID): void {
    if (description !== undefined) {
      this.attributes.description = description;
    } else {
      delete this.attributes.description;
    }
    if (actorId) this.touch(actorId);
  }

  updateStatus(newStatus: UUID, actorId: UUID): void {
    this.attributes.incidentStatus = newStatus;
    this.touch(actorId);
  }

  updateStartedAt(startedAt: Date, actorId: UUID): void {
    this.attributes.startedAt = startedAt;
    this.touch(actorId);
  }

  updateEndedAt(endedAt?: Date, actorId?: UUID): void {
    if (endedAt !== undefined) {
      this.attributes.endedAt = endedAt;
    } else {
      delete this.attributes.endedAt;
    }
    if (actorId) this.touch(actorId);
  }

  markAsPublic(actorId: UUID): void {
    this.attributes.isPublic = true;
    this.touch(actorId);
  }

  markAsPrivate(actorId: UUID): void {
    this.attributes.isPublic = false;
    this.touch(actorId);
  }
}
