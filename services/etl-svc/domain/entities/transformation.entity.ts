import { Entity, type EntityMetadata } from '@intterra/shared-domain/entities';
import type { UUID } from '@intterra/shared-domain/value-objects';

export enum Transformation {
  Trim = 'Trim',
  Concatenate = 'Concatenate',
  Split = 'Split',
  Substring = 'Substring',
  Replace = 'Replace',
  CaseTransform = 'CaseTransform',
  ToString = 'ToString',
  ToInteger = 'ToInteger',
  ToFloat = 'ToFloat',
  ToBoolean = 'ToBoolean',
  ToDate = 'ToDate',
  DateOffset = 'DateOffset',
  DateFormat = 'DateFormat',
  TimezoneConvert = 'TimezoneConvert',
  GeocodeAddress = 'GeocodeAddress',
  ReverseGeocode = 'ReverseGeocode',
  DeriveDistrict = 'DeriveDistrict',
  DefaultValue = 'DefaultValue',
  Coalesce = 'Coalesce',
}

export interface TransformationAttributes {
  fieldMappingId: UUID;
  order: number;
  transformation: Transformation;
  transformationArgs: Record<string, unknown>;
}

export class TransformationEntity extends Entity<TransformationAttributes> {
  static create(
    attributes: TransformationAttributes,
    entityMetadata: EntityMetadata,
  ): TransformationEntity {
    return new TransformationEntity(attributes, entityMetadata);
  }

  updateOrder(order: number, userId: UUID): void {
    this.attributes.order = order;
    this.touch(userId);
  }

  updateTransformation(
    transformation: Transformation,
    transformationArgs: Record<string, unknown>,
    userId: UUID,
  ): void {
    this.attributes.transformation = transformation;
    this.attributes.transformationArgs = transformationArgs;
    this.touch(userId);
  }

  updateTransformationArgs(transformationArgs: Record<string, unknown>, userId: UUID): void {
    this.attributes.transformationArgs = transformationArgs;
    this.touch(userId);
  }
}
