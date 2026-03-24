require("dotenv").config();
const express = require("express");
const cors = require("cors");
const axios = require("axios");
const PDFDocument = require("pdfkit");
const proAgent = require("./proagent");
const contraAgent = require("./contraagent");
const { db } = require("./firebaseadmin");
const multer = require("multer");
const summarizeImage = require("./SummaryTool");

const storage = multer.memoryStorage();
const upload = multer({ storage: storage });
const app = express();
app.use(cors());
app.use(express.json());

const GROQ_API_KEY = process.env.GROQ_API_KEY;
const MODEL = "llama-3.1-8b-instant";

const groq = axios.create({
  baseURL: "https://api.groq.com/openai/v1",
  headers: {
    Authorization: `Bearer ${GROQ_API_KEY}`,
    "Content-Type": "application/json",
  },
});

function safeJsonParse(raw, fallback) {
  try {
    const jsonMatch = raw.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      let jsonStr = jsonMatch[0].trim();
      // Find the actual end of the JSON object
      let braceCount = 0;
      let endIndex = -1;
      for (let i = 0; i < jsonStr.length; i++) {
        if (jsonStr[i] === '{') braceCount++;
        if (jsonStr[i] === '}') {
          braceCount--;
          if (braceCount === 0) {
            endIndex = i;
            break;
          }
        }
      }
      if (endIndex !== -1) {
        return JSON.parse(jsonStr.substring(0, endIndex + 1));
      }
    }
  } catch (err) {
    console.error("JSON Parse Error:", err.message, "Raw:", raw.slice(0, 100));
  }
  return fallback;
}

async function convertImageDescriptionToJson(imageText) {
  try {
    const prompt = `You are an assistant that converts a raw image caption or description into a concise JSON structure suitable for fact-checking analysis.\n\nImage text:\n"""${imageText}"""\n\nReturn ONLY valid JSON with keys:\n- "summary" (one short phrase),\n- "objects" (array of detected objects),\n- "scene" (brief description),\n- "mood" (optional),\n- "confidence" (0-100).`;

    const response = await groq.post("/chat/completions", {
      model: MODEL,
      messages: [{ role: "user", content: prompt }],
      temperature: 0.2,
    });

    return safeJsonParse(response.data.choices[0].message.content, {
      summary: imageText.slice(0, 300),
      objects: [],
      scene: "",
      mood: "",
      confidence: 40,
    });
  } catch (err) {
    console.error("JSON conversion failed:", err.message);
    return { summary: imageText.slice(0, 300), objects: [], scene: "", mood: "", confidence: 40 };
  }
}


// ================= CLAIM EXTRACTION =================
async function extractClaims(jsonText) {
  // Parse the JSON description
  let description;
  try {
    description = JSON.parse(jsonText);
  } catch {
    // Fallback to treating as plain text
    description = { description: jsonText };
  }

  const prompt = `
Extract factual claims from this image description.
Focus on verifiable statements, dates, numbers, events, or assertions.

Image Description:
${JSON.stringify(description, null, 2)}

Return ONLY JSON array of claims:
["claim1", "claim2", "claim3"]
`;

  const res = await groq.post("/chat/completions", {
    model: MODEL,
    messages: [{ role: "user", content: prompt }],
    temperature: 0.2,
  });

  const raw = res.data.choices[0].message.content.trim();

  try {
    const jsonMatch = raw.match(/\[[\s\S]*\]/); // Look for array
    if (jsonMatch) {
      let jsonStr = jsonMatch[0].trim();
      
      // Find actual end of array
      let bracketCount = 0;
      let endIndex = -1;
      for (let i = 0; i < jsonStr.length; i++) {
        if (jsonStr[i] === '[') bracketCount++;
        if (jsonStr[i] === ']') {
          bracketCount--;
          if (bracketCount === 0) {
            endIndex = i;
            break;
          }
        }
      }
      if (endIndex !== -1) {
        return JSON.parse(jsonStr.substring(0, endIndex + 1));
      }
    }
    throw new Error("No JSON array found");
  } catch {
    // Fallback: extract from description text
    const text = description.description || jsonText;
    return [text.substring(0, 200) + "..."];
  }
}


