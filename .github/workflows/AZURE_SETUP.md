# Azure Federated Identity Setup for GitHub Actions

This document describes how to set up Azure federated identity to allow the GitHub Actions workflow to authenticate with Azure Container Registry without storing credentials.

## Prerequisites

- Azure CLI installed and configured
- GitHub repository with Actions enabled
- Azure subscription with permissions to create service principals and federated credentials

## Setup Steps

### 1. Create Service Principal

```bash
# Create a service principal for GitHub Actions - subscription
az ad sp create-for-rbac \
  --name "gh-actions-<REPO_NAME>" \
  --role "AcrPush" \
  --scopes "/subscriptions/<SUBSCRIPTION_ID>/resourceGroups/<RESOURCE_GROUP>/providers/Microsoft.ContainerRegistry/registries/<REGISTRY_NAME>" \
  --json-auth
```

Note the output values for `clientId`, `subscriptionId`, and `tenantId`.

### 2. Add Federated Identity Credential

```bash
# Get the service principal object ID
SP_OBJECT_ID=$(az ad sp show --id <CLIENT_ID> --query id -o tsv)

# Create federated identity credential for main branch
az ad app federated-credential create \
  --id <CLIENT_ID> \
  --parameters '{
    "name": "github-main",
    "issuer": "https://token.actions.githubusercontent.com",
    "subject": "repo:intterra-io/<REPO_NAME>:ref:refs/heads/main",
    "description": "GitHub Actions main branch",
    "audiences": ["api://AzureADTokenExchange"]
  }'

# Create federated identity credential for dev branch
az ad app federated-credential create \
  --id <CLIENT_ID> \
  --parameters '{
    "name": "github-dev",
    "issuer": "https://token.actions.githubusercontent.com",
    "subject": "repo:intterra-io/<REPO_NAME>:ref:refs/heads/dev",
    "description": "GitHub Actions dev branch",
    "audiences": ["api://AzureADTokenExchange"]
  }'

# Note: Wildcards are not supported in subjects. Create separate credentials for each branch:
# For additional branches, repeat the above command with different names and subjects:
# - "subject": "repo:intterra-io/<REPO_NAME>:ref:refs/heads/staging"
# - "subject": "repo:intterra-io/<REPO_NAME>:ref:refs/heads/feature-xyz"

# Create federated identity credential for pull requests (optional)
az ad app federated-credential create \
  --id <CLIENT_ID> \
  --parameters '{
    "name": "github-pr",
    "issuer": "https://token.actions.githubusercontent.com",
    "subject": "repo:intterra-io/<REPO_NAME>:pull_request",
    "description": "GitHub Actions pull requests",
    "audiences": ["api://AzureADTokenExchange"]
  }'
```

### 3. Configure GitHub Repository Variables

In your GitHub repository, go to Settings > Secrets and variables > Actions, and add these **Repository variables**:

For **public services** (required for public environment deployments):

- `AZURE_CLIENT_ID_PUBLIC`: The `clientId` from step 1
- `AZURE_TENANT_ID_PUBLIC`: The `tenantId` from step 1
- `AZURE_SUBSCRIPTION_ID_PUBLIC`: The `subscriptionId` from step 1
- `ACR_PUBLIC_SHORT_PATH`: Registry name only (e.g., `publicfeacrdev01`)
- `ACR_PUBLIC_FULL_PATH`: Full registry login server (e.g., `publicfeacrdev01.azurecr.io`)

For **commercial services** (required for commercial environment deployments):

- `AZURE_CLIENT_ID_COMMERCIAL`: The `clientId` from step 1
- `AZURE_TENANT_ID_COMMERCIAL`: The `tenantId` from step 1
- `AZURE_SUBSCRIPTION_ID_COMMERCIAL`: The `subscriptionId` from step 1
- `ACR_COMMERCIAL_SHORT_PATH`: Registry name only (e.g., `commercialacr`)
- `ACR_COMMERCIAL_FULL_PATH`: Full registry login server (e.g., `commercialacr.azurecr.io`)

> **Note**: You need to run the setup script separately for each environment (public/commercial) with the appropriate Azure subscription and resource group. Each environment requires its own service principal and federated identity configuration.

### 4. Verify ACR Permissions

