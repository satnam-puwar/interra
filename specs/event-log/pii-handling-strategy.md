# PII Data Handling Strategy for Event Log Service

## Overview
This document outlines the comprehensive strategy for handling Personally Identifiable Information (PII) within the Event Log Service, ensuring compliance with GDPR, CCPA, and other data protection regulations.

## PII Classification Framework

### **PII Data Categories**
1. **Direct Identifiers**
   - Email addresses
   - Phone numbers
   - Social Security Numbers
   - Government ID numbers
   - Biometric data

2. **Quasi-Identifiers**
   - IP addresses
   - Device identifiers
   - User agent strings
   - Location data
   - Behavioral patterns

3. **Sensitive Personal Data**
   - Health information
   - Financial data
   - Authentication credentials
   - Legal or judicial information

## PII Handling Strategies

### **1. Data Minimization**
```typescript
interface PIIConfig {
  collectOnlyNecessary: boolean;
  purposeLimitation: string[];
  retentionPeriod: number;
  automaticDeletion: boolean;
}

// Example: Only collect PII that's essential for the event
const loginEventConfig: PIIConfig = {
  collectOnlyNecessary: true,
  purposeLimitation: ['security_audit', 'fraud_prevention'],
  retentionPeriod: 365, // days
  automaticDeletion: true
};
```

### **2. Dynamic Data Masking**
```typescript
interface MaskingStrategy {
  strategy: 'hash' | 'tokenize' | 'redact' | 'anonymize';
  preserveFormat?: boolean;
  reversible?: boolean;
}

const piiMaskingRules: Record<string, MaskingStrategy> = {
  email: { 
    strategy: 'tokenize', 
    preserveFormat: true, 
    reversible: true 
  },
  phone: { 
    strategy: 'redact', 
    preserveFormat: true, 
    reversible: false 
  },
  ip_address: { 
    strategy: 'anonymize', 
    preserveFormat: false, 
    reversible: false 
  }
};
```

### **3. Field-Level Encryption**
```typescript
import { KeyClient, CryptographyClient } from '@azure/keyvault-keys';
import { DefaultAzureCredential } from '@azure/identity';

interface EncryptionConfig {
  algorithm: 'A256GCM';
  keyRotationPeriod: number;
  encryptionContext: Record<string, string>;
}

interface EncryptedValue {
  ciphertext: Uint8Array;
  keyVersion: string;
  encryptionContext: Record<string, string>;
  algorithm: string;
}

class PIIEncryption {
  private keyVaultClient: KeyClient;
  private cryptoClient: CryptographyClient;
  
  constructor() {
    const credential = new DefaultAzureCredential();
    this.keyVaultClient = new KeyClient(
      process.env.AZURE_KEY_VAULT_URL!,
      credential
    );
  }
  
  async encryptField(
    value: string, 
    fieldType: PIIFieldType, 
    tenantId: string
  ): Promise<EncryptedValue> {
    // Get tenant-specific encryption key from Azure Key Vault
    const keyName = `${process.env.PII_ENCRYPTION_KEY_NAME}-${tenantId}`;
    const key = await this.keyVaultClient.getKey(keyName);
    
    this.cryptoClient = new CryptographyClient(key.id!, new DefaultAzureCredential());
    
    const encryptionContext = {
      tenant: tenantId,
      field: fieldType,
      timestamp: Date.now().toString()
    };
    
    const plaintext = Buffer.from(value, 'utf8');
    const encryptResult = await this.cryptoClient.encrypt(
      'A256GCM',
      plaintext,
      { additionalAuthenticatedData: Buffer.from(JSON.stringify(encryptionContext)) }
    );
    
    return {
      ciphertext: encryptResult.result,
      keyVersion: key.properties.version!,
      encryptionContext,
      algorithm: 'A256GCM'
    };
  }
  
  async decryptField(
    encryptedValue: EncryptedValue,
    principal: Principal
  ): Promise<string> {
    // Verify principal has permission to decrypt
    await this.authService.enforceOrThrow(
      principal, 
      'decrypt', 
      { kind: 'pii-data', tenant: encryptedValue.encryptionContext.tenant }
    );
    
    const keyName = `${process.env.PII_ENCRYPTION_KEY_NAME}-${encryptedValue.encryptionContext.tenant}`;
    const key = await this.keyVaultClient.getKey(keyName, { version: encryptedValue.keyVersion });
    
    this.cryptoClient = new CryptographyClient(key.id!, new DefaultAzureCredential());
    
    const decryptResult = await this.cryptoClient.decrypt(
      encryptedValue.algorithm,
      encryptedValue.ciphertext,
      { additionalAuthenticatedData: Buffer.from(JSON.stringify(encryptedValue.encryptionContext)) }
    );
    
    return decryptResult.result.toString('utf8');
  }
}
```

