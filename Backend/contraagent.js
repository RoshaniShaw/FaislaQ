const {
  tavilySearch,
  duckSearch,
  wikiSearch,
} = require("./utils/searchService");

async function contraAgent(claim) {
  try {
    let evidence = [];

    const query = `${claim} false OR fake OR debunked OR controversy`;

    // 🔥 TAVILY
    const tavilyResults = await tavilySearch(query);

    if (tavilyResults && tavilyResults.length > 0) {
      tavilyResults.forEach((item) => {
        evidence.push({
          text: item.content,
          source: item.url,
        });
      });
    }

    // 🦆 DUCKDUCKGO
    if (evidence.length === 0) {
      const ddg = await duckSearch(query);

      if (ddg?.AbstractText) {
        evidence.push({
          text: ddg.AbstractText,
          source: ddg.AbstractURL || "DuckDuckGo",
        });
      }
    }

    // 📚 WIKIPEDIA
    if (evidence.length === 0) {
      const wiki = await wikiSearch(claim);

      if (wiki?.extract) {
        evidence.push({
          text: wiki.extract,
          source: wiki.content_urls?.desktop?.page || "Wikipedia",
        });
      }
    }

    // 🔁 FALLBACK
    if (evidence.length === 0) {
      evidence.push({
        text: `No strong contradicting evidence found for "${claim}"`,
        source: "Fallback",
      });
    }

    return {
      claim,
      contra: evidence,
    };

  } catch (err) {
    console.error("CONTRA ERROR:", err.message);

    return {
      claim,
      contra: [
        {
          text: "Error retrieving contra evidence",
          source: "Error",
        },
      ],
    };
  }
}

module.exports = contraAgent;