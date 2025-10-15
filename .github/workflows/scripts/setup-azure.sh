#!/bin/bash
#
# Azure Federated Identity Setup Script for GitHub Actions
# 
# This script sets up Azure federated identity to allow GitHub Actions workflows 
# to authenticate with Azure Container Registry without storing credentials.
#
# Usage: ./setup-azure.sh [OPTIONS]
#
# Options:
#   -s, --subscription-id SUBSCRIPTION_ID    Azure subscription ID (required)
#   -g, --resource-group RESOURCE_GROUP      Azure resource group name (required)
#   -r, --registry REGISTRY_NAME             Azure Container Registry name (required)
#   -c, --cloud CLOUD_TYPE                   Azure cloud type: AzureCloud, AzureUSGovernment (default: AzureUSGovernment)
#   --repo REPO_NAME                         GitHub repository name (default: horizon-platform)
#   --org ORGANIZATION                       GitHub organization (default: intterra-io)
#   --sp-name SERVICE_PRINCIPAL_NAME         Service principal name (default: gh-actions-REPO_NAME)
#   --branches "branch1,branch2"             Comma-separated list of branches to allow (default: main,dev)
#   --enable-pr                              Enable pull request access (default: false)
#   --dry-run                                Show commands without executing (default: false)
#   -h, --help                               Show this help message
#
# Example:
#   ./setup-azure.sh \
#     --subscription-id "12345678-1234-1234-1234-123456789012" \
#     --resource-group "my-resource-group" \
#     --registry "myregistry" \
#     --cloud "AzureUSGovernment" \
#     --branches "main,dev,staging"
#

set -euo pipefail

# Default values
REPO_NAME="horizon-platform"
ORGANIZATION="intterra-io"
BRANCHES="main,dev"
ENABLE_PR=false
DRY_RUN=false
SUBSCRIPTION_ID=""
RESOURCE_GROUP=""
REGISTRY_NAME=""
AZURE_CLOUD_TYPE="AzureUSGovernment"
SERVICE_PRINCIPAL_NAME=""
CLIENT_ID=""
TENANT_ID=""

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Print functions
print_info() {
    echo -e "${BLUE}[INFO]${NC} $1"
}

print_success() {
    echo -e "${GREEN}[SUCCESS]${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}[WARNING]${NC} $1"
}

print_error() {
    echo -e "${RED}[ERROR]${NC} $1"
}

print_help() {
    sed -n '3,30p' "$0" | sed 's/^# //g' | sed 's/^#//g'
}

# Normalize branch name for use in Azure federated credential names
# Azure credential names must match ^[A-Za-z0-9-._]{1,120}$
# This preserves branch case while removing disallowed characters.
normalize_credential_name() {
    local branch_name="$1"
    # Trim whitespace only (preserve case)
    local normalized=$(echo "$branch_name" | xargs)
    # Replace disallowed characters with hyphens
    # Allowed: A-Za-z0-9-._
    # Replace any sequence of disallowed chars with single hyphen
    normalized=$(echo "$normalized" | sed 's/[^a-zA-Z0-9._-]/-/g' | sed 's/-\+/-/g')
    # Remove leading/trailing hyphens
    normalized=$(echo "$normalized" | sed 's/^-\+//' | sed 's/-\+$//')
    # Truncate to 120 chars (leaving room for "github-" prefix)
    normalized=$(echo "$normalized" | cut -c1-112)
    echo "$normalized"
}

# Execute command with dry-run support
execute_cmd() {
    local cmd="$1"
    local description="$2"
    
    print_info "$description"
    
    if [[ "$DRY_RUN" == "true" ]]; then
        echo -e "${YELLOW}[DRY-RUN]${NC} $cmd"
        return 0
    else
        echo -e "${BLUE}[EXEC]${NC} $cmd"
        eval "$cmd"
    fi
}

