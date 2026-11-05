import pino from "pino";

const isDevelopment = process.env.NODE_ENV !== "production";

const logger = pino({
  name: "zhantila",
  level: process.env.LOG_LEVEL || (isDevelopment ? "debug" : "info"),

  redact: {
    paths: [
      "password",
      "*.password",
      "password_confirmation",
      "authorization",
      "cookie",
      "set-cookie",
      "*.token",
      "*.accessToken",
      "*.refreshToken",
    ],
    censor: "[REDACTED]",
  },

  transport: isDevelopment
    ? {
        target: "pino-pretty",
        options: {
          colorize: true,
          translateTime: "SYS:standard",
          ignore: "pid,hostname",
        },
      }
    : undefined,
});

export default logger;