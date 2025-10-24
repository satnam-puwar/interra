export interface WildfireMetadataDTO {
  id: string;
  incidentId: string;
  cause: string | null;
  acresBurned: number | null;
  fuelType: string | null;
  containmentPercentage: number;
  expectedFullContainmentDate: string | null;
  createdAt: string;
  updatedAt: string;
}