## Event Data Processing Pipeline

### **1. Ingestion Phase**
```typescript
class EventPIIProcessor {
  async processIncomingEvent(
    event: RawEventData,
    principal: Principal
  ): Promise<ProcessedEventData> {
    // 1. Classify PII fields
    const piiFields = await this.classifyPII(event.event_data);
    
    // 2. Apply data minimization
    const minimizedData = this.applyDataMinimization(event.event_data, piiFields);
    
    // 3. Apply masking/encryption based on field classification
    const processedData = await this.applyPIIProtection(minimizedData, piiFields);
    
    // 4. Generate audit trail
    await this.auditPIIProcessing(event, piiFields, principal);
    
    return {
      ...event,
      event_data: processedData,
      pii_classification: piiFields.map(f => ({ field: f.name, level: f.level }))
    };
  }
}
```

### **2. Storage Schema Enhancement**
```sql
-- Enhanced event_logs table with PII metadata
ALTER TABLE event_logs ADD COLUMN pii_classification JSONB;
ALTER TABLE event_logs ADD COLUMN encryption_metadata JSONB;
ALTER TABLE event_logs ADD COLUMN data_retention_policy_id UUID REFERENCES retention_policies(id);

-- PII audit trail table
CREATE TABLE pii_access_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id UUID REFERENCES event_logs(id),
  principal_id UUID NOT NULL,
  tenant_id UUID NOT NULL,
  access_type VARCHAR(50) NOT NULL, -- 'read', 'decrypt', 'export'
  pii_fields TEXT[] NOT NULL,
  access_reason VARCHAR(200),
  accessed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ip_address INET,
  user_agent TEXT
);
```

### **3. Retrieval and Decryption**
```typescript
class EventRetrievalService {
  async getEventWithPIIHandling(
    eventId: string,
    principal: Principal,
    decryptionLevel: 'none' | 'partial' | 'full' = 'none'
  ): Promise<EventLog> {
    const event = await this.eventRepository.findById(eventId, principal);
    
    if (!event) return null;
    
    // Apply PII restrictions based on principal's permissions
    const processedEvent = await this.applyPIIRestrictions(
      event, 
      principal, 
      decryptionLevel
    );
    
    // Log PII access for audit
    if (decryptionLevel !== 'none') {
      await this.logPIIAccess(event, principal, decryptionLevel);
    }
    
    return processedEvent;
  }
  
  private async applyPIIRestrictions(
    event: EventLog,
    principal: Principal,
    decryptionLevel: string
  ): Promise<EventLog> {
    const piiFields = event.pii_classification || [];
    
    for (const piiField of piiFields) {
      const hasPermission = await this.authService.can(
        principal,
        'decrypt',
        { 
          kind: 'pii-data', 
          field: piiField.field,
          level: piiField.level,
          tenant: event.tenant_id 
        }
      );
      
      if (!hasPermission) {
        // Apply appropriate masking
        event.event_data = this.maskField(
          event.event_data, 
          piiField.field, 
          piiField.level
        );
      } else if (decryptionLevel === 'full') {
        // Decrypt if authorized and requested
        event.event_data = await this.decryptField(
          event.event_data,
          piiField.field,
          event.encryption_metadata
        );
      }
    }
    
    return event;
  }
}
```

## Compliance Features

### **1. Right to Erasure (GDPR Article 17)**
```typescript
class PIIComplianceService {
  async processErasureRequest(
    request: ErasureRequest,
    principal: Principal
  ): Promise<ErasureResult> {
    // 1. Validate request authority
    await this.validateErasureAuthority(request, principal);
    
    // 2. Find all events containing the subject's PII
    const affectedEvents = await this.findEventsByPII(
      request.subjectId,
      request.tenantId
    );
    
    // 3. Apply erasure strategy based on legal basis
    const results = await Promise.all(
      affectedEvents.map(event => this.eraseEventPII(event, request))
    );
    
    // 4. Generate compliance report
    return this.generateErasureReport(results, request);
  }
  
  private async eraseEventPII(
    event: EventLog,
    request: ErasureRequest
  ): Promise<ErasureEventResult> {
    // Determine if event can be deleted or just anonymized
    const legalBasis = await this.determineLegalBasis(event);
    
    if (legalBasis.allowsDeletion) {
      await this.deleteEvent(event.id);
      return { action: 'deleted', eventId: event.id };
    } else {
      await this.anonymizeEventPII(event, request.piiFields);
      return { action: 'anonymized', eventId: event.id };
    }
  }
}
```

