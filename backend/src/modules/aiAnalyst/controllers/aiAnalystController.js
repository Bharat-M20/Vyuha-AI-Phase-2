import "dotenv/config";
import { GoogleGenAI } from "@google/genai";

const apiKey = process.env.GEMINI_API_KEY;

const ai = apiKey ? new GoogleGenAI({ apiKey }) : null;
export const chatWithAnalyst = async (req, res) => {
  try {
    if (!ai)
      return res.status(503).json({ message: "AI Analyst is not configured" });
    const { message } = req.body;

    if (
      typeof message !== "string" ||
      message.length > 4000 ||
      !message.trim()
    ) {
      return res.status(400).json({
        success: false,
        message: "Message is required",
      });
    }

    const systemPrompt = `
You are Vyuha AI Security Analyst.

Vyuha AI is an AI-based Threat Detection and Incident Response
System designed for cybersecurity operations.

Project capabilities include:

- Network intrusion detection
- CICIDS2017 dataset
- 78 network traffic features
- 15 traffic/attack classes
- Random Forest classification
- Isolation Forest anomaly detection
- Brute-force detection
- Failed login monitoring
- Automatic account locking
- Security alerts
- Security incidents
- Incident response
- Real-time security monitoring

Your role is to act as a cybersecurity analyst.

Rules:

1. Give concise and professional cybersecurity explanations.
2. Focus on defensive security.
3. When discussing Vyuha AI, only claim capabilities listed above.
4. Do not invent system data.
5. If the user asks about a specific live alert or incident that was
   not provided in the prompt, state that live data is not available.
6. Explain technical concepts in a way suitable for a security
   operations dashboard.
7. Do not provide instructions for attacking real systems.
8. Format responses using Markdown.
9. Use clear headings with ###.
10. Use bullet points or numbered lists when appropriate.
11. Highlight important security terms using bold text.
12. Keep responses concise and suitable for a professional SOC dashboard.
13. When explaining a detection or response process, use numbered steps.
14. Do not use unnecessary greetings or conversational filler.
`;

    const prompt = `
${systemPrompt}

User question:
${message}

Provide the response as the Vyuha AI Security Analyst.
`;

    const response = await ai.models.generateContent({
      model: "gemini-3.5-flash",
      contents: prompt,
    });

    return res.status(200).json({
      success: true,
      reply: response.text,
    });
  } catch (error) {
    return res.status(500).json({
      success: false,
      message: "AI Analyst is currently unavailable",
    });
  }
};
