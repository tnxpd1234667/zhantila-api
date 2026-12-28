const fs = require("fs");
const path = require("path");

const envPath = path.join(process.cwd(), ".env");

const expectedVariables = {
  PORT: "5000",
  BASE_URL: "http://localhost:5000",

  KEYCLOAK_ISSUER: "http://localhost:8080/realms/zhantila",
  KEYCLOAK_CLIENT_ID: "zhantila-api",
  KEYCLOAK_CLIENT_SECRET: "",
  KEYCLOAK_CALLBACK_URL: "http://localhost:5000/auth/keycloak/callback",
  KEYCLOAK_ADMIN: "admin",
  KEYCLOAK_ADMIN_PASSWORD: "",

  DB_HOST: "localhost",
  DB_PORT: "5432",
  DB_NAME: "zhantila",
  DB_USER: "postgres",
  DB_PASSWORD: "",

  DB_TEST_NAME: "zhantila-test",

  REDIS_HOST: "127.0.0.1",
  REDIS_PORT: "6379",
  REDIS_URL: "redis://localhost:6379",

  S3_ENDPOINT: "http://localhost:8333",
  S3_PUBLIC_BASE_URL: "http://localhost:8333/zhantila-listings",
  S3_REGION: "us-east-1",
  S3_ACCESS_KEY: "zhantila_local",
  S3_SECRET_KEY: "",
  S3_BUCKET: "zhantila-listings",

  RECOMBEE_DATABASE_ID: "ghost-global-empire-dev",
  RECOMBEE_PRIVATE_TOKEN: "",
  RECOMBEE_REGION: "eu-west",
};

// Create .env if it doesn't exist.
if (!fs.existsSync(envPath)) {
  fs.writeFileSync(envPath, "", "utf8");
}

// Read existing .env content.
const content = fs.readFileSync(envPath, "utf8");
const existingKeys = new Set();

for (const line of content.split(/\r?\n/)) {
  const match = line.match(
    /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=/
  );

  if (match) {
    existingKeys.add(match[1]);
  }
}

// Identify missing variables.
const missingVariables = Object.entries(expectedVariables)
  .filter(([key]) => !existingKeys.has(key));

// Append only missing variables.
if (missingVariables.length > 0) {
  const additions = missingVariables
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");

  const separator = content.length > 0 && !content.endsWith("\n")
    ? "\n"
    : "";

  fs.appendFileSync(envPath, `${separator}${additions}\n`, "utf8");
}

console.log(`Environment file: ${envPath}`);
console.log(`Added ${missingVariables.length} missing variable(s).`);

if (missingVariables.length > 0) {
  console.log(
    "Added:",
    missingVariables.map(([key]) => key).join(", ")
  );
} else {
  console.log("All expected environment variables already exist.");
}
