import { Entity } from "@intterra/shared-domain/entities";

export interface IntterraTenantAttributes {
  tenantId: string;
  name: string;
  adminEmail: string;
  phone: string | null;
  address: string | null;
  description: string | null;
  domain: string | null;
  active: boolean;
  createdByAdmin: string;
  configurationSettings: Record<string, any>;
}

export class IntterraTenant extends Entity<IntterraTenantAttributes> {

  get tenantId(): string {
    return this.attributes.tenantId;
  }

  get name(): string {
    return this.attributes.name;
  }

  get adminEmail(): string {
    return this.attributes.adminEmail;
  }

  get phone(): string | null {
    return this.attributes.phone;
  }

  get address(): string | null {
    return this.attributes.address;
  }

  get description(): string | null {
    return this.attributes.description;
  }

  get domain(): string | null {
    return this.attributes.domain;
  }

  get active(): boolean {
    return this.attributes.active;
  }

  get createdByAdmin(): string {
    return this.attributes.createdByAdmin;
  }

  get configurationSettings(): Record<string, any> {
    return this.attributes.configurationSettings;
  }

  activate(): void {
    this.attributes.active = true;
  }

  deactivate(): void {
    this.attributes.active = false;
  }

  updateSettings(newSettings: Record<string, any>): void {
    this.attributes.configurationSettings = {
      ...this.attributes.configurationSettings,
      ...newSettings,
    };
  }
}