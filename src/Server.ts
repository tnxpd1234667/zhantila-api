import "dotenv/config";
import app from "./App";
import { connectDatabase } from "./Infrastructure/postgres-sequelize/Connection";
import { connectRedis } from "./Infrastructure/redis-client/Connection";

const PORT = Number(process.env.PORT) || 5000;

async function startServer(): Promise<void> {
  await connectDatabase();
  await connectRedis();
  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Zhantila API is running on port ${PORT}`);
    console.log(`Environment: ${process.env.NODE_ENV || "development"}`);
  });

  server.on("error", (error) => {
    console.error("Failed to start the server:", error);
    process.exit(1);
  });
}

startServer();



