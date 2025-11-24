import type { Polygon } from 'geojson';

export interface PerimeterDTO {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
  attributes: {
    incidentId: string;
    active: boolean;
    affectedArea?: number | undefined;
    affectedAreaUnitOfMeasure?: string | undefined;
    geom?: Polygon | undefined;
    name?: string | undefined;
    description?: string | undefined;
  };
}
