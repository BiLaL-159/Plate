import { MongoDBContainer, type StartedMongoDBContainer } from '@testcontainers/mongodb';
import type { TestProject } from 'vitest/node';

declare module 'vitest' {
  export interface ProvidedContext {
    mongoUri: string;
  }
}

let container: StartedMongoDBContainer | undefined;

/**
 * One real MongoDB for the whole test run. Tests isolate themselves by database
 * name rather than by container, so start-up cost is paid once.
 */
export async function setup(project: TestProject): Promise<void> {
  container = await new MongoDBContainer('mongo:7').start();

  // MongoDBContainer runs a single-node replica set; without directConnection
  // the driver tries to discover other members and never becomes ready.
  project.provide('mongoUri', `${container.getConnectionString()}/?directConnection=true`);
}

export async function teardown(): Promise<void> {
  await container?.stop();
}