Ensure the service principal has the necessary permissions on the Azure Container Registry:

```bash
# Assign AcrPush role to the service principal
az role assignment create \
  --assignee <CLIENT_ID> \
  --role "AcrPush" \
  --scope "/subscriptions/<SUBSCRIPTION_ID>/resourceGroups/<RESOURCE_GROUP>/providers/Microsoft.ContainerRegistry/registries/<REGISTRY_NAME>"
```

## Workflow Features

The created workflow includes:

- **Triggers**: Runs on push to main/develop branches, tags, and pull requests
- **Multi-platform builds**: Builds for both AMD64 and ARM64 architectures
- **Smart tagging**:
  - `latest` for main branch
  - Branch names for feature branches
  - Semantic versioning for tags
  - SHA-based tags for traceability
- **Build caching**: Uses GitHub Actions cache to speed up builds
- **Security**: Uses federated identity (no stored credentials)

## Troubleshooting

### Common Issues

1. **Authentication fails**: Verify the federated identity credentials are correctly configured and the subject matches your repository path.

2. **Permission denied**: Ensure the service principal has `AcrPush` role on the container registry.

3. **Build fails**: Check that the Dockerfile is valid and all dependencies are available.

### Validating OIDC Setup

#### Test via GitHub Actions (Recommended)

Create a test workflow to validate federated authentication:

```yaml
# .github/workflows/test-azure-auth.yml
name: Test Azure OIDC Authentication
on: workflow_dispatch

jobs:
  test-azure-auth:
    runs-on: ubuntu-latest
    permissions:
      id-token: write
      contents: read
    steps:
      - name: Azure Login using OIDC
        uses: azure/login@v2
        with:
          # For public environment - use _PUBLIC suffix
          client-id: ${{ vars.AZURE_CLIENT_ID_PUBLIC }}
          tenant-id: ${{ vars.AZURE_TENANT_ID_PUBLIC }}
          subscription-id: ${{ vars.AZURE_SUBSCRIPTION_ID_PUBLIC }}
          # For commercial environment - use _COMMERCIAL suffix instead
          # client-id: ${{ vars.AZURE_CLIENT_ID_COMMERCIAL }}
          # tenant-id: ${{ vars.AZURE_TENANT_ID_COMMERCIAL }}
          # subscription-id: ${{ vars.AZURE_SUBSCRIPTION_ID_COMMERCIAL }}

      - name: Verify Azure access
        run: |
          echo "Testing Azure CLI access..."
          az account show

      - name: Test ACR access
        run: |
          echo "Testing ACR access..."
          # For public environment
          az acr login --name ${{ vars.ACR_PUBLIC_SHORT_PATH }}
          # For commercial environment - use this instead:
          # az acr login --name ${{ vars.ACR_COMMERCIAL_SHORT_PATH }}
          echo "✅ Successfully authenticated to ACR"
```

Run this workflow manually to verify your OIDC configuration works correctly.

#### Local Testing (Alternative)

For local validation without using secrets:

```bash
# Interactive device login (no secrets required)
az login --use-device-code

# Test ACR access locally
az acr login --name publicfeacrdev01

# List federated credentials to verify setup
az ad app federated-credential list --id <CLIENT_ID>

# Logout when done
az logout
```

## Security Considerations

- Federated identity eliminates the need to store long-lived credentials
- The workflow only has permissions to push to ACR, not broader Azure access
- Credentials are scoped to specific GitHub repository and branches
- All authentication is handled through OpenID Connect (OIDC)

## Automated Setup Script

For easier setup across multiple Azure subscriptions, use the provided automation script:

### Script Location

```bash
.github/workflows/scripts/setup-azure.sh
```

### Prerequisites for Script

- Azure CLI installed and authenticated (`az login`)
- `jq` command-line JSON processor installed
- Bash shell environment
- Permissions to create service principals and federated credentials in Azure

### Basic Usage

```bash
# Navigate to repository root
cd /path/to/horizon-platform

# Make script executable (if not already)
chmod +x .github/workflows/scripts/setup-azure.sh

# Basic setup for commercial cloud
./.github/workflows/scripts/setup-azure.sh \
  --subscription-id "12345678-1234-1234-1234-123456789012" \
  --resource-group "commercial-rg" \
  --registry "commercialacr"

# Setup for public cloud with custom branches
./.github/workflows/scripts/setup-azure.sh \
  --subscription-id "87654321-4321-4321-4321-210987654321" \
  --resource-group "public-rg" \
  --registry "publicacr" \
  --branches "main,dev" \
  --enable-pr
```

