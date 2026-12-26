// Data dari foto pengujian: DHT22 (LCD) dibandingkan dengan HTC-2 (pembanding)
const DATA = [
  { jam: "17.02", t: 33.3, tRef: 33.3, h: 75.7, hRef: 75 },
  { jam: "17.22", t: 33.1, tRef: 33.1, h: 76.2, hRef: 76 },
  { jam: "17.44", t: 32.6, tRef: 32.6, h: 77.3, hRef: 77 },
];

const rata = (a) => a.reduce((s, v) => s + v, 0) / a.length;
const n = (v, d = 1) => v.toFixed(d).replace(".", ",");

function Tabel({ judul, satuan, sensor, ref_ }) {
  const baris = DATA.map((d) => {
    const s = d[sensor], r = d[ref_], selisih = s - r;
    return { jam: d.jam, s, r, selisih, error: (Math.abs(selisih) / r) * 100 };
  });
  const error = rata(baris.map((b) => b.error));
  const koreksi = -rata(baris.map((b) => b.selisih));
  return (
    <section className="ac-card">
      <div className="ac-head"><div><h3>{judul}</h3><p>Selisih = DHT22 − HTC-2</p></div></div>
      <div className="ac-table-wrap">
        <table className="ac-table">
          <thead><tr><th>Uji</th><th>Jam</th><th>DHT22</th><th>HTC-2</th><th>Selisih</th><th>Error</th><th>Akurasi</th></tr></thead>
          <tbody>
            {baris.map((b, i) => (
              <tr key={b.jam}>
                <td>{i + 1}</td><td>{b.jam}</td><td>{n(b.s)} {satuan}</td><td>{n(b.r)} {satuan}</td>
                <td>{n(b.selisih)}</td><td>{n(b.error, 2)}%</td><td>{n(100 - b.error, 2)}%</td>
              </tr>
            ))}
            <tr>
              <td colSpan="2"><strong>Rata-rata</strong></td>
              <td>{n(rata(baris.map((b) => b.s)), 2)}</td><td>{n(rata(baris.map((b) => b.r)), 2)}</td>
              <td>{n(rata(baris.map((b) => b.selisih)), 2)}</td>
              <td><strong>{n(error, 2)}%</strong></td><td><strong>{n(100 - error, 2)}%</strong></td>
            </tr>
          </tbody>
        </table>
      </div>
      <p className="ac-muted ac-sm">Faktor koreksi rata-rata: {n(koreksi, 2)} {satuan} (belum diterapkan ke data sensor).</p>
    </section>
  );
}

// Regresi linear (kuadrat terkecil): x = DHT22, y = HTC-2
function Regresi({ judul, satuan, sensor, ref_ }) {
  const x = DATA.map((d) => d[sensor]), y = DATA.map((d) => d[ref_]);
  const mx = rata(x), my = rata(y);
  const sxx = x.reduce((s, v) => s + (v - mx) ** 2, 0);
  const syy = y.reduce((s, v) => s + (v - my) ** 2, 0);
  const sxy = x.reduce((s, v, i) => s + (v - mx) * (y[i] - my), 0);
  const b = sxy / sxx, a = my - b * mx;
  const r = sxy / Math.sqrt(sxx * syy);
  const rmse = Math.sqrt(rata(x.map((v, i) => (y[i] - (a + b * v)) ** 2)));
  const tanda = a < 0 ? "−" : "+";

  // Grafik SVG: titik = data, garis = persamaan regresi
  const lo = Math.min(...x, ...y) - 0.3, hi = Math.max(...x, ...y) + 0.3;
  const px = (v) => 45 + ((v - lo) / (hi - lo)) * 340;
  const py = (v) => 210 - ((v - lo) / (hi - lo)) * 195;
  const x1 = Math.min(...x), x2 = Math.max(...x);

  return (
    <section className="ac-card">
      <div className="ac-head"><div><h3>Regresi Linear {judul}</h3><p>X = DHT22, Y = HTC-2 ({satuan})</p></div></div>
      <p><strong>Y = {n(b, 4)}X {tanda} {n(Math.abs(a), 4)}</strong></p>
      <p className="ac-muted ac-sm">r = {n(r, 4)} · R² = {n(r * r, 4)} · RMSE = {n(rmse, 3)} {satuan} · n = {x.length}</p>
      <svg viewBox="0 0 400 240" width="100%" role="img" aria-label={`Grafik regresi ${judul}`} style={{ maxWidth: 520 }}>
        <path d="M45 10V210H390" fill="none" stroke="#9aa89e" />
        <line x1={px(x1)} y1={py(a + b * x1)} x2={px(x2)} y2={py(a + b * x2)} stroke="#d9852e" strokeWidth="2" />
        {x.map((v, i) => <circle key={i} cx={px(v)} cy={py(y[i])} r="5" fill="#2f7d52" />)}
        <g fontSize="11" fill="#6f7e73">
          <text x="45" y="226">{n(lo)}</text><text x="385" y="226" textAnchor="end">{n(hi)}</text>
          <text x="215" y="238" textAnchor="middle">DHT22</text>
          <text x="40" y="210" textAnchor="end">{n(lo)}</text><text x="40" y="18" textAnchor="end">{n(hi)}</text>
          <text x="12" y="115" textAnchor="middle" transform="rotate(-90 12 115)">HTC-2</text>
        </g>
      </svg>
    </section>
  );
}