# Validate prerequisites
validate_prerequisites() {
    print_info "Validating prerequisites..."
    
    # Check if Azure CLI is installed
    if ! command -v az &> /dev/null; then
        print_error "Azure CLI is not installed. Please install it first."
        exit 1
    fi
    
    # Check if jq is installed
    if ! command -v jq &> /dev/null; then
        print_error "jq is not installed. This script requires jq for JSON parsing."
        print_error "Install jq using your package manager:"
        print_error "  - Ubuntu/Debian: apt-get install jq"
        print_error "  - macOS: brew install jq"
        print_error "  - RHEL/CentOS: yum install jq"
        exit 1
    fi
    
    # Validate Azure cloud type
    case "$AZURE_CLOUD_TYPE" in
        "AzureCloud"|"AzureUSGovernment")
            print_info "Using Azure cloud type: $AZURE_CLOUD_TYPE"
            ;;
        *)
            print_error "Invalid Azure cloud type: $AZURE_CLOUD_TYPE"
            print_error "Supported values: AzureCloud, AzureUSGovernment"
            exit 1
            ;;
    esac
    
    # Check if logged into Azure
    if [[ "$DRY_RUN" == "false" ]]; then
        if ! az account show &> /dev/null; then
            print_error "Not logged into Azure. Please run 'az login' first."
            case "$AZURE_CLOUD_TYPE" in
                "AzureUSGovernment")
                    print_error "For Azure Government, use: az login --environment AzureUSGovernment"
                    ;;
                "AzureCloud")
                    print_error "For Azure Commercial, use: az login"
                    ;;
            esac
            exit 1
        fi
        
        # Verify we're logged into the correct cloud
        local current_cloud
        current_cloud=$(az cloud show --query name -o tsv 2>/dev/null || echo "")
        if [[ "$current_cloud" != "$AZURE_CLOUD_TYPE" ]]; then
            print_error "Logged into wrong Azure cloud. Current: $current_cloud, Expected: $AZURE_CLOUD_TYPE"
            case "$AZURE_CLOUD_TYPE" in
                "AzureUSGovernment")
                    print_error "Switch to Azure Government: az cloud set --name AzureUSGovernment && az login"
                    ;;
                "AzureCloud")
                    print_error "Switch to Azure Commercial: az cloud set --name AzureCloud && az login"
                    ;;
            esac
            exit 1
        fi
        
        # Set the subscription
        execute_cmd "az account set --subscription '$SUBSCRIPTION_ID'" "Setting Azure subscription"
        
        # Verify subscription
        local current_sub
        current_sub=$(az account show --query id -o tsv 2>/dev/null || echo "")
        if [[ "$current_sub" != "$SUBSCRIPTION_ID" ]]; then
            print_error "Failed to set subscription to $SUBSCRIPTION_ID"
            exit 1
        fi
    fi
    
    print_success "Prerequisites validated"
}

# Parse command line arguments
parse_args() {
    while [[ $# -gt 0 ]]; do
        case $1 in
            -s|--subscription-id)
                SUBSCRIPTION_ID="$2"
                shift 2
                ;;
            -g|--resource-group)
                RESOURCE_GROUP="$2"
                shift 2
                ;;
            -r|--registry)
                REGISTRY_NAME="$2"
                shift 2
                ;;
            -c|--cloud)
                AZURE_CLOUD_TYPE="$2"
                shift 2
                ;;
            --repo)
                REPO_NAME="$2"
                shift 2
                ;;
            --org)
                ORGANIZATION="$2"
                shift 2
                ;;
            --sp-name)
                SERVICE_PRINCIPAL_NAME="$2"
                shift 2
                ;;
            --branches)
                BRANCHES="$2"
                shift 2
                ;;
            --enable-pr)
                ENABLE_PR=true
                shift
                ;;
            --dry-run)
                DRY_RUN=true
                shift
                ;;
            -h|--help)
                print_help
                exit 0
                ;;
            *)
                print_error "Unknown option: $1"
                print_help
                exit 1
                ;;
        esac
    done
    
    # Set default service principal name if not provided
    if [[ -z "$SERVICE_PRINCIPAL_NAME" ]]; then
        SERVICE_PRINCIPAL_NAME="gh-actions-${REPO_NAME}"
    fi
    
    # Validate required parameters
    if [[ -z "$SUBSCRIPTION_ID" ]]; then
        print_error "Subscription ID is required. Use --subscription-id"
        exit 1
    fi
    
    if [[ -z "$RESOURCE_GROUP" ]]; then
        print_error "Resource group is required. Use --resource-group"
        exit 1
    fi
    
    if [[ -z "$REGISTRY_NAME" ]]; then
        print_error "Registry name is required. Use --registry"
        exit 1
    fi
}

