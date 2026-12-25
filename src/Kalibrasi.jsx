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