### **2. Data Portability (GDPR Article 20)**
```typescript
async exportPersonalData(
  subjectId: string,
  principal: Principal,
  format: 'json' | 'csv' | 'xml' = 'json'
): Promise<PersonalDataExport> {
  // 1. Verify export authority
  await this.authService.enforceOrThrow(
    principal,
    'export',
    { kind: 'personal-data', subject: subjectId }
  );
  
  // 2. Collect all personal data
  const events = await this.findPersonalDataEvents(subjectId);
  
  // 3. Decrypt PII for export (with full audit)
  const decryptedEvents = await Promise.all(
    events.map(event => this.decryptForExport(event, principal))
  );
  
  // 4. Format and return
  return this.formatPersonalDataExport(decryptedEvents, format);
}
```

### **3. Breach Notification**
```typescript
class PIIBreachDetection {
  async detectPotentialBreach(
    accessPattern: AccessPattern
  ): Promise<BreachAssessment> {
    const riskFactors: RiskFactor[] = [];
    
    // Unusual access patterns
    if (accessPattern.volume > this.thresholds.normalAccess) {
      riskFactors.push({
        type: 'unusual_volume',
        severity: 'medium',
        details: `${accessPattern.volume} events accessed in ${accessPattern.timeWindow}`
      });
    }
    
    // Cross-tenant access
    if (accessPattern.crossTenantAccess) {
      riskFactors.push({
        type: 'cross_tenant_access',
        severity: 'high',
        details: 'Access to multiple tenant data detected'
      });
    }
    
    // PII bulk extraction
    if (accessPattern.piiFieldsAccessed.length > this.thresholds.piiFields) {
      riskFactors.push({
        type: 'bulk_pii_access',
        severity: 'high',
        details: `${accessPattern.piiFieldsAccessed.length} PII fields accessed`
      });
    }
    
    return this.assessBreachRisk(riskFactors);
  }
}
```

## API Extensions for PII Handling

### **Enhanced Event Retrieval**
```yaml
# GET /events/{id}?pii_level=masked|decrypted
parameters:
  - name: pii_level
    in: query
    schema:
      type: string
      enum: [masked, partial, decrypted]
      default: masked
    description: Level of PII data to include in response
  - name: pii_justification
    in: query
    schema:
      type: string
    description: Business justification for PII access (required for decrypted level)
```

### **PII Management Endpoints**
```yaml
# POST /pii/erasure-request
# POST /pii/data-export
# GET /pii/audit-log
# PUT /pii/retention-policy
```

## Configuration and Deployment

### **Environment Variables**
```bash
# PII Encryption
AZURE_KEY_VAULT_URL=https://event-log-kv.vault.azure.net/
PII_ENCRYPTION_KEY_NAME=event-log-pii-key
PII_KEY_ROTATION_DAYS=90

# Data Classification
PII_AUTO_CLASSIFICATION_ENABLED=true
PII_CLASSIFICATION_MODEL_ENDPOINT=https://ml-classifier.intterra.io

# Compliance
GDPR_MODE_ENABLED=true
CCPA_MODE_ENABLED=true
PII_BREACH_NOTIFICATION_WEBHOOK=https://compliance.intterra.io/breach-alert

# Audit
PII_ACCESS_AUDIT_ENABLED=true
PII_ACCESS_LOG_RETENTION_DAYS=2555  # 7 years
```

### **Azure Key Vault Setup**
```bash
# Create Azure Key Vault for PII encryption
az keyvault create \
  --name event-log-pii-kv \
  --resource-group event-log-rg \
  --location eastus \
  --enabled-for-disk-encryption true \
  --enabled-for-template-deployment true

# Create encryption key for each tenant
az keyvault key create \
  --vault-name event-log-pii-kv \
  --name event-log-pii-key-tenant-default \
  --kty RSA \
  --size 2048 \
  --ops encrypt decrypt

# Set up managed identity for the service
az identity create \
  --name event-log-pii-identity \
  --resource-group event-log-rg

# Grant Key Vault permissions to managed identity
az keyvault set-policy \
  --name event-log-pii-kv \
  --object-id $(az identity show --name event-log-pii-identity --resource-group event-log-rg --query principalId -o tsv) \
  --key-permissions encrypt decrypt get list
```

