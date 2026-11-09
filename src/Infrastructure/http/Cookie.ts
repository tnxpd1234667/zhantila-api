export const SESSION_COOKIE_NAME = "zhantila_session";

export const SESSION_TTL = 7 * 24 * 60 * 60; // 7 days, seconds

export const sessionCookieOptions = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: SESSION_TTL * 1000, // Express expects milliseconds
};