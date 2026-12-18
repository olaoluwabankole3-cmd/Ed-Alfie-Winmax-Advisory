import { submitIntake, type IntakeEnvironment } from "../../src/server/intake";

export async function onRequestPost({ request, env }: { request: Request; env: IntakeEnvironment }) {
  let input: unknown;
  try {
    input = await request.json();
  } catch {
    return Response.json({ success: false, error: "Please provide a valid form submission." }, { status: 400 });
  }

  const { status, body } = await submitIntake(input, env);
  return Response.json(body, { status });
}
