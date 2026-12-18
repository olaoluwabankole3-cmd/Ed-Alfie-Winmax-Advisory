import { submitIntake } from "./src/server/intake";
import { alfieSystemInstruction, answerExpertiseQuestion } from "./src/alfieKnowledge";

import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI } from "@google/genai";
import * as dotenv from "dotenv";

dotenv.config();

const app = express();
app.use(express.json());

const PORT = 3000;

// Initialize Gemini client securely on the server
const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    }
  }
});

app.post("/api/submit-form", async (req, res) => {
  const { status, body } = await submitIntake(req.body, process.env);
  res.status(status).json(body);
});

// Advisory Chat / AI Strategy Assistant API Endpoint
app.post("/api/chat", async (req, res) => {
  try {
    const { messages } = req.body;
    if (!messages || !Array.isArray(messages)) {
      return res.status(400).json({ error: "Invalid request body: messages array is required." });
    }

    const expertiseAnswer = answerExpertiseQuestion(messages);
    if (expertiseAnswer) {
      return res.json({ content: expertiseAnswer });
    }

    const contents = messages.map((m: any) => ({
      role: m.role === "assistant" ? "model" : m.role,
      parts: [{ text: m.content }]
    }));

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents,
      config: {
        systemInstruction: alfieSystemInstruction,
        temperature: 0.7
      }
    });

    res.json({ content: response.text });
  } catch (error: any) {
    console.error("Gemini API Error in /api/chat:", error);
    res.status(500).json({ 
      error: "The advisor service encountered an issue processing your query.", 
      details: error.message 
    });
  }
});

// ROI report generation simulation endpoint
app.post("/api/roi-report", async (req, res) => {
  try {
    const { revenue, cost, industry } = req.body;
    
    const prompt = 
      `Create an executive strategy brief for an enterprise with $${revenue}M in annual revenue, $${cost}M in operational costs, operating in the ${industry || "Technology"} sector. \n` +
      `Highlight potential savings, structural optimization areas, and value creation metrics. Keep it structured as brief executive bullet points suitable for a board slide.`;

    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
      config: {
        temperature: 0.6,
      }
    });

    res.json({ report: response.text });
  } catch (error: any) {
    res.status(500).json({ error: "Failed to generate ROI executive report." });
  }
});

// Multi-step diagnostic analyzer endpoint
app.post("/api/diagnostic-analyze", async (req, res) => {
  try {
    const { answers } = req.body; 
    const prompt = 
      `Formulate a summary digital maturity score analysis based on the following diagnostic assessment answers of an enterprise: \n` +
      `${JSON.stringify(answers)} \n\n` +
      `Generate: 1) A 2-sentence executive summary; 2) Three specific high-priority strategic recommendations. Deliver in clean JSON matching: \n` +
      `{ "summary": "...", "recommendations": ["...", "...", "..."], "benchmarkScore": 68 }`;

    const response = await ai.models.generateContent({
      model: "gemini-3-flash-preview",
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        temperature: 0.3,
      }
    });

    const parsed = JSON.parse(response.text || "{}");
    res.json(parsed);
  } catch (error: any) {
    console.error("Diagnostic error:", error);
    res.status(500).json({ error: "Failed to compile diagnostic analyzer." });
  }
});

// Start Express server and integrate Vite middleware
async function startServer() {
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[Ed Alfie & Winmax Advisory] Server listening on http://localhost:${PORT}`);
  });
}

startServer();
