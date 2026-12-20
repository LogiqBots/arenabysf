// Entry file for hosting panels (Hostinger "Entry file": server.js). Starts the ARENA by SF server.
import { start } from './server/src/index.js';

start().catch(err => {
  console.error('[ARENA] failed to start:', err.message);
  process.exit(1);
});
