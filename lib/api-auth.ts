import { getAuth } from "./auth";

export async function getRequestUser(request: Request) {
  const session = await getAuth().api.getSession({ headers: request.headers });
  return session?.user ?? null;
}

export function rejectUntrustedOrigin(request: Request): Response | null {
  const origin = request.headers.get("origin");
  const expectedOrigin = new URL(process.env.BETTER_AUTH_URL ?? "http://localhost:3000").origin;
  if (origin !== expectedOrigin) {
    return Response.json({ error: "This request did not come from the trusted app origin." }, { status: 403 });
  }
  return null;
}

export function apiError(error: unknown, fallback = "The request could not be completed.") {
  const message = error instanceof Error ? error.message : fallback;
  const status = message.startsWith("This creative is used as the source") || message.startsWith("This project was updated elsewhere") ? 409 :
    message.includes("must be between") || message.includes("cannot be longer") || message.includes("cannot exceed") || message.includes("is required") || message.includes("must be text") || message.includes("must be a six-digit") || message.includes("up to eight valid") || message.startsWith("Enter ") || message.startsWith("Choose ") || message.startsWith("Select ") || message.startsWith("Import ") || message.startsWith("Export must") || message.startsWith("The exported image") || message.startsWith("A document must") || message.startsWith("A video storyboard") || message.startsWith("Scene durations") || message.startsWith("Page ") || message.startsWith("Video ") || message.startsWith("Scene ") || message.startsWith("Voice ") || message.startsWith("Speaking ") || message.startsWith("Pronunciation ") || message.startsWith("Presenter ") || message.startsWith("Subtitle ") || message.startsWith("Music ") || message.startsWith("Brand color") || message.startsWith("This render job") || message.startsWith("Only failed") || message.startsWith("Render job has") || message.startsWith("A valid render request key") || message.startsWith("Only failed render jobs") || message.startsWith("Uploads must") || message.startsWith("Media files must") || message.startsWith("This file is not supported") || message.startsWith("Choose a media file") || message.startsWith("A selected scene asset") || message.startsWith("The selected local workflow") || message.startsWith("One or more selected images") || message.startsWith("One or more source DOCX files") || message.startsWith("Only validated DOCX") || message.startsWith("DOCX brochure import") || message.startsWith("This DOCX") ||
      /^(Brand name|Description|Audience|Brand voice|Draft content|Draft body|Project|Brand|Content type|Language|Tone|Platform) /.test(message)
      ? 400
      : message.startsWith("Only an organization") || message.startsWith("You need an organization") || message.startsWith("You need to belong")
        ? 403
          : message.startsWith("Workspace not found") || message.startsWith("Project not found") || message.startsWith("Brand not found") || message.startsWith("Content draft not found") || message.startsWith("Creative not found") || message.startsWith("Creative or exported image not found") || message.startsWith("Design document not found") || message.startsWith("Video project not found") || message.startsWith("Render job not found") || message.startsWith("Media asset not found")
          ? 404
          : message.startsWith("The local text provider") || message.startsWith("The configured text provider") || message.startsWith("Image generation is unavailable") || message.startsWith("The local provider")
            ? 502
        : 500;
  return Response.json({ error: status === 500 ? fallback : message }, { status });
}
