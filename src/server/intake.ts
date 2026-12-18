type IntakeField = {
  key: string;
  label: string;
  max: number;
  required?: boolean;
};

const bookingFields: IntakeField[] = [
  { key: "contactName", label: "Contact name", max: 120, required: true },
  { key: "contactEmail", label: "Work email", max: 254, required: true },
  { key: "contactCompany", label: "Company", max: 160, required: true },
  { key: "contactPhone", label: "Phone", max: 40 },
  { key: "contactRevenue", label: "Revenue range", max: 100 },
  { key: "contactChallenge", label: "Operational challenge", max: 160 },
  { key: "selectedDate", label: "Preferred date", max: 10 },
  { key: "selectedTime", label: "Preferred time", max: 40 },
  { key: "contactMessage", label: "Strategic goal", max: 3000 },
];

const careerFields: IntakeField[] = [
  { key: "careerName", label: "Candidate name", max: 120, required: true },
  { key: "careerEmail", label: "Email", max: 254, required: true },
  { key: "careerSpecialty", label: "Specialty", max: 160, required: true },
  { key: "careerSummary", label: "Experience summary", max: 3000, required: true },
];

export interface IntakeEnvironment {
  RESEND_API_KEY?: string;
  EAW_INTAKE_FROM?: string;
  EAW_CAREERS_TO?: string;
}

export async function submitIntake(input: unknown, env: IntakeEnvironment) {
  const invalid = (error: string) => ({ status: 400, body: { success: false, error } });
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return invalid("Please provide a valid form submission.");
  }

  const fields = input as Record<string, unknown>;
  const type = fields.kind ?? "booking";
  if (type !== "booking" && type !== "career") return invalid("Unknown form type.");

  const isCareer = type === "career";
  const schema = isCareer ? careerFields : bookingFields;
  const lines: string[] = [];
  let replyTo = "";

  for (const { key, label, max, required } of schema) {
    const raw = fields[key];
    if (raw != null && typeof raw !== "string") return invalid(`${label} must be text.`);
    const value = typeof raw === "string" ? raw.trim() : "";
    if (required && !value) return invalid(`Please enter ${label.toLowerCase()}.`);
    if (value.length > max) return invalid(`${label} must be ${max} characters or fewer.`);
    if (key === "contactEmail" || key === "careerEmail") {
      if (!/^[^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]+$/.test(value)) return invalid("Please enter a valid email address.");
      replyTo = value;
    }
    if (key === "selectedDate" && value) {
      const date = new Date(`${value}T00:00:00Z`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
        return invalid("Please enter a valid preferred date.");
      }
    }
    if (key === "selectedTime" && value && !fields.selectedDate) continue;
    if (value) lines.push(`${label}: ${value}`);
  }

  const unavailable = {
    status: 503,
    body: { success: false, error: "We couldn’t submit your form. Please try again or email advisors@eawadvisory.com." },
  };
  if (!env.RESEND_API_KEY) {
    console.error("EAW intake email provider is not configured.");
    return unavailable;
  }

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: env.EAW_INTAKE_FROM || "Website Intake <onboarding@resend.dev>",
        to: [isCareer ? env.EAW_CAREERS_TO || "advisors@eawadvisory.com" : "advisors@eawadvisory.com"],
        reply_to: replyTo,
        subject: isCareer ? "New EAW careers application" : "New EAW consultation request",
        text: lines.join("\n\n"),
      }),
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
      console.error("EAW intake email rejected", response.status);
      return unavailable;
    }
    return { status: 200, body: { success: true } };
  } catch {
    console.error("EAW intake email provider could not be reached.");
    return unavailable;
  }
}
