const axios = require("axios");
require("dotenv").config();

const GROQ_API_KEY = process.env.GROQ_API_KEY;
const VISION_MODEL = "meta-llama/llama-4-scout-17b-16e-instruct";

const groq = axios.create({
  baseURL: "https://api.groq.com/openai/v1",
  headers: {
    Authorization: `Bearer ${GROQ_API_KEY}`,
    "Content-Type": "application/json",
  },
});

// 🔥 Now dynamically accepts the exact image type (PNG, JPEG, etc.)
async function summarizeImage(imageBuffer, mimeType = "image/jpeg") {
  console.log(`Starting Groq Vision Analysis for image type: ${mimeType}...`);
  
  try {
    const base64Image = imageBuffer.toString("base64");

    const res = await groq.post("/chat/completions", {
      model: VISION_MODEL,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: "Analyze this image and provide a highly detailed, factual description of its contents, context, and any visible text. If it contains news headlines, social media posts, or AI-generated elements, describe them explicitly."
            },
            {
              type: "image_url",
              image_url: {
                // 🔥 Uses the exact mimeType passed from server.js
                url: `data:${mimeType};base64,${base64Image}` 
              }
            }
          ]
        }
      ],
      temperature: 0.2,
      max_tokens: 500,
    });

    const summaryText = res.data.choices[0]?.message?.content;

    if (summaryText) {
      console.log("✅ Success! Groq Vision generated a description.");
      return { description: summaryText.trim() };
    } else {
      throw new Error("Empty response from Groq");
    }

  } catch (err) {
    const errorDetails = err.response?.data?.error?.message || err.message;
    console.error(`❌ GROQ VISION ERROR: ${errorDetails}`);
    
    return {
      description: "Unable to analyze image. Our AI servers are currently experiencing high traffic.",
    };
  }
}

module.exports = summarizeImage;