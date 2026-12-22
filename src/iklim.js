import { useEffect, useState } from "react";

// Kota Serang, Banten (titik perkiraan pusat kota)
const URL_API = "https://archive-api.open-meteo.com/v1/archive?latitude=-6.12&longitude=106.15" +
  "&start_date=2020-01-01&end_date=2025-12-31" +
  "&daily=temperature_2m_mean,relative_humidity_2m_mean,precipitation_sum&timezone=Asia%2FJakarta";

const KOSONG = {
  location: "Kota Serang, Banten", period: "2020–2025",
  temperature: null, humidity: null, rainfall: null,
  wetMonths: null, humidMonths: null, dryMonths: null,
  oldeman: null, siap: false, error: "",
};

const rata = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const bulat = (v) => Math.round(v * 10) / 10;

function olah({ time, temperature_2m_mean: t, relative_humidity_2m_mean: h, precipitation_sum: r }) {
  if ([t, h, r].some((a) => a.some((v) => v == null))) throw new Error("Data tidak lengkap");

  // total curah hujan tiap bulan, contoh kunci "2020-01"
  const perBulan = {};
  time.forEach((d, i) => { const k = d.slice(0, 7); perBulan[k] = (perBulan[k] || 0) + r[i]; });
  const total = Object.values(perBulan);
  const tahun = total.length / 12;

  // Schmidt-Ferguson: basah > 100 mm, kering < 60 mm, dirata-ratakan per tahun
  const wet = total.filter((v) => v > 100).length / tahun;
  const dry = total.filter((v) => v < 60).length / tahun;

  // Oldeman: bulan basah (>= 200 mm) berturut-turut dari rata-rata tiap bulan
  const bulanan = Array.from({ length: 12 }, (_, m) =>
    rata(Object.keys(perBulan).filter((k) => Number(k.slice(5)) === m + 1).map((k) => perBulan[k])));
  let urut = 0, maks = 0;
  [...bulanan, ...bulanan].forEach((v) => { urut = v >= 200 ? urut + 1 : 0; maks = Math.max(maks, urut); });
  maks = Math.min(maks, 12);
  const zona = maks > 9 ? "A" : maks >= 7 ? "B" : maks >= 5 ? "C" : maks >= 3 ? "D" : "E";

  return {
    ...KOSONG, siap: true,
    temperature: bulat(rata(t)), humidity: bulat(rata(h)),
    rainfall: Math.round(total.reduce((s, v) => s + v, 0) / tahun),
    wetMonths: bulat(wet), dryMonths: bulat(dry), humidMonths: bulat(12 - wet - dry),
    oldeman: { zona, bulanBasah: maks },
  };
}

export function useIklim() {
  const [iklim, setIklim] = useState(KOSONG);
  useEffect(() => {
    fetch(URL_API)
      .then((res) => { if (!res.ok) throw new Error(`Open-Meteo ${res.status}`); return res.json(); })
      .then((json) => setIklim(olah(json.daily)))
      .catch((e) => setIklim({ ...KOSONG, error: e.message }));
  }, []);
  return iklim;
}