import 'dotenv/config';
import app from './app';
import { env } from './config/env';
import { disconnectPrisma } from './config/prisma';

const server = app.listen(env.PORT, () => {
  console.log(`\nPSMS Backend running on http://localhost:${env.PORT}`);
  console.log(`Environment : ${env.NODE_ENV}`);
  console.log(`Health check: http://localhost:${env.PORT}/api/health\n`);
});

async function shutdown(signal: string): Promise<void> {
  console.log(`\nReceived ${signal}. Shutting down gracefully...`);
  server.close(async () => {
    await disconnectPrisma();
    process.exit(0);
  });
}

process.on('SIGINT', () => {
  void shutdown('SIGINT');
});
process.on('SIGTERM', () => {
  void shutdown('SIGTERM');
});