### **Kubernetes Configuration**
```yaml
# PII processing pod with Azure managed identity
apiVersion: apps/v1
kind: Deployment
metadata:
  name: event-log-pii-processor
spec:
  template:
    metadata:
      labels:
        aadpodidbinding: event-log-pii-identity
    spec:
      serviceAccountName: pii-processor-sa
      securityContext:
        runAsNonRoot: true
        fsGroup: 1001
      containers:
      - name: pii-processor
        securityContext:
          allowPrivilegeEscalation: false
          capabilities:
            drop: ["ALL"]
          readOnlyRootFilesystem: true
        env:
        - name: AZURE_KEY_VAULT_URL
          value: "https://event-log-pii-kv.vault.azure.net/"
        - name: PII_ENCRYPTION_KEY_NAME
          value: "event-log-pii-key"
        # Managed Identity authentication - no secrets needed
        - name: AZURE_CLIENT_ID
          valueFrom:
            secretKeyRef:
              name: pii-secrets
              key: client-id
              optional: true
---
# Azure AD Pod Identity binding
apiVersion: aadpodidentity.k8s.io/v1
kind: AzureIdentityBinding
metadata:
  name: event-log-pii-identity-binding
spec:
  azureIdentity: event-log-pii-identity
  selector: event-log-pii-identity
---
apiVersion: aadpodidentity.k8s.io/v1
kind: AzureIdentity  
metadata:
  name: event-log-pii-identity
spec:
  type: 0 # Managed Identity
  resourceID: /subscriptions/{subscription-id}/resourcegroups/event-log-rg/providers/Microsoft.ManagedIdentity/userAssignedIdentities/event-log-pii-identity
  clientID: {client-id-of-managed-identity}
```

## Monitoring and Alerting

### **PII-Specific Metrics**
```yaml
metrics:
  - pii_events_processed_total
    labels: [tenant_id, pii_level, encryption_status]
  
  - pii_access_requests_total
    labels: [principal_id, tenant_id, access_level, justification_provided]
  
  - pii_encryption_errors_total
    labels: [tenant_id, error_type]
  
  - pii_breach_risk_score
    labels: [tenant_id, risk_level]
```

### **Compliance Alerts**
```yaml
alerts:
  - name: UnauthorizedPIIAccess
    condition: pii_access_requests{justification_provided="false"} > 10
    severity: critical
    
  - name: PIIEncryptionFailure
    condition: pii_encryption_errors_total > 0
    severity: critical
    
  - name: HighRiskPIIAccess
    condition: pii_breach_risk_score > 0.8
    severity: warning
```

## Dependencies

### **Azure SDK Packages**
```json
{
  "dependencies": {
    "@azure/keyvault-keys": "^4.7.0",
    "@azure/identity": "^3.4.0",
    "@azure/keyvault-secrets": "^4.7.0",
    "@azure/monitor-opentelemetry-exporter": "^1.0.0"
  }
}
```

### **Terraform Configuration**
```hcl
# Azure Key Vault for PII encryption
resource "azurerm_key_vault" "pii_vault" {
  name                = "event-log-pii-kv-${var.environment}"
  location            = azurerm_resource_group.main.location
  resource_group_name = azurerm_resource_group.main.name
  tenant_id          = data.azurerm_client_config.current.tenant_id
  sku_name           = "premium"

  enabled_for_disk_encryption     = true
  enabled_for_template_deployment = true
  purge_protection_enabled        = true
  soft_delete_retention_days      = 90

  network_acls {
    default_action = "Deny"
    bypass         = "AzureServices"
    virtual_network_subnet_ids = [azurerm_subnet.aks.id]
  }

  tags = var.common_tags
}

# Managed Identity for PII processing
resource "azurerm_user_assigned_identity" "pii_processor" {
  name                = "event-log-pii-identity-${var.environment}"
  location            = azurerm_resource_group.main.location
  resource_group_name = azurerm_resource_group.main.name
  tags               = var.common_tags
}

# Key Vault access policy for managed identity
resource "azurerm_key_vault_access_policy" "pii_processor" {
  key_vault_id = azurerm_key_vault.pii_vault.id
  tenant_id    = data.azurerm_client_config.current.tenant_id
  object_id    = azurerm_user_assigned_identity.pii_processor.principal_id

  key_permissions = [
    "Get", "List", "Encrypt", "Decrypt", "Create", "Update"
  ]

  secret_permissions = [
    "Get", "List"
  ]
}

# Default PII encryption key
resource "azurerm_key_vault_key" "pii_default" {
  name         = "event-log-pii-key-default"
  key_vault_id = azurerm_key_vault.pii_vault.id
  key_type     = "RSA"
  key_size     = 2048

  key_opts = [
    "encrypt", "decrypt"
  ]

  rotation_policy {
    automatic {
      time_before_expiry = "P${var.pii_key_rotation_days}D"
    }

    expire_after         = "P${var.pii_key_expiry_days}D"
    notify_before_expiry = "P10D"
  }

  depends_on = [azurerm_key_vault_access_policy.pii_processor]
}
```

This comprehensive PII handling strategy ensures that the Event Log Service meets enterprise compliance requirements while providing flexible access controls and maintaining audit trails for all PII operations. The Azure-native approach leverages Azure Key Vault for secure key management with managed identity authentication, eliminating the need for storing secrets in the application.