### Script Options

| Option              | Description                              | Default                |
| ------------------- | ---------------------------------------- | ---------------------- |
| `--subscription-id` | Azure subscription ID (required)         | -                      |
| `--resource-group`  | Azure resource group name (required)     | -                      |
| `--registry`        | Azure Container Registry name (required) | -                      |
| `--repo`            | GitHub repository name                   | `horizon-platform`     |
| `--org`             | GitHub organization                      | `intterra-io`          |
| `--sp-name`         | Service principal name                   | `gh-actions-REPO_NAME` |
| `--branches`        | Comma-separated list of allowed branches | `main,dev`             |
| `--enable-pr`       | Enable pull request access               | `false`                |
| `--dry-run`         | Preview commands without executing       | `false`                |
| `--help`            | Show help message                        | -                      |

### Example: Multi-Environment Setup

```bash
# Commercial cloud environment
./.github/workflows/scripts/setup-azure.sh \
  --subscription-id "aab00dd1-a61d-4ecc-9010-e1b43ef16c9f" \
  --resource-group "dev-app" \
  --registry "identitySvcDev" \
  --sp-name "gh-actions-horizon-commercial" \
  --branches "main,dev" \
  --enable-pr

# Public cloud environment
./.github/workflows/scripts/setup-azure.sh \
  --subscription-id "b055ea98-fdc4-4ec8-a599-67b1b6f88fe2" \
  --resource-group "dev-public" \
  --registry "publicfeacrdev01" \
  --sp-name "gh-actions-horizon-public" \
  --branches "main,dev" \
  --enable-pr
```

### Testing the Setup

Use dry-run mode to preview what the script will do:

```bash
./.github/workflows/scripts/setup-azure.sh \
  --subscription-id "your-subscription-id" \
  --resource-group "your-rg" \
  --registry "your-registry" \
  --dry-run
```

### Script Output

The script will:

1. **Validate prerequisites** (Azure CLI, authentication, permissions)
2. **Create or update service principal** with AcrPush permissions
3. **Configure federated identity credentials** for specified branches
4. **Display GitHub repository variables** to add to your repository

Example output:

```
=== GitHub Repository Variables ===
Add these variables to your GitHub repository:
Repository: https://github.com/intterra-io/horizon-platform/settings/variables/actions

# VALUES FOR THE PUBLIC Subscription
AZURE_CLIENT_ID_PUBLIC: 12345678-1234-1234-1234-123456789012
AZURE_TENANT_ID_PUBLIC: 87654321-4321-4321-4321-210987654321
AZURE_SUBSCRIPTION_ID_PUBLIC: abcdefab-cdef-abcd-efab-123456789012


# VALUES FOR THE COMMERCIAL Subscription
AZURE_CLIENT_ID_COMMERCIAL: 12345678-1234-1234-1234-123456789012
AZURE_TENANT_ID_COMMERCIAL: 87654321-4321-4321-4321-210987654321
AZURE_SUBSCRIPTION_ID_COMMERCIAL: abcdefab-cdef-abcd-efab-123456789012
```

### Adding Variables to GitHub

After running the script, add the displayed variables to your GitHub repository:

1. Go to `https://github.com/intterra-io/horizon-platform/settings/variables/actions`
2. Click **"New repository variable"** for each variable
3. Copy the variable name and value from the script output

### Troubleshooting Script Issues

**Permission denied:**

```bash
# Ensure you have the required Azure permissions
az role assignment list --assignee $(az account show --query user.name -o tsv) --all
```

**Service principal already exists:**

- The script handles existing service principals gracefully
- It will update permissions and federated credentials as needed

**Federated credential conflicts:**

- The script uses `|| true` to ignore conflicts from existing credentials
- Delete existing credentials if you need to recreate them:
  ```bash
  az ad app federated-credential list --id <CLIENT_ID>
  az ad app federated-credential delete --id <CLIENT_ID> --federated-credential-id <CRED_ID>
  ```
