// Database interface for CAD service - add a branding property to avoid being empty.
export interface CadDatabase {
  readonly _brand?: 'CadDatabase';
}
