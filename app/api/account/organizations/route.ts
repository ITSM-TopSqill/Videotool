import { apiError, getRequestUser, rejectUntrustedOrigin } from "@/lib/api-auth";
import { createOrganizationForUser, listOrganizationsForUser } from "@/features/accounts/service";

export async function GET(request: Request) {
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to view your organizations." }, { status: 401 });
    return Response.json({ organizations: await listOrganizationsForUser(user.id) });
  } catch (error) {
    return apiError(error, "Your organizations could not be loaded.");
  }
}

export async function POST(request: Request) {
  const originError = rejectUntrustedOrigin(request);
  if (originError) return originError;
  try {
    const user = await getRequestUser(request);
    if (!user) return Response.json({ error: "Sign in to create an organization." }, { status: 401 });
    const body = await request.json();
    const organization = await createOrganizationForUser(user.id, body);
    return Response.json({ organization }, { status: 201 });
  } catch (error) {
    return apiError(error, "The organization could not be created.");
  }
}
