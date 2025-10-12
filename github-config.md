**Variables** (Go to: `https://github.com/intterra-io/horizon-platform/settings/variables/actions`)

| Variable Name                      | Example Value                          | Description                                                   |
| ---------------------------------- | -------------------------------------- | ------------------------------------------------------------- |
| `APP_ID`                           | `2102162`                              | Your GitHub App ID (found in app settings)                    |
| `AZURE_CLIENT_ID_COMMERCIAL`       | `ae2f7faf-f175-4199-b6b8-19c5009d5167` | Azure Client ID for commercial cloud                          |
| `AZURE_CLIENT_ID_PUBLIC`           | `007a4f9f-98ac-4fda-bfab-9232a1870841` | Azure Client ID for public cloud                              |
| `AZURE_TENANT_ID_COMMERCIAL`       | `dd58f16c-b85a-4d66-99e1-f86905453853` | Azure Tenant ID for commercial cloud                          |
| `AZURE_TENANT_ID_PUBLIC`           | `dd58f16c-b85a-4d66-99e1-f86905453853` | Azure Tenant ID for public cloud                              |
| `AZURE_SUBSCRIPTION_ID_COMMERCIAL` | `aab00dd1-a61d-4ecc-9010-e1b43ef16c9f` | Azure Subscription ID for commercial cloud                    |
| `AZURE_SUBSCRIPTION_ID_PUBLIC`     | `b055ea98-fdc4-4ec8-a599-67b1b6f88fe2` | Azure Subscription ID for public cloud                        |
| `ACR_COMMERCIAL_SHORT_PATH`        | `identitySvcDev`                       | Commercial Azure Container Registry short name                |
| `ACR_COMMERCIAL_FULL_PATH`         | `identitysvcdev.azurecr.io`            | Commercial Azure Container Registry full path                 |
| `ACR_PUBLIC_SHORT_PATH`            | `publicfeacrdev01`                     | Public Azure Container Registry short name                    |
| `ACR_PUBLIC_FULL_PATH`             | `publicfeacrdev01.azurecr.io`          | Public Azure Container Registry full path                     |
| `NODE_ENV_IDENTITY`                | `production`                           | Node environment for the identity service                     |
| `NODE_ENV_INCIDENT`                | `production`                           | Node environment for the incident service                     |
| `NODE_ENV_PUBLIC_USERS`            | `production`                           | Node environment for public_users service                     |
| `PARTNER_USERS_CSV`                | `lalittecharch`                        | CSV list of members of the Partner Tech Lead team (no @ sign) |
| `INTERNAL_USERS_CSV`               | `jspradlin-intterra,tomeldar`          | CSV list of members of the Internal Lead team (no @ sign)     |
| `PARTNER_TEAM_SLUG`                | `capital-numbers-tl-backend`           | Slug of the Partner Tech Lead team                            |
| `INTERNAL_TEAM_SLUG`               | `intterra-tech-leads`                  | Slug of the Internal Lead team                                |
| `PTL_ASSIGNEE_FALLBACK`            | `lalittecharch`                        | Default PTL if no individual reviewer can be inferred         |
| `IL_ASSIGNEE_FALLBACK`             | `jspradlin-intterra`                   | Default IL if no individual reviewer can be inferred          |

**Secrets** (Go to: `https://github.com/intterra-io/horizon-platform/settings/secrets/actions`)

| Secret Name       | Value                                  | Description                            |
| ----------------- | -------------------------------------- | -------------------------------------- |
| `APP_PRIVATE_KEY` | `-----BEGIN RSA PRIVATE KEY-----\n...` | Contents of the downloaded `.pem` file |

# Secrets to remove
    ACR_COMMERCIAL_FULL_PATH
    ACR_COMMERCIAL_SHORT_PATH
    ACR_IDENTITY_SHORT_PATH
    ACR_INCIDENT_SHORT_PATH
    ACR_NAME_EXAMPLE
    ACR_NAME_IDENTITY
    ACR_NAME_INCIDENT
    ACR_NAME_PUBLIC
    ACR_PUBLIC_FULL_PATH
    ACR_PUBLIC_SHORT_PATH
    ACR_SHORT_PATH_PUBLIC
    AZURE_CLIENT_ID
    AZURE_CLIENT_ID_PUBLIC
    AZURE_CLIENT_SECRET
    AZURE_CLIENT_SECRET_PUBLIC
    AZURE_SUBSCRIPTION_ID
    AZURE_SUBSCRIPTION_ID_PUBLIC
    AZURE_TENANT_ID
    AZURE_TENANT_ID_PUBLIC
    DEV_AKS
    DEV_AKS_PUBLIC
    GH_PAT
    GIT_BRANCH_PUBLIC
    HORIZON_PAT
    IDENTITYSEV
    IDENTITY_IMAGE
    IMAGE_NAME_IDENTITY
    NODE_ENV_IDENTITY
    NODE_ENV_INCIDENT
    NODE_ENV_PUBLIC
    PUBLIC_PAT
    RG_DEV
    RG_DEV_PUBLIC

# Variables to Remove
    ACR_NAME
    ACS_CONNECTION_STRING
    ACS_EMAIL_SENDER
    ACS_SMS_SENDER_PHONE
    ALLOWED_ORIGINS
    EXTERNALAUTH_API_KEY
    EXTERNALAUTH_BASE_URL
    EXTERNALAUTH_CLIENT_ID
    EXTERNALAUTH_CLIENT_SECRET
    EXTERNALAUTH_REDIRECT_URI
    JWT_EXPIRES_IN
    JWT_SECRET
    NODE_ENV_EXAMPLE
    PG_CONN_EXAMPLE
    PG_CONN_IDENTITY
    PORT_EXAMPLE
    PORT_IDENTITY
    