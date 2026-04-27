function requireInProd(name: string, fallback: string): string {
  const value = process.env[name];
  if (!value && process.env.NODE_ENV === 'production') {
    throw new Error(`${name} must be set in production`);
  }
  return value || fallback;
}

export const appConfig = () => ({
  port: parseInt(process.env.PORT || '3000', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  jwt: {
    secret: requireInProd('JWT_SECRET', 'dev-only-jwt-secret-do-not-use-in-prod'),
    expiration: parseInt(process.env.JWT_EXPIRATION || '3600', 10),
  },
  encryption: {
    key: requireInProd('ENCRYPTION_KEY', ''),
  },
  webhook: {
    secret: requireInProd('WEBHOOK_SECRET', ''),
  },
  database: {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432', 10),
    username: process.env.DB_USERNAME || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
    name: process.env.DB_NAME || 'payment_provider',
  },
});
