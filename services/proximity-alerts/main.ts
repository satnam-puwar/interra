import { buildServer } from './adapters/http/server';
import { createProximityAlertsContainer } from './di';
import { SERVICE_NAME } from './service-name';

// Main function to start the server and background services.
async function startServer(): Promise<void> {
  try {
    // Create DI container
    const container = await createProximityAlertsContainer();
    
    // Build the Fastify server instance using the buildServer function.
    const fastify = await buildServer(container);

    // Start the location processor service
    const locationProcessorService = container.locationProcessorService;
    await locationProcessorService.start();

    // Graceful shutdown handler
    const gracefulShutdown = async (signal: string) => {
      console.log(`Received ${signal}, shutting down gracefully...`);
      
      try {
        // Stop location processor
        await locationProcessorService.stop();
        
        // Close server
        await fastify.close();
        
        // Close database connections
        await container.databaseService.close();
        await container.redisService.close();
        await container.eventHubService.close();
        
        console.log('All services stopped successfully');
        process.exit(0);
      } catch (error) {
        console.error('Error during shutdown:', error);
        process.exit(1);
      }
    };

    // Register shutdown handlers
    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));

    // Start the server and listen on the specified port and host.
    fastify.listen(
      {
        port: parseInt(process.env.PORT ?? '3004'), // Port is retrieved from environment variables or defaults to 3004.
        host: '0.0.0.0', // Host is set to allow connections from all network interfaces.
      },
      (err, address) => {
        // Handle errors during server startup.
        if (err != null) {
          fastify.log.error(err); // Log the error using Fastify's logger.
          process.exit(1); // Exit the process with a failure code.
        }
        // Log the server's listening address.
        fastify.log.info(`${SERVICE_NAME} is now listening on ${address}`);
        fastify.log.info('Location processor service started');
      },
    );
  } catch (error) {
    // Handle unexpected errors during server initialization.
    console.error('Error starting server:', error); // Log the error to the console.
    process.exit(1); // Exit the process with a failure code.
  }
}

// Execute the server startup function.
void startServer();
