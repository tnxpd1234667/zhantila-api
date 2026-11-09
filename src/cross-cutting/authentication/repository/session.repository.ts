import Redis from "ioredis";

export interface SessionData {
    userId: string;
    createdAt: string;
}

export class SessionRepository {
    constructor (private readonly redis: Redis){}

    async findById(
        sessionId: string
    ): Promise<SessionData | null> {
        const session = await this.redis.get(`session:${sessionId}`);

        if (!session) return null;
        return JSON.parse(session) as SessionData;
    }
}