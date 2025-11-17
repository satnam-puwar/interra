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
  static create(attributes: IncidentAttributes, createdBy: UUID, updatedBy: UUID): Incident {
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
    if (attributes.incidentSubTypeId !== undefined) incidentAttrs.incidentSubTypeId = attributes.incidentSubTypeId;
    if (attributes.counties !== undefined) incidentAttrs.counties = attributes.counties;
    if (attributes.endedAt !== undefined) incidentAttrs.endedAt = attributes.endedAt;
    if (attributes.workspaceId !== undefined) incidentAttrs.workspaceId = attributes.workspaceId;
    if (attributes.incidentCommandTeam !== undefined)
      incidentAttrs.incidentCommandTeam = attributes.incidentCommandTeam;
    if (attributes.adminUnits !== undefined) incidentAttrs.adminUnits = attributes.adminUnits;
    if (attributes.locationDescription !== undefined)
      incidentAttrs.locationDescription = attributes.locationDescription;
    if (attributes.geom !== undefined) incidentAttrs.geom = attributes.geom;
    if (attributes.parentIncidentId !== undefined) incidentAttrs.parentIncidentId = attributes.parentIncidentId;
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

  updateIncidentType(incidentTypeId: UUID, actorId: UUID): void {
    this.attributes.incidentTypeId = incidentTypeId;
    this.touch(actorId);
  }

  updateIncidentSubType(incidentSubTypeId: UUID | undefined, actorId: UUID): void {
    if (incidentSubTypeId !== undefined) {
      this.attributes.incidentSubTypeId = incidentSubTypeId;
    } else {
      delete this.attributes.incidentSubTypeId;
    }
    this.touch(actorId);
  }

  updateState(state: string, actorId: UUID): void {
    if (state.trim().length === 0) {
      throw new BadValueError('State cannot be empty');
    }
    this.attributes.state = state.trim();
    this.touch(actorId);
  }

  updateWorkspace(workspaceId: UUID | undefined, actorId: UUID): void {
    if (workspaceId !== undefined) {
      this.attributes.workspaceId = workspaceId;
    } else {
      delete this.attributes.workspaceId;
    }
    this.touch(actorId);
  }

  updateIncidentCommandTeam(commandTeamId: UUID | undefined, actorId: UUID): void {
    if (commandTeamId !== undefined) {
      this.attributes.incidentCommandTeam = commandTeamId;
    } else {
      delete this.attributes.incidentCommandTeam;
    }
    this.touch(actorId);
  }

  updateLocationDescription(locationDescription: string | undefined, actorId: UUID): void {
    if (locationDescription !== undefined) {
      this.attributes.locationDescription = locationDescription;
    } else {
      delete this.attributes.locationDescription;
    }
    this.touch(actorId);
  }

  updateGeometry(geom: Point | undefined, actorId: UUID): void {
    if (geom !== undefined) {
      this.attributes.geom = geom;
    } else {
      delete this.attributes.geom;
    }
    this.touch(actorId);
  }

  updateHasAttachments(hasAttachments: boolean, actorId: UUID): void {
    this.attributes.hasAttachments = hasAttachments;
    this.touch(actorId);
  }

  updateParentIncident(parentIncidentId: UUID | undefined, actorId: UUID): void {
    if (parentIncidentId !== undefined) {
      this.attributes.parentIncidentId = parentIncidentId;
    } else {
      delete this.attributes.parentIncidentId;
    }
    this.touch(actorId);
  }

  updateHyperlinks(hyperlinks: unknown[] | undefined, actorId: UUID): void {
    if (hyperlinks !== undefined) {
      this.attributes.hyperlinks = hyperlinks;
    } else {
      delete this.attributes.hyperlinks;
    }
    this.touch(actorId);
  }
}