# Create or update service principal
setup_service_principal() {
    print_info "Setting up service principal: $SERVICE_PRINCIPAL_NAME"
    
    local scope="/subscriptions/$SUBSCRIPTION_ID/resourceGroups/$RESOURCE_GROUP/providers/Microsoft.ContainerRegistry/registries/$REGISTRY_NAME"
    
    # Check if service principal already exists
    local existing_sp=""
    if [[ "$DRY_RUN" == "false" ]]; then
        existing_sp=$(az ad sp list --display-name "$SERVICE_PRINCIPAL_NAME" --query "[0].appId" -o tsv 2>/dev/null || echo "")
    fi
    
    if [[ -n "$existing_sp" && "$existing_sp" != "null" ]]; then
        print_warning "Service principal '$SERVICE_PRINCIPAL_NAME' already exists with Client ID: $existing_sp"
        CLIENT_ID="$existing_sp"
        
        # Get tenant ID for existing service principal
        if [[ "$DRY_RUN" == "false" ]]; then
            TENANT_ID=$(az account show --query tenantId -o tsv 2>/dev/null || echo "")
            if [[ -z "$TENANT_ID" ]]; then
                print_error "Failed to get tenant ID for existing service principal"
                exit 1
            fi
        else
            TENANT_ID="<TENANT_ID_PLACEHOLDER>"
        fi
        
        # Ensure it has the correct role assignment
        if [[ "$DRY_RUN" == "false" ]]; then
            print_info "Checking AcrPush role assignment..."
            # Check if role assignment already exists
            local existing_role
            existing_role=$(az role assignment list --assignee "$CLIENT_ID" --scope "$scope" --role "AcrPush" --query "[0].roleDefinitionName" -o tsv 2>/dev/null || echo "")
            
            if [[ "$existing_role" == "AcrPush" ]]; then
                print_info "AcrPush role assignment already exists"
            else
                print_info "Creating AcrPush role assignment..."
                if ! az role assignment create --assignee "$CLIENT_ID" --role "AcrPush" --scope "$scope"; then
                    print_error "Failed to create role assignment. Check permissions and scope."
                    exit 1
                fi
                print_success "AcrPush role assignment created"
            fi
        else
            execute_cmd "az role assignment create --assignee '$CLIENT_ID' --role 'AcrPush' --scope '$scope'" \
                       "Ensuring AcrPush role assignment"
        fi
    else
        # Create new service principal
        print_info "Creating new service principal..."
        
        if [[ "$DRY_RUN" == "false" ]]; then
            local sp_output
            sp_output=$(az ad sp create-for-rbac \
                --name "$SERVICE_PRINCIPAL_NAME" \
                --role "AcrPush" \
                --scopes "$scope" \
                --query "{clientId: appId, tenantId: tenant, subscriptionId: '$SUBSCRIPTION_ID'}" \
                -o json)
            
            CLIENT_ID=$(echo "$sp_output" | jq -r '.clientId')
            TENANT_ID=$(echo "$sp_output" | jq -r '.tenantId')
            
            print_success "Service principal created successfully"
            echo "Client ID: $CLIENT_ID"
            echo "Tenant ID: $TENANT_ID"
            echo "Subscription ID: $SUBSCRIPTION_ID"
        else
            execute_cmd "az ad sp create-for-rbac --name '$SERVICE_PRINCIPAL_NAME' --role 'AcrPush' --scopes '$scope'" \
                       "Creating service principal"
            CLIENT_ID="<CLIENT_ID_PLACEHOLDER>"
            TENANT_ID="<TENANT_ID_PLACEHOLDER>"
        fi
    fi
}

# Setup federated identity credentials
setup_federated_credentials() {
    print_info "Setting up federated identity credentials..."
    
    local repo_path="${ORGANIZATION}/${REPO_NAME}"
    
    # Convert comma-separated branches to array
    IFS=',' read -ra BRANCH_ARRAY <<< "$BRANCHES"
    
    # Create federated credential for each branch
    for branch in "${BRANCH_ARRAY[@]}"; do
        # Trim whitespace from branch name
        branch=$(echo "$branch" | xargs)
        
        # Normalize branch name for Azure credential name (Azure has strict naming rules)
        local normalized_branch=$(normalize_credential_name "$branch")
        local cred_name="github-${normalized_branch}"
        
        # Use original branch name in subject (GitHub Actions expects exact branch name)
        local subject="repo:${repo_path}:ref:refs/heads/${branch}"
        
        if [[ "$DRY_RUN" == "false" ]]; then
            print_info "Creating federated credential for branch: $branch (credential name: $cred_name)"
            
            # Check if credential already exists
            local existing_cred
            existing_cred=$(az ad app federated-credential list --id "$CLIENT_ID" --query "[?name=='$cred_name'].name | [0]" -o tsv 2>/dev/null || echo "")
            
            if [[ "$existing_cred" == "$cred_name" ]]; then
                print_info "Federated credential '$cred_name' already exists"
            else
                if ! az ad app federated-credential create --id "$CLIENT_ID" --parameters "{
                    \"name\": \"$cred_name\",
                    \"issuer\": \"https://token.actions.githubusercontent.com\",
                    \"subject\": \"$subject\",
                    \"description\": \"GitHub Actions $branch branch\",
                    \"audiences\": [\"api://AzureADTokenExchange\"]
                }"; then
                    print_error "Failed to create federated credential for branch '$branch'. Check permissions and configuration."
                    exit 1
                fi
                print_success "Created federated credential for branch: $branch"
            fi
        else
            execute_cmd "az ad app federated-credential create --id '$CLIENT_ID' --parameters '{
                \"name\": \"$cred_name\",
                \"issuer\": \"https://token.actions.githubusercontent.com\",
                \"subject\": \"$subject\",
                \"description\": \"GitHub Actions $branch branch\",
                \"audiences\": [\"api://AzureADTokenExchange\"]
            }'" "Creating federated credential for branch: $branch"
        fi
    done
    
    # Create federated credential for pull requests if enabled
    if [[ "$ENABLE_PR" == "true" ]]; then
        local pr_subject="repo:${repo_path}:pull_request"
        local cred_name="github-pr"
        
        if [[ "$DRY_RUN" == "false" ]]; then
            print_info "Creating federated credential for pull requests"
            
            # Check if credential already exists
            local existing_cred
            existing_cred=$(az ad app federated-credential list --id "$CLIENT_ID" --query "[?name=='$cred_name'].name | [0]" -o tsv 2>/dev/null || echo "")
            
            if [[ "$existing_cred" == "$cred_name" ]]; then
                print_info "Federated credential '$cred_name' already exists"
            else
                if ! az ad app federated-credential create --id "$CLIENT_ID" --parameters "{
                    \"name\": \"$cred_name\",
                    \"issuer\": \"https://token.actions.githubusercontent.com\",
                    \"subject\": \"$pr_subject\",
                    \"description\": \"GitHub Actions pull requests\",
                    \"audiences\": [\"api://AzureADTokenExchange\"]
                }"; then
                    print_error "Failed to create federated credential for pull requests. Check permissions and configuration."
                    exit 1
                fi
                print_success "Created federated credential for pull requests"
            fi
        else
            execute_cmd "az ad app federated-credential create --id '$CLIENT_ID' --parameters '{
                \"name\": \"$cred_name\",
                \"issuer\": \"https://token.actions.githubusercontent.com\",
                \"subject\": \"$pr_subject\",
                \"description\": \"GitHub Actions pull requests\",
                \"audiences\": [\"api://AzureADTokenExchange\"]
            }'" "Creating federated credential for pull requests"
        fi
    fi
}

