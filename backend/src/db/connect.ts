import mongoose, { type Connection } from 'mongoose';
import config from '../config/env.js';

export default async function connectDatabase(): Promise<Connection> {
  mongoose.set('strictQuery', true);

  await mongoose.connect(config.mongoUri, {
    serverSelectionTimeoutMS: 10_000,
  });

  return mongoose.connection;
}
