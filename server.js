import express from "express";
import axios from "axios";
import cors from "cors";
import dotenv from "dotenv";
import { createClient } from "@supabase/supabase-js";

dotenv.config();

const app = express();
app.use(express.json());
app.use(cors());
app.use(express.static("public"));

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_KEY
);

async function getSpotifyToken() {
  const response = await axios.post(
    "https://accounts.spotify.com/api/token",
    new URLSearchParams({ grant_type: "client_credentials" }),
    {
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      auth: {
        username: process.env.SPOTIFY_CLIENT_ID,
        password: process.env.SPOTIFY_CLIENT_SECRET
      }
    }
  );
  return response.data.access_token;
}

function generateMessage(songTitle) {
  return `yo, i just checked your latest release "${songTitle}".
your vocal tone fits this style really well.
are you working on new music at the moment?`;
}

app.post("/generate", async (req, res) => {
  const { amount, genre, user_id } = req.body;

  try {
    const token = await getSpotifyToken();

    const search = await axios.get("https://api.spotify.com/v1/search", {
      headers: { Authorization: `Bearer ${token}` },
      params: {
        q: `genre:${genre}`,
        type: "artist",
        limit: 50
      }
    });

    const results = [];

    for (let artist of search.data.artists.items) {
      if (results.length >= amount) break;

      const topTracks = await axios.get(
        `https://api.spotify.com/v1/artists/${artist.id}/top-tracks?market=US`,
        { headers: { Authorization: `Bearer ${token}` } }
      );

      const latestSong =
        topTracks.data.tracks[0]?.name || "your latest release";

      await supabase.from("artists").insert({
        user_id,
        spotify_id: artist.id,
        name: artist.name,
        spotify_url: artist.external_urls.spotify,
        latest_song: latestSong
      });

      results.push({
        name: artist.name,
        spotify: artist.external_urls.spotify,
        message: generateMessage(latestSong)
      });
    }

    res.json(results);
  } catch (err) {
    res.status(500).json({ error: "Generation failed" });
  }
});

app.listen(process.env.PORT || 3000);
