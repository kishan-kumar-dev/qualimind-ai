import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findUnique: vi.fn(),
  cookieGet: vi.fn(),
  cookieSet: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: {
      findUnique: mocks.findUnique,
    },
  },
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: mocks.cookieGet,
    set: mocks.cookieSet,
  })),
}));

import {
  createUserSession,
  getCurrentUser,
  requireRole,
  requireUser,
} from "@/lib/auth";

const TEST_SECRET = "test-secret-for-qualimind-auth-testing-123456";

const testUser = {
  id: "user_test_123",
  name: "Test User",
  email: "test@example.com",
  role: "SUPPORT_AGENT" as const,
  organizationId: "org_test_123",
};

function createToken(
  userId = testUser.id,
  expiresAt = Math.floor(Date.now() / 1000) + 3600,
): string {
  const payload = `${userId}.${expiresAt}`;

  const signature = createHmac("sha256", TEST_SECRET)
    .update(payload)
    .digest("base64url");

  return `${payload}.${signature}`;
}

function createRequest(token?: string): Request {
  return new Request("http://localhost:3000/api/test", {
    headers: token
      ? {
          cookie: `qm_session=${encodeURIComponent(token)}`,
        }
      : {},
  });
}

describe("Authentication and session security", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    process.env.NEXTAUTH_SECRET = TEST_SECRET;

    mocks.findUnique.mockResolvedValue(testUser);
    mocks.cookieGet.mockReturnValue(undefined);
  });

  it("returns null when the request has no session cookie", async () => {
    const user = await getCurrentUser(createRequest());

    expect(user).toBeNull();
    expect(mocks.findUnique).not.toHaveBeenCalled();
  });

  it("rejects a malformed session token", async () => {
    const user = await getCurrentUser(createRequest("invalid-token"));

    expect(user).toBeNull();
    expect(mocks.findUnique).not.toHaveBeenCalled();
  });

  it("rejects an expired session token", async () => {
    const expiredTime = Math.floor(Date.now() / 1000) - 60;
    const token = createToken(testUser.id, expiredTime);

    const user = await getCurrentUser(createRequest(token));

    expect(user).toBeNull();
    expect(mocks.findUnique).not.toHaveBeenCalled();
  });

  it("rejects a session with an invalid signature", async () => {
    const token = createToken();
    const tamperedToken = `${token.slice(0, -1)}x`;

    const user = await getCurrentUser(createRequest(tamperedToken));

    expect(user).toBeNull();
    expect(mocks.findUnique).not.toHaveBeenCalled();
  });

  it("rejects a session expiration beyond the maximum lifetime", async () => {
    const expirationBeyondLimit =
      Math.floor(Date.now() / 1000) + 8 * 24 * 60 * 60;

    const token = createToken(testUser.id, expirationBeyondLimit);

    const user = await getCurrentUser(createRequest(token));

    expect(user).toBeNull();
    expect(mocks.findUnique).not.toHaveBeenCalled();
  });

  it("returns the authenticated user for a valid session", async () => {
    const token = createToken();

    const user = await getCurrentUser(createRequest(token));

    expect(user).toEqual(testUser);

    expect(mocks.findUnique).toHaveBeenCalledWith({
      where: {
        id: testUser.id,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        organizationId: true,
      },
    });
  });

  it("rejects a session when the user no longer exists", async () => {
    mocks.findUnique.mockResolvedValue(null);

    const user = await getCurrentUser(createRequest(createToken()));

    expect(user).toBeNull();
  });

  it("rejects a user without an organization", async () => {
    mocks.findUnique.mockResolvedValue({
      ...testUser,
      organizationId: null,
    });

    const user = await getCurrentUser(createRequest(createToken()));

    expect(user).toBeNull();
  });

  it("reads the session from Next.js cookies when no request is provided", async () => {
    const token = createToken();

    mocks.cookieGet.mockReturnValue({
      value: token,
    });

    const user = await getCurrentUser();

    expect(user).toEqual(testUser);
    expect(mocks.cookieGet).toHaveBeenCalledWith("qm_session");
  });

  it("throws UNAUTHORIZED when a user has no valid session", async () => {
    await expect(requireUser(createRequest())).rejects.toThrow("UNAUTHORIZED");
  });

  it("allows a user with an authorized role", async () => {
    const user = await requireRole(
      ["SUPPORT_AGENT", "REVIEWER"],
      createRequest(createToken()),
    );

    expect(user).toEqual(testUser);
  });

  it("throws FORBIDDEN when a user does not have the required role", async () => {
    await expect(
      requireRole(["SUPER_ADMIN", "ORG_ADMIN"], createRequest(createToken())),
    ).rejects.toThrow("FORBIDDEN");
  });

  it("creates an HTTP-only session cookie", async () => {
    await createUserSession(testUser.id);

    expect(mocks.cookieSet).toHaveBeenCalledWith(
      "qm_session",
      expect.any(String),
      expect.objectContaining({
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        maxAge: 7 * 24 * 60 * 60,
      }),
    );
  });

  it("rejects an invalid user ID when creating a session", async () => {
    await expect(createUserSession("invalid user id")).rejects.toThrow(
      "Invalid user ID.",
    );

    expect(mocks.cookieSet).not.toHaveBeenCalled();
  });
});
