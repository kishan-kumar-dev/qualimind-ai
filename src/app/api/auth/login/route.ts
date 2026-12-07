import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";

import { prisma } from "@/lib/prisma";
import { verifyPassword } from "@/lib/password";
import { createUserSession } from "@/lib/auth";

const LoginSchema = z.object({
  email: z.string().trim().email().max(254),
  password: z.string().min(1).max(1024),
});

export async function POST(request: NextRequest) {
  try {
    // 1. Parse request body
    let body: unknown;

    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { message: "Invalid request body." },
        { status: 400 },
      );
    }

    // 2. Validate input
    const validation = LoginSchema.safeParse(body);

    if (!validation.success) {
      return NextResponse.json(
        { message: "Please enter a valid email and password." },
        { status: 400 },
      );
    }

    const email = validation.data.email.toLowerCase();
    const password = validation.data.password;

    // 3. Find user
    const user = await prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        organizationId: true,
        password: true,
      },
    });

    // 4. Verify credentials
    if (!user || !(await verifyPassword(password, user.password))) {
      return NextResponse.json(
        { message: "Invalid email or password." },
        { status: 401 },
      );
    }

    // 5. Create signed session cookie
    await createUserSession(user.id);

    // 6. Return safe user information
    return NextResponse.json({
      success: true,
      message: "Login successful.",
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
        organizationId: user.organizationId,
      },
    });
  } catch (error) {
    console.error("[LOGIN_ERROR]", error);

    return NextResponse.json(
      { message: "Unable to log in. Please try again." },
      { status: 500 },
    );
  }
}