export default function Kalibrasi() {
  return (
    <>
      <section className="ac-welcome">
        <div>
          <span className="ac-eyebrow">SENSOR CALIBRATION</span>
          <h1>Kalibrasi Sensor</h1>
          <p>Uji perbandingan DHT22 dengan thermo-hygrometer HTC-2, 3 kali pengujian dengan selang sekitar 20 menit.</p>
        </div>
      </section>
      <Tabel judul="Suhu Udara" satuan="°C" sensor="t" ref_="tRef" />
      <Tabel judul="Kelembapan Udara" satuan="%" sensor="h" ref_="hRef" />
      <Regresi judul="Suhu Udara" satuan="°C" sensor="t" ref_="tRef" />
      <Regresi judul="Kelembapan Udara" satuan="%" sensor="h" ref_="hRef" />
      <p className="ac-muted ac-sm">Dengan hanya 3 data (derajat bebas 1) pada rentang sempit, regresi ini bersifat indikatif dan belum dipakai untuk mengoreksi data sensor.</p>
      <section className="ac-card">
        <div className="ac-head"><div><h3>Metode dan Kesimpulan</h3></div></div>
        <p className="ac-dikw-desc">Kedua alat diletakkan berdekatan, lalu pembacaan LCD (DHT22) dan HTC-2 dicatat bersamaan.</p>
        <p className="ac-dikw-desc">Rumus: error = |DHT22 − HTC-2| ÷ HTC-2 × 100%, akurasi = 100% − error.</p>
        <p className="ac-dikw-desc">Pembacaan suhu sama pada ketiga uji. Selisih kelembapan 0,2–0,7% RH; HTC-2 hanya menampilkan angka bulat.</p>
        <p className="ac-dikw-desc">Spesifikasi datasheet DHT22: suhu ±0,5 °C, kelembapan ±2% RH (maksimum ±5% RH).</p>
        <p className="ac-dikw-desc">Keterbatasan: hanya 3 data pada rentang kondisi sempit, dan HTC-2 adalah alat pembanding, bukan standar tersertifikasi laboratorium.</p>
      </section>
      <section className="ac-card">
        <div className="ac-head"><div><h3>Dokumentasi</h3><p>Foto tiap pengujian</p></div></div>
        <div className="ac-grid3">
          {DATA.map((d, i) => (
            <figure key={d.jam} style={{ margin: 0 }}>
              <img src={`/kalibrasi/uji${i + 1}.jpg`} alt={`Pengujian ${i + 1}`} style={{ width: "100%", borderRadius: 10 }} />
              <figcaption className="ac-muted ac-sm">Uji {i + 1} · pukul {d.jam}</figcaption>
            </figure>
          ))}
        </div>
      </section>
    </>
  );
}
