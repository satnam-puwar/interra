export interface PerimeterDTO {
  id: string;
  incidentId: string;
  active: boolean;
  affectedArea: number | null;
  affectedAreaUnitOfMeasure: string | null;
  geom: unknown | null;
  createdAt: string;
  updatedAt: string;
}
