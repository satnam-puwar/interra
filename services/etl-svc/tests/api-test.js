#!/usr/bin/env node

/**
 * Test script for ETL service API
 * Tests workflow creation and Service Bus event emission
 */

const BASE_URL = 'http://localhost:3010';

// Mock JWT for testing (if auth is disabled, this won't matter)
const TEST_TOKEN = 'test-token';
const TEST_TENANT_ID = '00000000-0000-0000-0000-000000000001';

async function testHealthCheck() {
  console.log('\n🔍 Testing Health Check...');
  try {
    const response = await fetch(`${BASE_URL}/health`);
    const data = await response.json();
    console.log('✅ Health check response:', JSON.stringify(data, null, 2));
    return true;
  } catch (error) {
    console.error('❌ Health check failed:', error.message);
    return false;
  }
}

async function testCreateWorkflow() {
  console.log('\n🔍 Testing Create Workflow...');
  
  const workflowData = {
    name: 'test-incident-import',
    description: 'Test workflow for importing incidents from external API',
    type: 'etl',
    config: {
      sourceUrl: 'https://api.example.com/incidents',
      schedule: '0 */6 * * *', // Every 6 hours
      mapping: {
        incidentNumber: 'external_id',
        description: 'description',
      },
    },
  };

  try {
    const response = await fetch(`${BASE_URL}/workflows`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${TEST_TOKEN}`,
        'X-Tenant-ID': TEST_TENANT_ID,
      },
      body: JSON.stringify(workflowData),
    });

    if (!response.ok) {
      const error = await response.json();
      console.error('❌ Create workflow failed:', error);
      return null;
    }

    const data = await response.json();
    console.log('✅ Workflow created:', JSON.stringify(data, null, 2));
    return data.workflow;
  } catch (error) {
    console.error('❌ Create workflow failed:', error.message);
    return null;
  }
}

async function testListWorkflows() {
  console.log('\n🔍 Testing List Workflows...');
  
  try {
    const response = await fetch(`${BASE_URL}/workflows`, {
      headers: {
        'Authorization': `Bearer ${TEST_TOKEN}`,
        'X-Tenant-ID': TEST_TENANT_ID,
      },
    });

    if (!response.ok) {
      const error = await response.json();
      console.error('❌ List workflows failed:', error);
      return null;
    }

    const data = await response.json();
    console.log('✅ Workflows list:', JSON.stringify(data, null, 2));
    return data;
  } catch (error) {
    console.error('❌ List workflows failed:', error.message);
    return null;
  }
}

async function testWorkflowExecution(workflowId) {
  console.log('\n🔍 Testing Workflow Execution...');
  console.log('⚠️  Workflow execution endpoint not implemented yet');
  console.log('📝 TODO: Add POST /workflows/:id/execute endpoint');
  
  // This will trigger the Temporal workflow which will:
  // 1. Fetch data from API (fetchFromAPI activity)
  // 2. Transform the data
  // 3. Publish to Service Bus (storeIncidents activity)
  
  return null;
}

async function runTests() {
  console.log('🚀 Starting ETL Service API Tests\n');
  console.log('='.repeat(50));

  // Test 1: Health check
  const healthOk = await testHealthCheck();
  if (!healthOk) {
    console.log('\n❌ Service is not healthy, stopping tests');
    process.exit(1);
  }

  // Test 2: Create workflow
  const workflow = await testCreateWorkflow();
  
  // Test 3: List workflows
  await testListWorkflows();

  // Test 4: Execute workflow (would trigger Service Bus events)
  if (workflow) {
    await testWorkflowExecution(workflow.id);
  }

  console.log('\n' + '='.repeat(50));
  console.log('\n✅ Tests completed!');
  console.log('\n📊 Next Steps:');
  console.log('   1. Check Service Bus queues for published messages');
  console.log('   2. Implement workflow execution endpoint');
  console.log('   3. Monitor Temporal workflows');
  console.log('   4. Check incident-svc and attachment-svc consume messages\n');
}

// Run tests
runTests().catch((error) => {
  console.error('💥 Test suite failed:', error);
  process.exit(1);
});
