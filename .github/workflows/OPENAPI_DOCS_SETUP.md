# OpenAPI Documentation Setup Guide

This guide explains how to configure Azure Storage and Azure Frontdoor to host the OpenAPI documentation site.

## Architecture Overview

```
GitHub Actions (on merge to dev)
  ├─> Export OpenAPI specs from services
  ├─> Build static docs app (Vite)
  └─> Deploy to Azure
      ├─> OpenAPI specs → Azure Storage (openapi container)
      └─> Static site → Azure Storage ($web container)

Azure Frontdoor
  └─> CDN + Custom domain
      ├─> /docs/* → Static site ($web)
      └─> /openapi/* → OpenAPI specs (openapi container)
```

## Prerequisites

- Azure Subscription
- Azure CLI installed locally
- Appropriate permissions to create resources

## Step 1: Create Azure Storage Account

```bash
# Variables
RESOURCE_GROUP="horizon-platform-rg"
LOCATION="eastus"
STORAGE_ACCOUNT="horizondocs"  # Must be globally unique, lowercase, no hyphens

# Create storage account
az storage account create \
  --name $STORAGE_ACCOUNT \
  --resource-group $RESOURCE_GROUP \
  --location $LOCATION \
  --sku Standard_LRS \
  --kind StorageV2 \
  --allow-blob-public-access true
```

## Step 2: Configure Static Website Hosting

```bash
# Enable static website hosting
az storage blob service-properties update \
  --account-name $STORAGE_ACCOUNT \
  --static-website \
  --404-document 404.html \
  --index-document index.html

# Get the static website endpoint
az storage account show \
  --name $STORAGE_ACCOUNT \
  --resource-group $RESOURCE_GROUP \
  --query "primaryEndpoints.web" \
  --output tsv
```

## Step 3: Create OpenAPI Specs Container

```bash
# Create blob container for OpenAPI specs
az storage container create \
  --name openapi \
  --account-name $STORAGE_ACCOUNT \
  --public-access blob \
  --auth-mode login

# Set CORS rules to allow docs app to fetch specs
az storage cors add \
  --services b \
  --methods GET OPTIONS \
  --origins '*' \
  --allowed-headers '*' \
  --exposed-headers '*' \
  --max-age 3600 \
  --account-name $STORAGE_ACCOUNT
```

## Step 4: Configure Service Principal for GitHub Actions

```bash
# Create service principal for GitHub Actions
APP_NAME="github-actions-horizon-docs"

# Create the app registration and service principal
SP_OUTPUT=$(az ad sp create-for-rbac \
  --name $APP_NAME \
  --role "Storage Blob Data Contributor" \
  --scopes /subscriptions/$(az account show --query id -o tsv)/resourceGroups/$RESOURCE_GROUP/providers/Microsoft.Storage/storageAccounts/$STORAGE_ACCOUNT \
  --sdk-auth)

echo "Service Principal created. Save these credentials:"
echo "$SP_OUTPUT"
```

## Step 5: Configure GitHub Repository Variables

In your GitHub repository, go to Settings → Secrets and variables → Actions → Variables:

### Required Variables

Add the following repository variables:

| Variable Name | Value | Description |
|--------------|-------|-------------|
| `DOCS_STORAGE_ACCOUNT` | `horizondocs` | Storage account name |
| `DOCS_STORAGE_CONTAINER` | `openapi` | Container for OpenAPI specs |
| `AZURE_CLIENT_ID` | From SP output | Service principal client ID |
| `AZURE_TENANT_ID` | From SP output | Azure AD tenant ID |
| `AZURE_SUBSCRIPTION_ID` | From SP output | Azure subscription ID |
| `AZURE_CLOUD_TYPE` | `AzureCloud` | Azure cloud environment |

### Optional Variables (for CDN purge)

| Variable Name | Value | Description |
|--------------|-------|-------------|
| `AZURE_RESOURCE_GROUP` | `horizon-platform-rg` | Resource group name |
| `FRONTDOOR_PROFILE` | `horizon-frontdoor` | Frontdoor profile name |
| `FRONTDOOR_ENDPOINT` | `horizon-docs` | Frontdoor endpoint name |
| `FRONTDOOR_DOMAIN` | `docs.horizon.example.com` | Custom domain |

## Step 6: (Optional) Configure Azure Frontdoor

For production, it's recommended to use Azure Frontdoor for CDN, SSL, and custom domains.

