const axios = require("axios");

const TAVILY_API_KEY = process.env.TAVILY_API_KEY;

// ================= TAVILY =================
async function tavilySearch(query) {
  try {
    const res = await axios.post(
      "https://api.tavily.com/search",
      {
        api_key: TAVILY_API_KEY,
        query: query,
        search_depth: "basic",
        max_results: 3,
      }
    );

    return res.data.results || [];
  } catch (err) {
    console.error("Tavily Error:", err.message);
    return null;
  }
}

// ================= DUCKDUCKGO =================
async function duckSearch(query) {
  try {
    const res = await axios.get("https://api.duckduckgo.com/", {
      params: {
        q: query,
        format: "json",
        no_redirect: 1,
        no_html: 1,
      },
    });

    return res.data;
  } catch (err) {
    console.error("DuckDuckGo Error:", err.message);
    return null;
  }
}

// ================= WIKIPEDIA =================
async function wikiSearch(query) {
  try {
    const res = await axios.get(
      "https://en.wikipedia.org/api/rest_v1/page/summary/" +
        encodeURIComponent(query),
      {
        headers: {
          "User-Agent": "FaislaQ-App/1.0",
        },
      }
    );

    return res.data;
  } catch (err) {
    console.error("Wikipedia Error:", err.message);
    return null;
  }
}

module.exports = {
  tavilySearch,
  duckSearch,
  wikiSearch,
};