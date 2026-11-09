import { SessionData, SessionRepository } from "../repository/session.repository";


export class SessionService {
    constructor(private readonly sessionRepository: SessionRepository){}

    async findSessionById(sessionId: string): Promise<SessionData> {
        const userData = await this.sessionRepository.findById(sessionId);
        if (!userData) throw Error("Unauthorized");
        return userData;
    }
}