```bash
# Create Frontdoor profile
FRONTDOOR_NAME="horizon-frontdoor"
ENDPOINT_NAME="horizon-docs"

az afd profile create \
  --profile-name $FRONTDOOR_NAME \
  --resource-group $RESOURCE_GROUP \
  --sku Standard_AzureFrontDoor

# Create endpoint
az afd endpoint create \
  --resource-group $RESOURCE_GROUP \
  --profile-name $FRONTDOOR_NAME \
  --endpoint-name $ENDPOINT_NAME \
  --enabled-state Enabled

# Get storage account primary endpoint
STORAGE_ENDPOINT=$(az storage account show \
  --name $STORAGE_ACCOUNT \
  --resource-group $RESOURCE_GROUP \
  --query "primaryEndpoints.web" \
  --output tsv | sed 's|https://||' | sed 's|/$||')

# Create origin group for static website
az afd origin-group create \
  --resource-group $RESOURCE_GROUP \
  --profile-name $FRONTDOOR_NAME \
  --origin-group-name "static-website" \
  --probe-request-type GET \
  --probe-protocol Https \
  --probe-interval-in-seconds 60 \
  --probe-path "/" \
  --sample-size 4 \
  --successful-samples-required 3 \
  --additional-latency-in-milliseconds 50

# Add origin
az afd origin create \
  --resource-group $RESOURCE_GROUP \
  --profile-name $FRONTDOOR_NAME \
  --origin-group-name "static-website" \
  --origin-name "storage-origin" \
  --host-name $STORAGE_ENDPOINT \
  --origin-host-header $STORAGE_ENDPOINT \
  --priority 1 \
  --weight 1000 \
  --enabled-state Enabled \
  --http-port 80 \
  --https-port 443

# Create route for static website
az afd route create \
  --resource-group $RESOURCE_GROUP \
  --profile-name $FRONTDOOR_NAME \
  --endpoint-name $ENDPOINT_NAME \
  --route-name "docs-route" \
  --origin-group "static-website" \
  --supported-protocols Https Http \
  --link-to-default-domain Enabled \
  --forwarding-protocol HttpsOnly \
  --https-redirect Enabled
```

### Configure Custom Domain (Optional)

```bash
CUSTOM_DOMAIN="docs.horizon.example.com"

# Add custom domain
az afd custom-domain create \
  --resource-group $RESOURCE_GROUP \
  --profile-name $FRONTDOOR_NAME \
  --custom-domain-name "docs-domain" \
  --host-name $CUSTOM_DOMAIN \
  --minimum-tls-version TLS12

# You'll need to add a CNAME record in your DNS:
# CNAME: docs.horizon.example.com → $ENDPOINT_NAME-xxxxx.azureedge.net
```

## Step 7: Test the Deployment

After running the GitHub Actions workflow, verify:

1. **OpenAPI Specs**:
   ```
   https://{STORAGE_ACCOUNT}.blob.core.windows.net/openapi/attachment-v1.json
   https://{STORAGE_ACCOUNT}.blob.core.windows.net/openapi/identity-v1.json
   etc.
   ```

2. **Docs Site**:
   ```
   https://{STORAGE_ACCOUNT}.z13.web.core.windows.net/
   OR (with Frontdoor)
   https://docs.horizon.example.com/
   ```

## Troubleshooting

### Specs not loading in docs app

1. Check CORS is configured on the storage account
2. Verify specs are uploaded to the correct container
3. Check browser console for CORS errors
4. Verify the `VITE_AZURE_STORAGE_BASE_URL` in workflow matches your storage account

### 404 errors on docs site

1. Verify static website is enabled on storage account
2. Check that index.html was uploaded to $web container
3. Ensure route is configured correctly if using Frontdoor

### GitHub Actions authentication fails

1. Verify service principal has "Storage Blob Data Contributor" role
2. Check that all Azure credentials are correct in GitHub variables
3. Ensure subscription ID matches where storage account was created

## Security Considerations

1. **Spec Container**: Public read access is required for the docs app to fetch specs
2. **Static Website**: Publicly accessible by design
3. **Service Principal**: Scoped to storage account only, uses OIDC (no secrets)
4. **CORS**: Configured to allow spec fetching from docs domain

## Cost Estimation

- **Azure Storage**: ~$0.02/GB/month for storage + ~$0.01/10k transactions
- **Azure Frontdoor**: Standard tier ~$35/month + data transfer costs
- **Total**: Estimated < $50/month for typical usage

## Maintenance

### Updating Specs

Specs are automatically updated when:
- Service routes or schemas change
- Workflow is manually triggered with force rebuild option

### Updating Docs App

Docs app is automatically redeployed when:
- `apps/docs/` directory changes
- Workflow is manually triggered

### Purging CDN Cache

If using Frontdoor, cache is automatically purged after deployment. Manual purge:

```bash
az afd endpoint purge \
  --resource-group $RESOURCE_GROUP \
  --profile-name $FRONTDOOR_NAME \
  --endpoint-name $ENDPOINT_NAME \
  --content-paths "/*"
```
