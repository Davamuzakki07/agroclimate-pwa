import { useState } from "react";

const SARAN = {
  lahan: {
    tPanas: "Pasang paranet (peneduh), siram pagi atau sore, dan tunda pindah tanam saat siang.",
    tDingin: "Lindungi bibit dengan sungkup dan tunda tanam sampai suhu naik.",
    hBasah: "Perlebar jarak tanam, pangkas daun rimbun, jaga drainase, dan waspadai jamur.",
    hKering: "Semprot kabut (misting) pagi atau sore dan beri mulsa.",
  },
  ruangan: {
    tPanas: "Nyalakan kipas atau AC dan buka ventilasi.",
    tDingin: "Kurangi AC atau kipas, atau tambahkan lampu penghangat.",
    hBasah: "Nyalakan exhaust fan atau dehumidifier.",
    hKering: "Nyalakan humidifier atau mist maker.",
  },
};

const TANAH = {
  "Belum dicek": "Tusukkan jari atau kayu sedalam 3–5 cm, lalu pilih kondisinya.",
  Kering: "Siram tanaman sampai tanah lembap merata, jangan sampai tergenang.",
  Lembap: "Cukup. Belum perlu menyiram.",
  Becek: "Hentikan penyiraman dan perbaiki drainase.",
};

export default function Wisdom({ crops, month, temperature, humidity, online, time }) {
  const inPeriod = (c) => {
    const [s, e] = c.crop.m;
    return s <= e ? month >= s && month <= e : month >= s || month <= e;
  };
  const [name, setName] = useState((crops.find(inPeriod) || crops[0]).crop.name);
  const [mode, setMode] = useState("lahan");
  const [soil, setSoil] = useState("Belum dicek");

  const item = crops.find((c) => c.crop.name === name);
  const { crop } = item;
  const live = online && temperature != null && humidity != null;

  const cek = (label, v, [min, max], unit, high, low) => {
    const arah = v > max ? "Terlalu tinggi" : v < min ? "Terlalu rendah" : "Sesuai";
    const saran = v > max ? SARAN[mode][high] : v < min ? SARAN[mode][low]
      : "Pertahankan kondisi ini.";
    return { judul: `${label} ${v.toFixed(1)}${unit}: ${arah}`, saran: `${saran} (ideal ${min}–${max}${unit})`, ok: arah === "Sesuai" };
  };

  const sensor = live ? [
    cek("Suhu", temperature, crop.t, " °C", "tPanas", "tDingin"),
    cek("Kelembapan udara", humidity, crop.h, "%", "hBasah", "hKering"),
  ] : [];

  let hasil;
  if (!live) hasil = "Belum bisa dinilai: sensor tidak mengirim data terbaru.";
  else if (!inPeriod(item)) hasil = `Tunda: ${crop.name} di luar periode tanam contoh bulan ini.`;
  else if (sensor.some((s) => !s.ok) || soil === "Kering" || soil === "Becek") hasil = "Perbaiki kondisi di bawah ini sebelum tanam.";
  else if (soil === "Belum dicek") hasil = "Cek kelembapan tanah dulu sebelum memutuskan.";
  else if (item.color === "red") hasil = "Tunda: data iklim 2020–2025 kurang sesuai.";
  else hasil = "Layak dipertimbangkan untuk tanam.";

  const box = { padding: "10px 12px", borderRadius: 9, marginTop: 8, lineHeight: 1.5, fontSize: 13 };
  const tone = (ok) => ({ ...box, background: ok ? "#e8f5eb" : "#fff3d6" });
  const select = { padding: 7, borderRadius: 8, border: "1px solid #dce9df" };

  return (
    <div style={{ marginTop: 14 }}>
      <div className="ac-row">
        <select style={select} aria-label="Tanaman" value={name} onChange={(e) => setName(e.target.value)}>
          {crops.map((c) => <option key={c.crop.name}>{c.crop.name}</option>)}
        </select>
        <select style={select} aria-label="Lingkungan" value={mode} onChange={(e) => setMode(e.target.value)}>
          <option value="lahan">Lahan terbuka</option>
          <option value="ruangan">Ruangan / greenhouse</option>
        </select>
        <select style={select} aria-label="Kondisi tanah (cek manual)" value={soil} onChange={(e) => setSoil(e.target.value)}>
          {Object.keys(TANAH).map((k) => <option key={k} value={k}>Tanah: {k}</option>)}
        </select>
      </div>

      <div style={tone(hasil.startsWith("Layak"))}><strong>{hasil}</strong></div>

      {sensor.map((s) => (
        <div key={s.judul} style={tone(s.ok)}><strong>{s.judul}</strong><br />{s.saran}</div>
      ))}
      <div style={tone(soil === "Lembap")}>
        <strong>Kelembapan tanah (cek manual): {soil}</strong><br />{TANAH[soil]}
      </div>
      <p className="ac-muted ac-sm">Data sensor terakhir: {time}. Rentang tanaman masih contoh.</p>
    </div>
  );
}
