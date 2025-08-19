export type Subject = {
  id: string;
  dom: string;
  roles: string[];
};

export type Resource = {
  kind: string;
  id?: string;
  dom?: string | undefined;
  ownerId?: string;
  [k: string]: unknown;
};

export interface IAuthorizationService {
  can(sub: Subject, act: string, obj: Resource): Promise<boolean>;
  enforceOrThrow(sub: Subject, act: string, obj: Resource): Promise<void>;
}
