export interface WildfireMetadataDTO {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
  attributes: {
    incidentId: string;
    cause?: string | undefined;
    acresBurned?: number | undefined;
    fuelType?: string | undefined;
    containmentPercentage: number;
    expectedFullContainmentDate?: string | undefined;
    controlDate?: string | undefined;
  };
}
