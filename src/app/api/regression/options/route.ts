import { NextResponse } from "next/server";
import { unstable_rethrow } from "next/navigation";

import { prisma } from "@/lib/prisma";
import { requireUser } from "@/lib/auth";

const ALLOWED_ROLES = ["SUPER_ADMIN", "ORG_ADMIN", "QUALITY_MANAGER"] as const;

function isUnauthorized(error: unknown): boolean {
  return (
    error instanceof Error &&
    (error.message === "UNAUTHORIZED" ||
      error.message.toLowerCase().includes("unauthorized"))
  );
}

export async function GET(request: Request) {
  try {
    // 1. Authenticate user using the incoming request
    const user = await requireUser(request);

    // 2. Validate organization
    const organizationId = user.organizationId;

    if (!organizationId) {
      return NextResponse.json(
        { error: "Organization context is required." },
        { status: 403 },
      );
    }

    // 3. Check permissions
    if (!ALLOWED_ROLES.includes(user.role as (typeof ALLOWED_ROLES)[number])) {
      return NextResponse.json(
        {
          error: "You do not have permission to access regression options.",
        },
        { status: 403 },
      );
    }

    // 4. Fetch organization-specific datasets and configurations
    const [datasets, modelConfigurations] = await prisma.$transaction([
      prisma.referenceDataset.findMany({
        where: {
          organizationId,
          isActive: true,
        },
        select: {
          id: true,
          name: true,
          description: true,
          version: true,
          createdAt: true,
          _count: {
            select: {
              scenarios: true,
            },
          },
        },
        orderBy: {
          createdAt: "desc",
        },
      }),

      prisma.modelConfiguration.findMany({
        where: {
          organizationId,
          isActive: true,
        },
        select: {
          id: true,
          name: true,
          provider: true,
          modelId: true,
          version: true,
          temperature: true,
          maxOutputTokens: true,
          createdAt: true,
        },
        orderBy: {
          createdAt: "desc",
        },
      }),
    ]);

    // 5. Return safe frontend options
    return NextResponse.json({
      success: true,

      datasets: datasets.map((dataset) => ({
        id: dataset.id,
        name: dataset.name,
        description: dataset.description,
        version: dataset.version,
        scenarioCount: dataset._count.scenarios,
        createdAt: dataset.createdAt,
        eligible: dataset._count.scenarios >= 20,
      })),

      modelConfigurations: modelConfigurations.map((configuration) => ({
        id: configuration.id,
        name: configuration.name,
        provider: configuration.provider,
        modelId: configuration.modelId,
        version: configuration.version,
        temperature: configuration.temperature,
        maxOutputTokens: configuration.maxOutputTokens,
        createdAt: configuration.createdAt,
      })),
    });
  } catch (error) {
    // Allow Next.js internal errors to propagate
    unstable_rethrow(error);

    console.error("[REGRESSION_OPTIONS_API_ERROR]", error);

    if (isUnauthorized(error)) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 },
      );
    }

    return NextResponse.json(
      { error: "Unable to retrieve regression options." },
      { status: 500 },
    );
  }
}
