export interface ApiConfig {
  port: number;
  host: string;
  databaseUrl: string;
  corsOrigins: string[];
  token: {
    algorithm: string;
    secrets: string[];
  };
}

function required(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required`);
  return value;
}

export function loadConfig(): ApiConfig {
  const secrets = required("AZURE_APP_TOKEN_SECRETS")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

  return {
    port: Number(process.env.PORT ?? "3000"),
    host: process.env.HOST?.trim() || "0.0.0.0",
    databaseUrl: required("DATABASE_URL"),
    corsOrigins: required("CORS_ORIGINS").split(",").map((value) => value.trim()),
    token: {
      algorithm: required("AZURE_APP_TOKEN_ALGORITHM"),
      secrets
    }
  };
}
