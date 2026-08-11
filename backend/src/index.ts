import type { Server } from 'node:http';
import mongoose from 'mongoose';
import createApp from './app.js';
import config from './config/env.js';
import connectDatabase from './db/connect.js';

let server: Server | undefined;

async function start(): Promise<void> {
  try {
    await connectDatabase();
    console.log('MongoDB connected');

    const app = createApp();
    server = app.listen(config.port, () => {
      console.log(`Server is running on port ${config.port}`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

async function shutdown(signal: string): Promise<void> {
  console.log(`${signal} received. Closing server.`);

  if (server) {
    server.close(() => {
      void mongoose.disconnect().then(() => process.exit(0));
    });
    return;
  }

  await mongoose.disconnect();
  process.exit(0);
}

process.on('SIGINT', () => void shutdown('SIGINT'));
process.on('SIGTERM', () => void shutdown('SIGTERM'));

void start();
