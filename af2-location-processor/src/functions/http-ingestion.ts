import { app, HttpRequest, HttpResponseInit, InvocationContext } from '@azure/functions';
import { DatabaseService } from '../services/database.service.js';
import { EventHubService } from '../services/event-hub.service.js';
import { RedisService } from '../services/redis.service.js';
import { CosmosService } from '../services/cosmos.service.js';
import { validateIncidentEvent, validateLocationEvent } from '../domain/events/validators.js';

// Singleton pattern for services
let services: { db: DatabaseService; eventHub: EventHubService; redis: RedisService; cosmos: CosmosService };

function getServices() {
  if (!services) {
    services = {
      db: new DatabaseService(),
      eventHub: new EventHubService(),
      redis: new RedisService(),
      cosmos: new CosmosService()
    };
  }
  return services;
}

// POST /api/incidents
app.http('incidents', {
  methods: ['POST'],
  route: 'api/incidents',
  handler: async (req: HttpRequest, context: InvocationContext): Promise<HttpResponseInit> => {
    try {
      const body = await req.json();
      const validation = validateIncidentEvent(body);

      if (!validation.isValid) {
        return { 
          status: 400, 
          jsonBody: { 
            success: false,
            errors: validation.errors 
          } 
        };
      }

      const { eventHub } = getServices();
      await eventHub.publishIncident(validation.data!);

      return { 
        status: 202, 
        jsonBody: { 
          success: true,
          message: 'Incident queued for processing' 
        } 
      };
    } catch (error) {
      context.error('Error processing incident', error);
      
      // Check if this is a JSON parse error
      if (error instanceof SyntaxError || (error as Error)?.name === 'SyntaxError') {
        return { 
          status: 400, 
          jsonBody: { 
            success: false,
            error: 'Malformed JSON' 
          } 
        };
      }
      
      return { 
        status: 500, 
        jsonBody: { 
          success: false,
          error: 'Internal server error' 
        } 
      };
    }
  }
});

// POST /api/locations
app.http('locations', {
  methods: ['POST'],
  route: 'api/locations',
  handler: async (req: HttpRequest, context: InvocationContext): Promise<HttpResponseInit> => {
    try {
      const body = await req.json();
      const validation = validateLocationEvent(body);

      if (!validation.isValid) {
        return { 
          status: 400, 
          jsonBody: { 
            success: false,
            errors: validation.errors 
          } 
        };
      }

      const { eventHub } = getServices();
      await eventHub.publishLocation(validation.data!);

      return { 
        status: 202, 
        jsonBody: { 
          success: true,
          message: 'Location update queued for processing' 
        } 
      };
    } catch (error) {
      context.error('Error processing location', error);
      
      // Check if this is a JSON parse error
      if (error instanceof SyntaxError || (error as Error)?.name === 'SyntaxError') {
        return { 
          status: 400, 
          jsonBody: { 
            success: false,
            error: 'Malformed JSON' 
          } 
        };
      }
      
      return { 
        status: 500, 
        jsonBody: { 
          success: false,
          error: 'Internal server error' 
        } 
      };
    }
  }
});

// GET /health
app.http('health', {
  methods: ['GET'],
  route: 'health',
  handler: async (req: HttpRequest, context: InvocationContext): Promise<HttpResponseInit> => {
    const { db, eventHub, redis, cosmos } = getServices();
    const healthStatus = {
      status: 'healthy' as 'healthy' | 'unhealthy',
      timestamp: new Date().toISOString(),
      dependencies: {
        database: { status: 'unknown' as 'healthy' | 'unhealthy', error: null as string | null },
        redis: { status: 'unknown' as 'healthy' | 'unhealthy', error: null as string | null },
        cosmos: { status: 'unknown' as 'healthy' | 'unhealthy', error: null as string | null },
        eventHub: { status: 'unknown' as 'healthy' | 'unhealthy', error: null as string | null }
      }
    };

    // Check database connectivity
    try {
      await db.healthCheck();
      healthStatus.dependencies.database.status = 'healthy';
    } catch (error) {
      healthStatus.dependencies.database.status = 'unhealthy';
      healthStatus.dependencies.database.error = error instanceof Error ? error.message : 'Unknown error';
      healthStatus.status = 'unhealthy';
    }

    // Check Redis connectivity
    try {
      await redis.healthCheck();
      healthStatus.dependencies.redis.status = 'healthy';
    } catch (error) {
      healthStatus.dependencies.redis.status = 'unhealthy';
      healthStatus.dependencies.redis.error = error instanceof Error ? error.message : 'Unknown error';
      healthStatus.status = 'unhealthy';
    }

    // Check Cosmos DB connectivity
    try {
      await cosmos.healthCheck();
      healthStatus.dependencies.cosmos.status = 'healthy';
    } catch (error) {
      healthStatus.dependencies.cosmos.status = 'unhealthy';
      healthStatus.dependencies.cosmos.error = error instanceof Error ? error.message : 'Unknown error';
      healthStatus.status = 'unhealthy';
    }

    // Check Event Hub connectivity
    try {
      await eventHub.healthCheck();
      healthStatus.dependencies.eventHub.status = 'healthy';
    } catch (error) {
      healthStatus.dependencies.eventHub.status = 'unhealthy';
      healthStatus.dependencies.eventHub.error = error instanceof Error ? error.message : 'Unknown error';
      healthStatus.status = 'unhealthy';
    }

    return {
      status: healthStatus.status === 'healthy' ? 200 : 503,
      jsonBody: healthStatus
    };
  }
});