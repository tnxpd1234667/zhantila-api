import { ApplicationError } from "../../error_handling/application-error";
import { SessionData, SessionRepository } from "../repository/session.repository";


export class SessionService {
    constructor(private readonly sessionRepository: SessionRepository){}

    async findSessionById(sessionId: string): Promise<SessionData> {
        const userData = await this.sessionRepository.findById(sessionId);
        if (!userData) {
            throw new ApplicationError("Authentication is required.", {
                statusCode: 401,
                code: "UNAUTHORIZED",
            });
        }
        return userData;
    }
}