import 'dotenv/config';
import { initializeDatabase } from './config/database';
import { createApp } from './app';

const PORT = process.env.PORT || 3001;

initializeDatabase()
  .then(() => {
    createApp().listen(PORT, () => {
      console.log(`Server running on http://localhost:${PORT}`);
    });
  })
  .catch((error) => {
    console.error('Failed to start server:', error);
    process.exit(1);
  });
