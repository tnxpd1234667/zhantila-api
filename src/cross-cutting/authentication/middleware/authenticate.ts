import { Request, Response, NextFunction } from "express";
import { SessionService } from "../service/session.service";

export class AuthMiddleware {
    constructor(private readonly sessionService: SessionService) {}

    authenticate = async (
        req: Request,
        res: Response,
        next: NextFunction
    ): Promise<void> => {
        try {
            const sessionId = req.cookies?.zhantila_session;

            if (!sessionId) {
                res.status(401).json({
                    success: false,
                    message: "Unauthorized",
                    detail: "Authentication is required."
                });
                return;
            }

            const session = await this.sessionService.findSessionById(sessionId);

            req.user = session;

            next();
        } catch (error) {
            next(error);
        }
    };
}