export interface PublicUser {
  id: string;
  name: string;
  email: string;
}

export interface LoginResult {
  accessToken: string;
  user: PublicUser;
}

export interface TokenPayload {
  sub: string;
}

export interface AuthenticatedRequest {
  headers: Record<string, string | string[] | undefined>;
  userId?: string;
}