# Generate GitHub repository configuration
generate_github_config() {
    print_info "Generating GitHub repository configuration..."
    
    # Determine ACR domain and environment suffix based on cloud type
    local acr_domain
    local env_suffix
    local cloud_display_name
    
    case "$AZURE_CLOUD_TYPE" in
        "AzureCloud")
            acr_domain="azurecr.io"
            env_suffix=""
            cloud_display_name="Azure Commercial"
            ;;
        "AzureUSGovernment")
            acr_domain="azurecr.us"
            env_suffix=""
            cloud_display_name="Azure Government"
            ;;
        *)
            print_error "Unsupported Azure cloud type: $AZURE_CLOUD_TYPE"
            exit 1
            ;;
    esac
    
    echo
    print_success "=== GitHub Repository Variables ==="
    echo "Add these variables to your GitHub repository:"
    echo "Repository: https://github.com/${ORGANIZATION}/${REPO_NAME}/settings/variables/actions"
    echo
    echo "AZURE_CLIENT_ID${env_suffix}: $CLIENT_ID"
    echo "AZURE_TENANT_ID${env_suffix}: $TENANT_ID"
    echo "AZURE_SUBSCRIPTION_ID${env_suffix}: $SUBSCRIPTION_ID"
    echo "AZURE_CLOUD_TYPE${env_suffix}: $AZURE_CLOUD_TYPE"
    echo "ACR${env_suffix}_SHORT_PATH: $REGISTRY_NAME"
    echo "ACR${env_suffix}_FULL_PATH: ${REGISTRY_NAME}.${acr_domain}"
    echo
    
    print_success "=== Configuration Summary ==="
    echo "Organization: $ORGANIZATION"
    echo "Repository: $REPO_NAME"
    echo "Azure Cloud: $cloud_display_name ($AZURE_CLOUD_TYPE)"
    echo "Service Principal: $SERVICE_PRINCIPAL_NAME"
    echo "Registry: $REGISTRY_NAME.${acr_domain}"
    echo "Allowed branches: $BRANCHES"
    echo "Pull request access: $ENABLE_PR"
    echo
}

# Main execution
main() {
    print_info "Starting Azure Federated Identity Setup"
    
    parse_args "$@"
    
    if [[ "$DRY_RUN" == "true" ]]; then
        print_warning "DRY RUN MODE - Commands will be displayed but not executed"
    fi
    
    validate_prerequisites
    setup_service_principal
    setup_federated_credentials
    generate_github_config
    
    print_success "Azure federated identity setup completed!"
    
    if [[ "$DRY_RUN" == "false" ]]; then
        print_info "Next steps:"
        echo "1. Add the repository variables to GitHub (shown above)"
        echo "2. Test the workflow to ensure authentication works"
        echo "3. Monitor the GitHub Actions logs for any issues"
    fi
}

# Run main function with all arguments
main "$@"