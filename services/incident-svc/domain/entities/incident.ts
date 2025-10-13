import { Entity } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';
import { BadValueError } from '@intterra/errors';

export interface IncidentAttributes {
  tenantId: UUID;
  name: string;
  description: string | null;
  incidentTypeId: UUID;
  incidentSubTypeId: UUID | null;
  incidentStatus: UUID;
  state: string;
  counties: string[] | null;
  startedAt: Date;
  endedAt: Date | null;
  workspaceId: UUID | null;
  incidentCommandTeam: UUID | null;
  adminUnits: string[] | null;
  locationDescription: string | null;
  geom: unknown | null;
  isPublic: boolean;
  hasAttachments: boolean;
  parentIncidentId: UUID | null;
  hyperlinks: unknown[] | null;
}

export class Incident extends Entity<IncidentAttributes> {
  static create(
    attributes: {
      tenantId: UUID;
      name: string;
      description?: string | null;
      incidentTypeId: UUID;
      incidentSubTypeId?: UUID | null;
      incidentStatus: UUID;
      state: string;
      counties?: string[] | null;
      startedAt: Date;
      endedAt?: Date | null;
      workspaceId?: UUID | null;
      incidentCommandTeam?: UUID | null;
      adminUnits?: string[] | null;
      locationDescription?: string | null;
      geom?: unknown | null;
      isPublic?: boolean;
      hasAttachments?: boolean;
      parentIncidentId?: UUID | null;
      hyperlinks?: unknown[] | null;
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

    return new Incident(
      {
        tenantId: attributes.tenantId,
        name: attributes.name.trim(),
        description: attributes.description ?? null,
        incidentTypeId: attributes.incidentTypeId,
        incidentSubTypeId: attributes.incidentSubTypeId ?? null,
        incidentStatus: attributes.incidentStatus,
        state: attributes.state.trim(),
        counties: attributes.counties ?? null,
        startedAt: attributes.startedAt,
        endedAt: attributes.endedAt ?? null,
        workspaceId: attributes.workspaceId ?? null,
        incidentCommandTeam: attributes.incidentCommandTeam ?? null,
        adminUnits: attributes.adminUnits ?? null,
        locationDescription: attributes.locationDescription ?? null,
        geom: attributes.geom ?? null,
        isPublic: attributes.isPublic ?? false,
        hasAttachments: attributes.hasAttachments ?? false,
        parentIncidentId: attributes.parentIncidentId ?? null,
        hyperlinks: attributes.hyperlinks ?? null,
      },
      {
        createdBy,
        updatedBy,
      },
    );
  }

  updateName(newName: string, actorId: UUID): void {
    if (newName.trim().length === 0) {
      throw new BadValueError('Incident name cannot be empty');
    }
    this.attributes.name = newName.trim();
    this.touch(actorId);
  }

  updateDescription(description: string | null, actorId: UUID): void {
    this.attributes.description = description;
    this.touch(actorId);
  }

  updateStatus(newStatus: UUID, actorId: UUID): void {
    this.attributes.incidentStatus = newStatus;
    this.touch(actorId);
  }

  updateStartedAt(startedAt: Date, actorId: UUID): void {
    this.attributes.startedAt = startedAt;
    this.touch(actorId);
  }

  updateEndedAt(endedAt: Date | null, actorId: UUID): void {
    this.attributes.endedAt = endedAt;
    this.touch(actorId);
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
