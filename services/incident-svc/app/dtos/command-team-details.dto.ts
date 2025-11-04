export interface CommandTeamDetailsDTO {
  id: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  updatedBy: string;
  attributes: {
    name: string;
    description?: string | undefined;
    tenantId: string;
  };
}
