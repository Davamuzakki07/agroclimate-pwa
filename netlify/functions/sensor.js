export default async () => {
  const token = process.env.BLYNK_AUTH_TOKEN;
  const base = `https://${process.env.BLYNK_SERVER || "blynk.cloud"}/external/api`;
  const ambil = async (path) => {
    const r = await fetch(`${base}/${path}`);
    if (!r.ok) throw new Error(`Blynk ${r.status}`);
    return (await r.text()).trim();
  };
  try {
    if ((await ambil(`isHardwareConnected?token=${token}`)) !== "true")
      return Response.json({ error: "ESP32 sedang offline" }, { status: 503 });
    const temperature = Number(await ambil(`get?token=${token}&v0`));
    const humidity = Number(await ambil(`get?token=${token}&v1`));
    if (!Number.isFinite(temperature) || !Number.isFinite(humidity))
      throw new Error("Data tidak valid");
    return Response.json({ temperature, humidity, timestamp: new Date().toISOString() });
  } catch (e) {
    return Response.json({ error: e.message }, { status: 500 });
  }
};

export const config = { path: "/api/sensor" };