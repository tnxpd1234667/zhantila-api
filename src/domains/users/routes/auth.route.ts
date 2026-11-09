import { Router } from "express";
import { AuthController } from "../controllers/auth.controller";

export function createAuthRoutes(
    authController: AuthController,
): Router {
    const router = Router();

    router.get("/keycloak/register", (req, res, next) => {
        void authController.registerWithKeycloak(req, res, next);
    })

    router.get("/keycloak/login", (req, res, next) => {
        void authController.loginWithKeycloak(req, res, next); 
    });

    router.get("/keycloak/callback", (req, res, next) => {
        void authController.keycloakCallback(req, res, next);
    })

    return router;
}
