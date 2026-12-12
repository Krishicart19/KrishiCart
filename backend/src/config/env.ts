import 'dotenv/config';

// Secrets come only from backend/.env (never from defaults in the code), so the server, migrations and scripts
// refuse to start rather than run with a guessable value
function required(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable ${name}; set it in backend/.env`);
  }
  return value;
}

export const env = {
  db: {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432'),
    user: required('DB_USER'),
    password: required('DB_PASSWORD'),
    name: required('DB_NAME'),
  },
  // Customers and admins sign tokens with different secrets, so one kind can never pass as the other
  jwtSecret: required('JWT_SECRET'),
  adminJwtSecret: required('ADMIN_JWT_SECRET'),
  // Web pages allowed to call the API from a browser (comma separated). The phone app sends no Origin, so it is not affected
  corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:8081,http://localhost:8082,http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
};