// ================= VERIFY ROUTE =================
app.post("/verify", async (req, res) => {
  try {
    const { text, userId } = req.body;

    if (!userId) {
      return res.status(401).json({ error: "User not authenticated" });
    }

    const claims = await extractClaims(text);
    const finalResults = [];

    for (let claim of claims) {

      // 🔥 AGENTS
      const proData = await proAgent(claim);
      const contraData = await contraAgent(claim);

      // ✅ FORMAT EVIDENCE FOR LLM (TRUNCATED TO AVOID CRASH)
      const proText = (proData.pro || [])
        .slice(0, 5) // limit number of sources
        .map(e => `- ${(e.text || "").slice(0, 500)} (Source: ${e.source})`)
        .join("\n");

      const contraText = (contraData.contra || [])
        .slice(0, 5) // limit number of sources
        .map(e => `- ${(e.text || "").slice(0, 500)} (Source: ${e.source})`)
        .join("\n");

      // 🔥 JUDGE PROMPT
      const judgePrompt = `
You are a STRICT fact-checking API.

Your task: determine if the Claim is TRUE, FALSE, PARTIAL, or UNVERIFIABLE.

### Rules:
1. Output ONLY valid JSON. No explanation before or after. No markdown.
2. "verdict" must be one of: "true", "false", "partial", "unverifiable".
3. If PRO evidence strongly supports it and CONTRA is weak -> "true".
4. If CONTRA strongly debunks it and PRO is weak -> "false".
5. If both sides have valid points -> "partial".
6. If no strong evidence exists -> "unverifiable".
7. ⚠️ TIME-SENSITIVE CHECK: If the claim involves a person's role, position,
   record, or status — check if it is still valid.
   If it was true in the past but may be outdated now, set verdict to "partial"
   and mention it in the summary like:
   "This was true as of [year] but may have changed."

-------------------------------------
Claim: "${claim}"
PRO EVIDENCE (Supporting):
${proText}
CONTRA EVIDENCE (Contradicting):
${contraText}
-------------------------------------
Return ONLY this JSON:
{
  "claim": "${claim}",
  "verdict": "true | false | partial | unverifiable",
  "confidence": 0-100,
  "summary": "One short sentence explaining the verdict.",
  "time_sensitive": true or false
}
`;


      let final;

      try {
        const resLLM = await groq.post("/chat/completions", {
          model: MODEL,
          messages: [{ role: "user", content: judgePrompt }],
          temperature: 0.1,
        });

        const raw = resLLM.data.choices[0].message.content.trim();

        const jsonMatch = raw.match(/\{[\s\S]*\}/); // extract JSON only
        if (!jsonMatch) throw new Error("No JSON found in response");
        final = JSON.parse(jsonMatch[0]);

      } catch (err) {
        console.error("LLM VERIFICATION FAILED:", err.message);

        final = {
          claim,
          verdict: "unverifiable",
          confidence: 50,
          summary: "Could not properly verify this claim due to server issues.",
        };
      }

      // Cleanup summary from any accidental artifacts
      if (final.summary) {
        final.summary = final.summary
          .replace(/\{.*?\}/g, "") // remove accidental JSON
          .replace(/```/g, "") // remove markdown artifacts
          .trim();
      }

      // ✅ FINAL STRUCTURE (CLEANED FOR FIRESTORE LIMITS)
      const cleanEvidence = [...(proData.pro || []), ...(contraData.contra || [])].map(e => ({
        text: (e.text || "").slice(0, 1000), // truncate for firestore
        source: e.source || "Unknown"
      }));

      finalResults.push({
        ...final,
        pro: (proData.pro || []).length,
        contra: (contraData.contra || []).length,
        evidence: cleanEvidence,
      });
    }

    // ✅ STORE IN FIRESTORE (SAFE WRAP)
    try {
// 🔥 CREATE FINAL SUMMARY + VERDICT
const finalSummary = finalResults.map(c => c.summary).join(" ");

const finalVerdict = (() => {
  let trueCount = 0, falseCount = 0, partialCount = 0;

  finalResults.forEach(c => {
    const v = (c.verdict || "").toLowerCase();

    if (v === "true") trueCount++;
    else if (v === "false") falseCount++;
    else partialCount++;
  });

  if (trueCount > falseCount && trueCount > partialCount) return "true";
  if (falseCount > trueCount && falseCount > partialCount) return "false";
  return "partial";
})();

await db.collection("chats").add({
  userId,
  input: text,
  result: finalResults,

  // ✅ NEW FIELDS
  summary: finalSummary,
  verdict: finalVerdict,

  createdAt: new Date(),
});
    } catch (dbError) {
      console.error("[Firestore Error] Failed to save chat:", dbError.message);
      // Don't fail the whole request just because history save failed
    }

    res.json({
      success: true,
      claims: finalResults,
    });

  } catch (error) {
  console.error("VERIFY ERROR:", error);

  res.status(500).json({
    error: "Verification failed",
  });
}

});

app.post("/verify-image", upload.single("image"), async (req, res) => {
  try {
    const { userId, type } = req.body; // 'type' comes from your UI buttons!

    if (!req.file) {
      return res.status(400).json({ error: "No image uploaded" });
    }

    // 🔥 STEP 1: IMAGE → SUMMARY
    const summaryData = await summarizeImage(req.file.buffer, req.file.mimetype);

    let imageText = summaryData?.description || "No description found";
    if (imageText.length > 1500) {
      imageText = imageText.slice(0, 1500) + "...";
    }

    // 🛑 If Vision fails due to high traffic, fallback gracefully
    if (imageText.toLowerCase().includes("unable to analyze image")) {
      return res.status(503).json({ error: imageText });
    }

    // 🔥 STEP 1.5: Convert raw description to structured JSON
    const imageJson = await convertImageDescriptionToJson(imageText);
    const imageJsonText = JSON.stringify(imageJson);

    // 🔥 STEP 2: DETECT TYPE (Respect UI Button or fallback to LLM)
    const classifyPrompt = `
You are an AI classifier. Analyze this image description:
"${imageText}"

Classify it into ONE category:
1. "news" (real-world events, headlines, reports)
2. "content" (social media, AI generated, edits)
3. "poster" (banners, ads, logos, promotional graphics)

Return ONLY JSON: { "type": "news | content | poster" }
`;

    const classifyRes = await groq.post("/chat/completions", {
      model: MODEL,
      messages: [{ role: "user", content: classifyPrompt }],
      temperature: 0,
    });

    const raw = classifyRes.data.choices[0].message.content;
    let classification = { type: "unverifiable" };
    
    try {
      const jsonMatch = raw.match(/\{[\s\S]*\}/);
      if (jsonMatch) classification = JSON.parse(jsonMatch[0]);
    } catch (parseErr) {
      console.error("Classification Parse Error:", parseErr.message);
    }

    // ✅ FIX: Force the backend to respect the UI button! 
    const detectedType = type ? type.toLowerCase() : (classification.type || "").toLowerCase();
    console.log(`Routing image to: ${detectedType} flow`);

    // 🛑 STOP CASE: Posters don't need fact-checking
    if (detectedType.includes("poster")) {
      await db.collection("chats").add({
        userId,
        input: "[IMAGE]",
        result: [{ verdict: "unverifiable", summary: "Poster detected" }],
        summary: "Poster detected",
        verdict: "unverifiable",
        createdAt: new Date(),
      });

      return res.json({
        type: "poster",
        message: "This image was generated for special purpose, contact the authorities of this image to know more.",
      });
    }

    // ================= UNIFIED NEWS & CONTENT FLOW =================
    // 🔥 Both News and Content now go through the full Agentic Pipeline!
    if (detectedType.includes("news") || detectedType.includes("content")) {

      const claims = await extractClaims(imageJsonText);
      const results = [];

      for (let claim of claims) {
        // 🔥 AGENTS ENGAGED
        const proData = await proAgent(claim);
        const contraData = await contraAgent(claim);

        const proText = (proData.pro || []).slice(0, 5).map(e => `- ${(e.text || "").slice(0, 500)} (Source: ${e.source})`).join("\n");
        const contraText = (contraData.contra || []).slice(0, 5).map(e => `- ${(e.text || "").slice(0, 500)} (Source: ${e.source})`).join("\n");

        // 🔥 VERBOSE JUDGE PROMPT
        const judgePrompt = `
You are a STRICT fact-checking API.
Your task: determine if the Claim is TRUE, FALSE, PARTIAL, or UNVERIFIABLE.

### Rules:
1. Output ONLY valid JSON. No explanation before or after.
2. "verdict" must be one of: "true", "false", "partial", "unverifiable".
3. Evaluate both PRO and CONTRA evidence carefully.

-------------------------------------
Claim: "${claim}"
PRO EVIDENCE:
${proText}
CONTRA EVIDENCE:
${contraText}
-------------------------------------
Return ONLY this JSON:
{
 "claim": "${claim}",
 "verdict": "true | false | partial | unverifiable",
 "confidence": 0-100,
 "summary": "Provide a highly detailed, verbose explanation (3 to 4 sentences) of WHY this verdict was reached. Clearly cite what the PRO and CONTRA sources said so the user understands the exact reasoning behind this tag."
}
`;

        let final;
        try {
          const judgeRes = await groq.post("/chat/completions", {
            model: MODEL,
            messages: [{ role: "user", content: judgePrompt }],
            temperature: 0.2,
          });

          const rawJudge = judgeRes.data.choices[0].message.content;
          const match = rawJudge.match(/\{[\s\S]*\}/);
          final = JSON.parse(match[0]);

        } catch {
          final = {
            claim,
            verdict: "unverifiable",
            confidence: 50,
            summary: "Could not completely verify this claim due to processing errors.",
          };
        }

        const cleanEvidence = [...(proData.pro || []), ...(contraData.contra || [])].map(e => ({
          text: (e.text || "").slice(0, 1000),
          source: e.source || "Unknown"
        }));

        results.push({
          ...final,
          pro: (proData.pro || []).length,
          contra: (contraData.contra || []).length,
          evidence: cleanEvidence,
        });
      }
      
      await db.collection("chats").add({
        userId,
        input: "[IMAGE]",
        result: results,
        summary: imageJson.summary || imageText,
        verdict: results.length > 0 ? results[0].verdict : "unverifiable",
        createdAt: new Date(),
      });

      // ✅ FIX: Always return type "news" to force the UI to render the rich cards and allow PDF generation!
      return res.json({
        type: "news", 
        summary: imageJson.summary || imageText,
        claims: results,
      });
    }

    // Fallback
    return res.json({
      type: "unverifiable",
      summary: imageText,
      result: { verdict: "unverifiable", summary: "The image type could not be clearly identified." }
    });

  } catch (error) {
    console.error("IMAGE VERIFY ERROR:", error);
    res.status(500).json({ error: "Image verification failed" });
  }
});


// ================= HISTORY =================
app.get("/history/:userId", async (req, res) => {
  try {
    const { userId } = req.params;

    console.log(`[Firestore] Fetching history for userId: ${userId}`);

    const snapshot = await db
      .collection("chats")
      .where("userId", "==", userId)
      .orderBy("createdAt", "desc")
      .get();

    const chats = [];

    snapshot.forEach((doc) => {
      chats.push({
        id: doc.id,
        ...doc.data(),
      });
    });

    console.log(`[Firestore] Found ${chats.length} chats`);
    res.json({ chats });

  } catch (error) {
    console.error("[Firestore Error] Fetching history failed:", error);
    
    // Check if it's a missing index error (standard for Firestore where+orderBy)
    if (error.message && error.message.includes("FAILED_PRECONDITION")) {
      console.warn("⚠️ Firestore index missing! Follow the link in the error above to create it.");
    }
    
    res.status(500).json({ 
      error: "Failed to fetch history", 
      details: error.message 
    });
  }
});


// ================= PDF =================
app.post("/generate-pdf", async (req, res) => {
  try {
    const { claims } = req.body;

    const doc = new PDFDocument({ margin: 20, size: "A4" });

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", "attachment; filename=FaislaQ_Report.pdf");

    doc.pipe(res);

    // TITLE
    doc.fontSize(16).text("FaislaQ Verification Report", { align: "center" });
    doc.moveDown(1.5);

    // TABLE SETTINGS
    const startX = 20;
    let y = doc.y;

    const colWidths = [90, 60, 60, 80, 80, 120];

    const headers = ["Claim", "Verdict", "Confidence", "Pro", "Contra", "Sources"];

    // DRAW HEADER
    let x = startX;
    headers.forEach((header, i) => {
      doc.fontSize(9).text(header, x, y, { width: colWidths[i], bold: true });
      x += colWidths[i];
    });

    y += 20;

    // DRAW ROWS
    for (const c of claims) {

      let rowHeight = 0;

      const rowData = [
        c.claim,
        c.verdict,
        c.confidence + "%",
        `Pro: ${c.pro}`,
        `Contra: ${c.contra}`,
        (c.evidence || []).map(e => e.source || e).join("\n")
      ];

      // Calculate dynamic height
rowData.forEach((text, i) => {

  if (i === 5) {
    const links = (c.evidence || []).map(e => e.source || e);

    let totalHeight = 0;

    links.forEach(link => {
      totalHeight += doc.heightOfString(link, {
        width: colWidths[i]
      }) + 5;
    });

    if (totalHeight > rowHeight) rowHeight = totalHeight;

  } else {
    const height = doc.heightOfString(String(text), {
      width: colWidths[i]
    });

    if (height > rowHeight) rowHeight = height;
  }
});

      // PAGE BREAK
      if (y + rowHeight > doc.page.height - 40) {
        doc.addPage();
        y = 20;
      }

      // DRAW EACH CELL
      x = startX;

      rowData.forEach((text, i) => {

if (i === 5) {
  let linkY = y; // ✅ separate Y for links

  const links = (c.evidence || []).map(e => e.source || e);

  links.forEach(link => {
    doc
      .fillColor("blue")
      .text(link, x, linkY, {
        width: colWidths[i],
        link: link,
        underline: true
      });

    // ✅ move down properly based on actual text height
    linkY += doc.heightOfString(link, {
      width: colWidths[i]
    }) + 5;
  });

  doc.fillColor("black");

} else {
  doc.text(String(text), x, y, {
    width: colWidths[i]
  });
}

        x += colWidths[i];
      });

      y += rowHeight + 10;
    }

    doc.end();

  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Failed to generate PDF" });
  }
});


// ================= HEALTH =================
app.get("/health", async (req, res) => {
  try {
    const response = await groq.post("/chat/completions", {
      model: MODEL,
      messages: [{ role: "user", content: "Say OK" }],
      max_tokens: 5,
    });

    res.json({
      status: "healthy",
      response: response.data.choices[0].message.content,
    });

  } catch (error) {
    res.status(500).json({ status: "error" });
  }
});

app.listen(process.env.PORT || 5000, () => {
  console.log("Server running on port " + process.env.PORT);
});