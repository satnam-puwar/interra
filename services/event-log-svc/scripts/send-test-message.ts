#!/usr/bin/env ts-node
/**
 * Test script to send messages to Azure Service Bus topic
 *
 * Usage:
 *   npx tsx services/event-log-svc/scripts/send-test-message.ts
 *
 * Or with custom values:
 *   AZURE_SERVICE_BUS_CONNECTION_STRING="your-connection-string" \
 *   npx tsx services/event-log-svc/scripts/send-test-message.ts
 */

import { ServiceBusClient } from '@azure/service-bus';
import { v4 as uuidv4 } from 'uuid';
import type { CreateLogMessage } from '../adapters/messaging/schemas/create-log-message.schema';

// Configuration - override with environment variables
const config = {
  connectionString:
    process.env.AZURE_SERVICE_BUS_CONNECTION_STRING ??
    'Endpoint=sb://your-namespace.servicebus.windows.net/;SharedAccessKeyName=your-policy;SharedAccessKey=your-key',
  topicName: process.env.AZURE_SERVICE_BUS_TOPIC_NAME ?? 'eventlog.createLogRequest',
};

// Sample test messages
const testMessages: Record<string, CreateLogMessage> = {
  basic: {
    userId: '123e4567-e89b-12d3-a456-426614174000',
    tenantId: '123e4567-e89b-12d3-a456-426614174001',
    service: 'identity-svc',
    eventType: 'user.login',
    eventData: {
      username: 'test.user@example.com',
      loginMethod: 'password',
      success: true,
    },
    occurredAt: new Date().toISOString(),
  },

  withPII: {
    userId: '123e4567-e89b-12d3-a456-426614174000',
    tenantId: '123e4567-e89b-12d3-a456-426614174001',
    service: 'identity-svc',
    eventType: 'user.registration',
    eventData: {
      email: 'john.doe@example.com',
      firstName: 'John',
      lastName: 'Doe',
      phone: '+1-555-0123',
      ssn: '123-45-6789', // Sensitive PII
      address: {
        street: '123 Main St',
        city: 'Springfield',
        state: 'IL',
        zipCode: '62701',
      },
      ipAddress: '192.168.1.100',
      timestamp: new Date().toISOString(),
    },
    correlationId: uuidv4(),
    sessionId: `session-${Date.now()}`,
    ipAddress: '192.168.1.100',
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    occurredAt: new Date().toISOString(),
  },

  incidentCreated: {
    userId: '123e4567-e89b-12d3-a456-426614174002',
    tenantId: '123e4567-e89b-12d3-a456-426614174001',
    service: 'incident-svc',
    eventType: 'incident.created',
    eventData: {
      incidentId: uuidv4(),
      title: 'Structure Fire - 456 Oak Avenue',
      type: 'fire',
      severity: 'high',
      location: {
        latitude: 39.7817,
        longitude: -89.6501,
        address: '456 Oak Avenue, Springfield, IL 62701',
      },
      reportedBy: {
        name: 'Jane Smith',
        phone: '+1-555-0199',
        email: 'jane.smith@example.com',
      },
      description: 'Residential structure fire with possible occupants inside',
      unitsDispatched: ['Engine 5', 'Ladder 2', 'Medic 3'],
      priority: 1,
    },
    correlationId: uuidv4(),
    sessionId: `session-${Date.now()}`,
    ipAddress: '192.168.1.101',
    userAgent: 'InTTerra-Mobile-App/2.1.0 (iOS 16.5)',
    occurredAt: new Date().toISOString(),
  },

  dataExport: {
    userId: '123e4567-e89b-12d3-a456-426614174003',
    tenantId: '123e4567-e89b-12d3-a456-426614174001',
    service: 'compliance-svc',
    eventType: 'data.export.requested',
    eventData: {
      requestId: uuidv4(),
      requestType: 'gdpr_data_portability',
      subjectUserId: '123e4567-e89b-12d3-a456-426614174000',
      subjectEmail: 'john.doe@example.com',
      dataTypes: ['profile', 'activity_logs', 'incident_records'],
      format: 'json',
      dateRange: {
        from: '2024-01-01T00:00:00Z',
        to: '2025-11-04T00:00:00Z',
      },
      legalBasis: 'GDPR Article 20 - Right to Data Portability',
    },
    correlationId: uuidv4(),
    sessionId: `session-${Date.now()}`,
    ipAddress: '192.168.1.102',
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
    occurredAt: new Date().toISOString(),
  },

  errorEvent: {
    userId: '123e4567-e89b-12d3-a456-426614174004',
    tenantId: '123e4567-e89b-12d3-a456-426614174001',
    service: 'notification-svc',
    eventType: 'notification.failed',
    eventData: {
      notificationId: uuidv4(),
      type: 'email',
      recipientEmail: 'user@example.com',
      subject: 'Important Alert',
      errorCode: 'SMTP_TIMEOUT',
      errorMessage: 'Failed to connect to SMTP server after 3 attempts',
      attemptCount: 3,
      lastAttempt: new Date().toISOString(),
      willRetry: true,
      nextRetryAt: new Date(Date.now() + 300000).toISOString(), // 5 minutes
    },
    correlationId: uuidv4(),
    sessionId: `session-${Date.now()}`,
    occurredAt: new Date().toISOString(),
  },
};

