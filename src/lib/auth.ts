import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";

const SESSION_COOKIE_NAME = "qm_session";
const SESSION_MAX_AGE = 7 * 24 * 60 * 60;

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  organizationId: string;
};

function getSessionSecret(): string {
  const secret = process.env.NEXTAUTH_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error(
      "NEXTAUTH_SECRET must be configured with at least 32 characters.",
    );
  }

  return secret;
}

function createSignature(payload: string): string {
  return createHmac("sha256", getSessionSecret())
    .update(payload)
    .digest("base64url");
}

function isValidUserId(id: string): boolean {
  return (
    typeof id === "string" &&
    id.length > 0 &&
    id.length <= 128 &&
    /^[a-zA-Z0-9_-]+$/.test(id)
  );
}

function verifySessionToken(token: string): string | null {
  try {
    if (typeof token !== "string" || token.length === 0 || token.length > 256) {
      return null;
    }

    const parts = token.split(".");

    if (parts.length !== 3) {
      return null;
    }

    const [userId, expiresAtText, receivedSignature] = parts;

    if (!isValidUserId(userId)) {
      return null;
    }

    if (!/^\d+$/.test(expiresAtText)) {
      return null;
    }

    if (!/^[A-Za-z0-9_-]{43}$/.test(receivedSignature)) {
      return null;
    }

    const expiresAt = Number(expiresAtText);
    const now = Math.floor(Date.now() / 1000);

    if (
      !Number.isSafeInteger(expiresAt) ||
      expiresAt <= now ||
      expiresAt > now + SESSION_MAX_AGE
    ) {
      return null;
    }

    const payload = `${userId}.${expiresAtText}`;
    const expectedSignature = createSignature(payload);

    const receivedBuffer = Buffer.from(receivedSignature, "base64url");
    const expectedBuffer = Buffer.from(expectedSignature, "base64url");

    if (
      receivedBuffer.length !== expectedBuffer.length ||
      !timingSafeEqual(receivedBuffer, expectedBuffer)
    ) {
      return null;
    }

    return userId;
  } catch {
    return null;
  }
}

/**
 * Reads the session cookie from a standard HTTP request.
 * Used by API Route Handlers.
 */
function getRequestCookie(request: Request): string | undefined {
  const cookieHeader = request.headers.get("cookie");

  if (!cookieHeader) {
    return undefined;
  }

  const cookie = cookieHeader
    .split(";")
    .map((item) => item.trim())
    .find((item) => item.startsWith(`${SESSION_COOKIE_NAME}=`));

  if (!cookie) {
    return undefined;
  }

  const value = cookie.slice(SESSION_COOKIE_NAME.length + 1);

  try {
    return decodeURIComponent(value);
  } catch {
    return undefined;
  }
}

export async function createUserSession(userId: string): Promise<void> {
  if (!isValidUserId(userId)) {
    throw new Error("Invalid user ID.");
  }

  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_MAX_AGE;
  const expiresAtText = String(expiresAt);

  const payload = `${userId}.${expiresAtText}`;
  const signature = createSignature(payload);
  const token = `${payload}.${signature}`;

  const cookieStore = await cookies();

  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  });
}

export async function clearUserSession(): Promise<void> {
  const cookieStore = await cookies();

  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
    expires: new Date(0),
  });
}

export async function getCurrentUser(
  request?: Request,
): Promise<SessionUser | null> {
  let token: string | undefined;

  if (request) {
    token = getRequestCookie(request);
  } else {
    const cookieStore = await cookies();
    token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  }

  if (!token) {
    return null;
  }

  const userId = verifySessionToken(token);

  if (!userId) {
    return null;
  }

  const user = await prisma.user.findUnique({
    where: {
      id: userId,
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      organizationId: true,
    },
  });

  if (!user || !user.organizationId) {
    return null;
  }

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    organizationId: user.organizationId,
  };
}

export async function requireUser(request?: Request): Promise<SessionUser> {
  const user = await getCurrentUser(request);

  if (!user) {
    throw new Error("UNAUTHORIZED");
  }

  return user;
}

export async function requireRole(
  allowedRoles: readonly UserRole[],
  request?: Request,
): Promise<SessionUser> {
  const user = await requireUser(request);

  if (!allowedRoles.includes(user.role)) {
    throw new Error("FORBIDDEN");
  }

  return user;
}
