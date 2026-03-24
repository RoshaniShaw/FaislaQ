const {
  tavilySearch,
  duckSearch,
  wikiSearch,
} = require("./utils/searchService");

async function proAgent(claim) {
  try {
    let evidence = [];

    // 🔥 STEP 1: TAVILY (PRIMARY)
    const tavilyResults = await tavilySearch(claim);

    if (!tavilyResults) {
  console.log("⚠️ Tavily failed");
}

    if (tavilyResults && tavilyResults.length > 0) {
      tavilyResults.forEach((item) => {
        evidence.push({
          text: item.content,
          source: item.url,
        });
      });
    }

    // 🦆 STEP 2: DUCKDUCKGO
    if (evidence.length === 0) {
      const ddg = await duckSearch(claim);

      if (ddg?.AbstractText) {
        evidence.push({
          text: ddg.AbstractText,
          source: ddg.AbstractURL || "DuckDuckGo",
        });
      }
    }

    // 📚 STEP 3: WIKIPEDIA
    if (evidence.length === 0) {
      const wiki = await wikiSearch(claim);

      if (wiki?.extract) {
        evidence.push({
          text: wiki.extract,
          source: wiki.content_urls?.desktop?.page || "Wikipedia",
        });
      }
    }

    // 🔁 STEP 4: FALLBACK
    if (evidence.length === 0) {
      evidence.push({
        text: `No strong supporting evidence found for "${claim}"`,
        source: "Fallback",
      });
    }

    return {
      claim,
      pro: evidence,
    };

  } catch (err) {
    console.error("PRO AGENT ERROR:", err.message);

    return {
      claim,
      pro: [
        {
          text: "Error retrieving supporting evidence",
          source: "Error",
        },
      ],
    };
  }
}

module.exports = proAgent;