async function sendMessage(
  client: ServiceBusClient,
  topicName: string,
  message: CreateLogMessage,
  messageLabel: string,
): Promise<void> {
  const sender = client.createSender(topicName);

  try {
    console.log(`\n📤 Sending message: ${messageLabel}`);
    console.log('Message body:', JSON.stringify(message, null, 2));

    await sender.sendMessages({
      body: message,
      contentType: 'application/json',
      correlationId: message.correlationId,
      messageId: uuidv4(),
      subject: message.eventType,
      applicationProperties: {
        service: message.service,
        eventType: message.eventType,
        tenantId: message.tenantId,
      },
    });

    console.log(`✅ Message sent successfully: ${messageLabel}`);
  } catch (error) {
    console.error(`❌ Failed to send message ${messageLabel}:`, error);
    throw error;
  } finally {
    await sender.close();
  }
}

async function main(): Promise<void> {
  console.log('🚀 Event Log Service - Test Message Sender\n');
  console.log('Configuration:');
  console.log(`  Topic: ${config.topicName}`);
  console.log(`  Connection: ${config.connectionString.substring(0, 50)}...`);

  // Validate connection string
  if (config.connectionString.includes('your-namespace')) {
    console.error(
      '\n❌ ERROR: Please set AZURE_SERVICE_BUS_CONNECTION_STRING environment variable',
    );
    console.error('Example:');
    console.error('  export AZURE_SERVICE_BUS_CONNECTION_STRING="Endpoint=sb://..."');
    process.exit(1);
  }

  const client = new ServiceBusClient(config.connectionString);

  try {
    // Choose which message(s) to send
    const messageType = process.argv[2] || 'basic';

    switch (messageType) {
      case 'all':
        console.log('\n📨 Sending all test messages...\n');
        await sendMessage(client, config.topicName, testMessages.basic, 'Basic Login Event');
        await new Promise(resolve => setTimeout(resolve, 1000)); // Wait 1s between messages

        await sendMessage(client, config.topicName, testMessages.withPII, 'Registration with PII');
        await new Promise(resolve => setTimeout(resolve, 1000));

        await sendMessage(
          client,
          config.topicName,
          testMessages.incidentCreated,
          'Incident Created',
        );
        await new Promise(resolve => setTimeout(resolve, 1000));

        await sendMessage(client, config.topicName, testMessages.dataExport, 'Data Export Request');
        await new Promise(resolve => setTimeout(resolve, 1000));

        await sendMessage(client, config.topicName, testMessages.errorEvent, 'Error Event');
        break;

      case 'pii':
        await sendMessage(client, config.topicName, testMessages.withPII, 'Registration with PII');
        break;

      case 'incident':
        await sendMessage(
          client,
          config.topicName,
          testMessages.incidentCreated,
          'Incident Created',
        );
        break;

      case 'export':
        await sendMessage(client, config.topicName, testMessages.dataExport, 'Data Export Request');
        break;

      case 'error':
        await sendMessage(client, config.topicName, testMessages.errorEvent, 'Error Event');
        break;

      case 'basic':
      default:
        await sendMessage(client, config.topicName, testMessages.basic, 'Basic Login Event');
        break;
    }

    console.log('\n✨ All messages sent successfully!');
    console.log('\n💡 Check your event-log-svc logs to see the processing results.');
  } catch (error) {
    console.error('\n❌ Error:', error);
    process.exit(1);
  } finally {
    await client.close();
  }
}

// Show usage if --help is provided
if (process.argv.includes('--help') || process.argv.includes('-h')) {
  console.log(`
Event Log Service - Test Message Sender

Usage:
  npx tsx services/event-log-svc/scripts/send-test-message.ts [message-type]

Message Types:
  basic     - Send a basic login event (default)
  pii       - Send user registration with PII data
  incident  - Send incident created event
  export    - Send data export request
  error     - Send error/failure event
  all       - Send all test messages

Environment Variables:
  AZURE_SERVICE_BUS_CONNECTION_STRING - Azure Service Bus connection string (required)
  AZURE_SERVICE_BUS_TOPIC_NAME        - Topic name (default: eventlog.createLogRequest)

Examples:
  # Send basic message
  npx tsx services/event-log-svc/scripts/send-test-message.ts basic

  # Send message with PII
  npx tsx services/event-log-svc/scripts/send-test-message.ts pii

  # Send all test messages
  npx tsx services/event-log-svc/scripts/send-test-message.ts all

  # With custom connection string
  AZURE_SERVICE_BUS_CONNECTION_STRING="Endpoint=sb://..." \\
  npx tsx services/event-log-svc/scripts/send-test-message.ts all
`);
  process.exit(0);
}

main().catch(console.error);
