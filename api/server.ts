/**
 * local server entry file, for local development
 */
import app from './app.js';

/**
 * start server with port
 */
const PORT = process.env.PORT ? Number(process.env.PORT) : 3001;

let currentPort = PORT;
let server = app.listen(currentPort, '0.0.0.0', () => {
  console.log(`Server ready on port ${currentPort}`);
});

server.on('error', (err: any) => {
  if (err?.code === 'EADDRINUSE') {
    console.error(`Port ${currentPort} is already in use. Please stop the existing process or change PORT in .env.`);
    process.exit(1);
  }
  throw err;
});

/**
 * close server
 */
process.on('SIGTERM', () => {
  console.log('SIGTERM signal received');
  server.close(() => {
    console.log('Server closed');
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  console.log('SIGINT signal received');
  server.close(() => {
    console.log('Server closed');
    process.exit(0);
  });
});

export default app;
