import { defineConfig, type Connect } from "vite";
import react from "@vitejs/plugin-react";
import { fetchYouTubeWatchMetadata } from "./functions/lib/youtubeWatchParser";

function attachYouTubeMiddleware(middlewares: Connect.Server) {
  middlewares.use("/api/youtube", async (req, res, next) => {
    if (req.method !== "GET") {
      next();
      return;
    }
    const reqUrl = new URL(req.url || "/", "http://localhost");
    const rawId = reqUrl.searchParams.get("id")?.trim() || "";
    if (!/^[a-zA-Z0-9_-]{11}$/.test(rawId)) {
      res.statusCode = 400;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ error: "Invalid YouTube video id" }));
      return;
    }
    const meta = await fetchYouTubeWatchMetadata(rawId);
    if (!meta) {
      res.statusCode = 502;
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ error: "Metadata unavailable" }));
      return;
    }
    res.statusCode = 200;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(JSON.stringify(meta));
  });
}

export default defineConfig({
  plugins: [
    react(),
    {
      name: "local-youtube-metadata-api",
      configureServer(server) {
        attachYouTubeMiddleware(server.middlewares);
      },
      configurePreviewServer(server) {
        attachYouTubeMiddleware(server.middlewares);
      },
    },
  ],
});
