import { alfieSystemInstruction, answerExpertiseQuestion } from "../../src/alfieKnowledge";

export async function onRequestPost(context: { request: Request; env: { GEMINI_API_KEY: string } }) {
  try {
    const { messages } = await context.request.json() as any;
    if (!messages || !Array.isArray(messages)) {
      return new Response(JSON.stringify({ error: "Invalid request body: messages array is required." }), {
        status: 400,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const expertiseAnswer = answerExpertiseQuestion(messages);
    if (expertiseAnswer) {
      return Response.json({ content: expertiseAnswer });
    }

    // Format historical messages for the Gemini API structure
    const contents = messages.map((m: any) => ({
      role: m.role === "assistant" ? "model" : m.role,
      parts: [{ text: m.content }]
    }));

    // Construct request payload matching the standard Gemini developer platform API endpoints
    const apiEndpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${context.env.GEMINI_API_KEY}`;

    const geminiResponse = await fetch(apiEndpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        contents,
        systemInstruction: {
          parts: [{ text: alfieSystemInstruction }]
        },
        generationConfig: {
          temperature: 0.7,
        }
      })
    });

    const data = await geminiResponse.json() as any;

    if (!geminiResponse.ok) {
      return new Response(JSON.stringify({ error: "Gemini execution failed", details: data }), {
        status: 500,
        headers: { 'Content-Type': 'application/json' }
      });
    }

    const aiText = data.candidates?.[0]?.content?.parts?.[0]?.text || "I am processing your query. Please schedule an Executive Consultation for a complete audit.";

    return new Response(JSON.stringify({ content: aiText }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' }
    });

  } catch (err: any) {
    return new Response(JSON.stringify({ success: false, error: err.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json' }
    });
  }
}
