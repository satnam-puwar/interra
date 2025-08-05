// Import necessary types and services
// import type { IUserService, IOtpService } from '@domain/interfaces';
import type { IUserService, IOtpService, IFirebaseAuthService } from '@domain/interfaces';
import { UserService } from '@app/services/user';
import { OtpService } from '@app/services';
import type { PublicUsersDB } from '@infrastructure/database/database';
import { PgUserRepo, PgOtpRepository } from '@infrastructure/repositories';
import { NodemailerEmailService } from '@infrastructure/email/nodemailer-email.service';
import { CamelCasePlugin, Kysely, PostgresDialect } from 'kysely';
import { runMigrations } from '@infrastructure/database/migrations/migrate';
import pg from 'pg';
import { ExternalAuthService } from '@app/services/external-auth.service'; // Adjust path
import type { IGoogleAuthService, IExternalAuthService } from '@domain/interfaces';
import { GoogleAuthService, FirebaseAuthService } from '@app/services';
import { PoliciesService } from '@app/services/policies.service';
import { PoliciesRepository } from '@infrastructure/repositories/policies-repo';


// Define the DI container interface
// This interface specifies the services that will be available in the DI container.
export interface PublicUsersAPIDIContainer {
  userService: IUserService;
  otpService: IOtpService;
  googleAuthService: IGoogleAuthService; // Google Auth Service
  firebaseAuthService: IFirebaseAuthService; // Firebase Auth Service (for Apple)
  externalAuthService: IExternalAuthService; // Updated to support both Google and Apple
  policiesService: PoliciesService; // <-- Add this line


}

// Create and configure the DI container
// This function initializes the DI container by setting up the database connection,
// creating repositories, and initializing services.
export async function createPublicUsersAPIContainer(): Promise<PublicUsersAPIDIContainer> {

  // Run migrations first (optional - you can also run them separately)
  if (process.env.AUTO_MIGRATE === 'true') {
    console.log('🔄 Auto-migration enabled, running migrations...');
    await runMigrations();
  }

  // Create database connection with PostgreSQL
  // Configure Kysely with PostgreSQL dialect and plugins for snake_case to camelCase conversion.
  const db = new Kysely<PublicUsersDB>({
    dialect: new PostgresDialect({
      pool: new pg.Pool({
        connectionString: process.env.PG_CONNECTION_STRING
        // connectionString:'postgresql://postgres:password@localhost:5432/public_users'
      }),
    }),
    plugins: [
      new CamelCasePlugin() // Convert snake_case to camelCase automatically
    ],
  });

  // Test database connection
  try {
    await db.selectFrom('public_users.users').selectAll().limit(1).execute();
    console.log('✅ Database connection successful');
  } catch (error) {
    console.error('❌ Database connection failed:', error);
    throw error;
  }

  // Create repositories
  // Initialize the user repository using the database connection.
  const userRepo = new PgUserRepo(db);
  const otpRepo = new PgOtpRepository(db);
  const policiesRepo = new PoliciesRepository(db); // <-- Add this line

  // Create services
  const emailService = new NodemailerEmailService();
  const userService = new UserService(userRepo);
  const otpService = new OtpService(otpRepo, emailService, userRepo);
  const googleAuthService = new GoogleAuthService();
  const firebaseAuthService = new FirebaseAuthService();
  const externalAuthService = new ExternalAuthService(userRepo, googleAuthService, firebaseAuthService);
  const policiesService = new PoliciesService(policiesRepo);


  // Return configured container
  // Provide the initialized services in the DI container.
  return {
    userService,
    otpService,
    googleAuthService, // Provide Google service
    firebaseAuthService, // Provide Firebase service
    externalAuthService, // Provide updated external auth service
    policiesService, // <-- Add this line


  };
}