export interface StoreSessionParams {
  sessionId: string;
  userId: string;
  permissions: string[];
  createdAt: number;
  authorizationVersion?: number;
}