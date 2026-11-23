import dotenv from "dotenv";
import express from "express";

dotenv.config();

const app = express();

const PORT = process.env.PORT || 3001;
const BLYNK_SERVER = process.env.BLYNK_SERVER || "blynk.cloud";
const BLYNK_TOKEN = process.env.BLYNK_AUTH_TOKEN;

app.use(express.json());

app.get("/api/sensor", async (req, res) => {
  try {
    if (!BLYNK_TOKEN) {
      return res.status(500).json({
        error: "Blynk Auth Token belum diatur di .env",
      });
    }

    const temperatureResponse = await fetch(
      `https://${BLYNK_SERVER}/external/api/get?token=${BLYNK_TOKEN}&v0`
    );

    const humidityResponse = await fetch(
      `https://${BLYNK_SERVER}/external/api/get?token=${BLYNK_TOKEN}&v1`
    );

    if (!temperatureResponse.ok || !humidityResponse.ok) {
      throw new Error("Gagal mengambil data dari Blynk");
    }

    const temperatureText = await temperatureResponse.text();
    const humidityText = await humidityResponse.text();

    const temperature = Number(temperatureText);
    const humidity = Number(humidityText);

    if (
      !Number.isFinite(temperature) ||
      !Number.isFinite(humidity)
    ) {
      throw new Error("Data sensor tidak valid");
    }

    res.json({
      temperature,
      humidity,
      device: "ESP32-DHT22",
      status: "online",
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Sensor API error:", error.message);

    res.status(500).json({
      error: "Tidak dapat mengambil data sensor dari Blynk",
      details: error.message,
    });
  }
});

app.get("/api/health", (req, res) => {
  res.json({
    status: "Backend aktif",
    timestamp: new Date().toISOString(),
  });
});

app.listen(PORT, () => {
  console.log(
    `AgroClimate Backend berjalan di http://localhost:${PORT}`
  );
});