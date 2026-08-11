import mongoose from 'mongoose';
import { inject } from 'vitest';

/**
 * Connects to the shared test MongoDB under its own database, so test files
 * running in parallel cannot see each other's documents.
 */
export async function connectTestDatabase(databaseName: string): Promise<void> {
  await mongoose.connect(inject('mongoUri'), { dbName: databaseName });
}

export async function clearTestDatabase(): Promise<void> {
  const { collections } = mongoose.connection;

  await Promise.all(Object.values(collections).map((collection) => collection.deleteMany({})));
}

export async function disconnectTestDatabase(): Promise<void> {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}
