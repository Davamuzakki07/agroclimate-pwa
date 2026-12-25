import { useState, useEffect, useMemo, useCallback } from "react";
import {
  LayoutDashboard, Activity, History, Settings, Sprout, Thermometer, Droplets,
  Wifi, WifiOff, TrendingUp, TrendingDown, Menu, Clock, RefreshCw, Cloud,
  AlertTriangle, CheckCircle2, XCircle, ChevronRight, X, Download, CalendarDays,
  BarChart3, CloudRain, Database, Gauge, Layers
} from "lucide-react";
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip
} from "recharts";
import { useIklim } from "./iklim";
  import Kalibrasi from "./Kalibrasi";
import Wisdom from "./Wisdom";

const STORAGE_KEY = "agroclimate-history";
const MAX_POINTS = 300;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];


// t = suhu (°C), h = kelembapan (%), r = curah hujan (mm/tahun), m = [bulan mulai, bulan akhir]
const CROPS = [
  { name: "Padi", icon: "🌾", category: "Tanaman pangan", t: [24, 30], h: [70, 85], r: [1500, 2500], m: [11, 2], season: "Awal musim hujan" },
  { name: "Jagung", icon: "🌽", category: "Tanaman pangan", t: [21, 30], h: [60, 80], r: [500, 1200], m: [3, 5], season: "Peralihan musim" },
  { name: "Kedelai", icon: "🫘", category: "Tanaman pangan", t: [20, 30], h: [60, 75], r: [500, 1500], m: [4, 6], season: "Peralihan musim" },
  { name: "Cabai", icon: "🌶️", category: "Hortikultura", t: [22, 28], h: [60, 80], r: [600, 1250], m: [4, 7], season: "Peralihan musim" },
  { name: "Tomat", icon: "🍅", category: "Hortikultura", t: [18, 27], h: [60, 80], r: [600, 1200], m: [5, 8], season: "Musim relatif kering" },
];

const MENUS = [
  { name: "Dashboard", icon: LayoutDashboard },
  { name: "Monitoring Mikroklimat", icon: Activity },
  { name: "Analisis Mikroklimat", icon: BarChart3 },
  { name: "Klasifikasi Iklim", icon: Cloud },
  { name: "Kesesuaian Tanaman", icon: Sprout },
  { name: "Pertimbangan Waktu Tanam", icon: CalendarDays },
  { name: "Piramida DIKW", icon: Layers },
  { name: "Kalibrasi Sensor", icon: Gauge },
  { name: "Riwayat Data", icon: History },
  { name: "Pengaturan", icon: Settings },
];

/* ===== HELPER ===== */
const readHistory = () => {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]"); } catch { return []; }
};
const formatTime = (d) => new Date(d).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
const formatDate = (d) => new Date(d).toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
const fmt = (v, u = "") => (v == null ? "--" : `${v.toFixed(1)} ${u}`.trim());
const inRange = (v, [a, b]) => v >= a && v <= b;
const inMonths = (m, [s, e]) => (s <= e ? m >= s && m <= e : m >= s || m <= e);
const monthLabel = ([s, e]) => `${MONTHS[s - 1]}–${MONTHS[e - 1]}`;

const tempCondition = (v) => v == null ? "Menunggu data" : v < 20 ? "Relatif dingin" : v <= 28 ? "Rentang sedang" : v <= 32 ? "Relatif hangat" : "Relatif panas";
const humCondition = (v) => v == null ? "Menunggu data" : v < 40 ? "Relatif kering" : v <= 70 ? "Rentang sedang" : "Relatif lembap";

// Evaluasi kesesuaian: dihitung dari rentang kebutuhan tanaman vs nilai yang diberikan
function evaluateCrop(crop, { t, h, r }) {
  const checks = {
    t: t == null ? null : inRange(t, crop.t),
    h: h == null ? null : inRange(h, crop.h),
    r: r == null ? null : inRange(r, crop.r),
  };
  const valid = Object.values(checks).filter((c) => c !== null);
  const ok = valid.filter(Boolean).length;
  const ratio = valid.length ? ok / valid.length : 0;
  const status = ratio === 1 ? "Sesuai" : ratio >= 0.6 ? "Cukup Sesuai" : "Kurang Sesuai";
  const color = ratio === 1 ? "green" : ratio >= 0.6 ? "yellow" : "red";
  return { checks, ok, total: valid.length, status, color };
}

// Schmidt-Ferguson: Q = bulan kering ÷ bulan basah
function schmidtFerguson(dry, wet) {
  const q = wet ? dry / wet : Infinity;
  const types = [[0.143, "A", "Sangat basah"], [0.333, "B", "Basah"], [0.6, "C", "Agak basah"], [1, "D", "Sedang"], [1.67, "E", "Agak kering"], [3, "F", "Kering"], [7, "G", "Sangat kering"]];
  const hit = types.find(([max]) => q < max);
  return { q, type: hit ? hit[1] : "H", label: hit ? hit[2] : "Luar biasa kering" };
}

/* ===== KOMPONEN ===== */
function StatCard({ title, value, unit, icon: Icon, color, background, subtitle, change }) {
  return (
    <div className="ac-card ac-stat">
      <div className="ac-row">
        <div className="ac-icon" style={{ color, background }}><Icon size={20} /></div>
        <span className="ac-muted">{title}</span>
      </div>
      <div className="ac-big">{value ?? "--"}<small>{unit}</small></div>
      <div className="ac-muted ac-sm ac-row">
        {change != null ? (
          <>
            {change >= 0 ? <TrendingUp size={14} /> : <TrendingDown size={14} />}
            <span>{change >= 0 ? "+" : ""}{change.toFixed(1)} {unit} dari pengukuran sebelumnya</span>
          </>
        ) : <span>{subtitle || "Belum tersedia"}</span>}
      </div>
    </div>
  );
}

function ChartCard({ title, subtitle, data, dataKey, color, fill, unit, icon: Icon }) {
  const values = data.map((d) => d[dataKey]).filter((v) => typeof v === "number");
  const min = values.length ? Math.min(...values) : 0;
  const max = values.length ? Math.max(...values) : 10;
  const pad = Math.max((max - min) * 0.3, unit === "%" ? 2 : 1);
  return (
    <section className="ac-card">
      <div className="ac-head">
        <div className="ac-row">
          <div className="ac-icon" style={{ color, background: fill }}><Icon size={19} /></div>
          <div><h3>{title}</h3><p>{subtitle}</p></div>
        </div>
        <span className="ac-chip">{unit}</span>
      </div>
      <div className="ac-mini3">
        <div><span>Terendah</span><strong>{values.length ? min.toFixed(1) : "--"} {unit}</strong></div>
        <div><span>Tertinggi</span><strong>{values.length ? max.toFixed(1) : "--"} {unit}</strong></div>
        <div><span>Jumlah data</span><strong>{values.length}</strong></div>
      </div>
      <div className="ac-chart">
        {data.length > 1 ? (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ top: 12, right: 10, left: -15, bottom: 0 }}>
              <CartesianGrid stroke="#edf1ed" strokeDasharray="4 4" />
              <XAxis dataKey="time" tick={{ fontSize: 11, fill: "#6f7e73" }} axisLine={false} tickLine={false} interval="preserveStartEnd" />
              <YAxis domain={[Math.floor(min - pad), Math.ceil(max + pad)]} tick={{ fontSize: 11, fill: "#6f7e73" }} axisLine={false} tickLine={false} width={40} />
              <Tooltip contentStyle={{ border: "1px solid #e5ebe5", borderRadius: 10, fontSize: 12 }} formatter={(v) => [`${Number(v).toFixed(1)} ${unit}`, title]} />
              <Area type="monotone" dataKey={dataKey} stroke={color} fill={fill} strokeWidth={2.5} dot={{ r: 2, fill: color, strokeWidth: 0 }} activeDot={{ r: 5 }} isAnimationActive={false} />
            </AreaChart>
          </ResponsiveContainer>
        ) : (
          <div className="ac-empty"><Activity size={26} /><span>Grafik muncul setelah data diterima.</span></div>
        )}
      </div>
    </section>
  );
}

const InfoCard = ({ title, subtitle, icon: Icon, children }) => (
  <section className="ac-card">
    <div className="ac-head">
      <div><h3>{title}</h3><p>{subtitle}</p></div>
      <Icon size={21} color="#3d865c" />
    </div>
    {children}
  </section>
);

const Rows = ({ items }) => items.map(([k, v]) => (
  <div className="ac-line" key={k}><span>{k}</span><strong>{v}</strong></div>
));

const PageHeading = ({ eyebrow, title, description, right }) => (
  <section className="ac-welcome">
    <div><span className="ac-eyebrow">{eyebrow}</span><h1>{title}</h1><p>{description}</p></div>
    {right}
  </section>
);

const Note = ({ children }) => (
  <div className="ac-note"><AlertTriangle size={17} /><span>{children}</span></div>
);

const SimulationNotice = () => (
  <Note>Sumber iklim: <a href="https://open-meteo.com" target="_blank" rel="noreferrer">Open-Meteo</a>, Kota Serang 2020–2025 (data reanalisis model cuaca, bukan pengukuran stasiun). Rentang kebutuhan tanaman dan kalender tanam masih contoh.</Note>
);

const Badge = ({ color, children }) => <span className={`ac-badge ${color}`}>{children}</span>;
const Check = ({ ok }) => ok == null ? <span>--</span> : ok ? <CheckCircle2 size={16} color="#378052" /> : <XCircle size={16} color="#b84e4e" />;

/* ===== APLIKASI ===== */
export default function App() {
  const SIM = useIklim();
  const [activeMenu, setActiveMenu] = useState("Dashboard");
  const [mobileMenu, setMobileMenu] = useState(false);
  const [loading, setLoading] = useState(false);
  const [sensorError, setSensorError] = useState("");
  const [range, setRange] = useState(60);
  const [dikw, setDikw] = useState("Data");
  const [sensorData, setSensorData] = useState({ temperature: null, humidity: null, status: "connecting", timestamp: null });
  const [chartData, setChartData] = useState(readHistory);

  const online = sensorData.status === "online";

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(chartData)); }
    catch (e) { console.warn("Histori tidak dapat disimpan:", e); }
  }, [chartData]);

  const fetchSensorData = useCallback(async () => {
    try {
      const res = await fetch("/api/sensor", { cache: "no-store" });
      if (!res.ok) throw new Error(`API Error ${res.status}`);
      const data = await res.json();
      if (typeof data.temperature !== "number" || typeof data.humidity !== "number") throw new Error("Data sensor tidak valid.");
      const timestamp = data.timestamp || new Date().toISOString();
      setSensorData({ temperature: data.temperature, humidity: data.humidity, status: "online", timestamp });
      setSensorError("");
      const point = { timestamp, time: formatTime(timestamp), temperature: data.temperature, humidity: data.humidity };
      setChartData((prev) => {
        const last = prev[prev.length - 1];
        return last && last.timestamp === timestamp ? prev : [...prev, point].slice(-MAX_POINTS);
      });
    } catch (e) {
      setSensorError(e.message);
      setSensorData((p) => ({ ...p, status: "offline" }));
    }
  }, []);

  useEffect(() => {
    fetchSensorData();
    const id = setInterval(fetchSensorData, 5000);
    return () => clearInterval(id);
  }, [fetchSensorData]);

  const recentData = useMemo(() => chartData.slice(-range), [chartData, range]);

  const stats = useMemo(() => {
    const t = recentData.map((d) => d.temperature);
    const h = recentData.map((d) => d.humidity);
    const avg = (a) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : null);
    return {
      tMin: t.length ? Math.min(...t) : null, tMax: t.length ? Math.max(...t) : null, tAvg: avg(t),
      hMin: h.length ? Math.min(...h) : null, hMax: h.length ? Math.max(...h) : null, hAvg: avg(h),
    };
  }, [recentData]);

  const { temperature, humidity } = sensorData;
  const prev = chartData.length > 1 ? chartData[chartData.length - 2] : null;
  const tChange = prev && temperature != null ? temperature - prev.temperature : null;
  const hChange = prev && humidity != null ? humidity - prev.humidity : null;
  const lastUpdate = sensorData.timestamp ? formatTime(sensorData.timestamp) : "--:--:--";
  const currentMonth = new Date().getMonth() + 1;

  const simEval = useMemo(() => CROPS.map((c) => ({ crop: c, ...evaluateCrop(c, { t: SIM.temperature, h: SIM.humidity, r: SIM.rainfall }) })), [SIM]);
  const liveEval = useMemo(() => CROPS.map((c) => ({ crop: c, ...evaluateCrop(c, { t: temperature, h: humidity, r: null }) })), [temperature, humidity]);
  const sf = schmidtFerguson(SIM.dryMonths, SIM.wetMonths);
  const koppenGroup = SIM.temperature >= 18 ? "A (Tropis)" : "Bukan kelompok A";

  const exportCSV = () => {
    if (!chartData.length) return alert("Belum ada data yang dapat diekspor.");
    const rows = [["Waktu", "Suhu (°C)", "Kelembapan (%)"], ...chartData.map((d) => [d.timestamp, d.temperature, d.humidity])];
    const blob = new Blob(["\uFEFF" + rows.map((r) => r.join(",")).join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `agroclimate-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const tempStat = (t) => ({ title: "Suhu Udara", value: temperature != null ? temperature.toFixed(1) : "--", unit: "°C", icon: Thermometer, color: "#d9852e", background: "#fff0df", change: t, subtitle: "Menunggu data" });
  const humStat = (h) => ({ title: "Kelembapan Udara", value: humidity != null ? humidity.toFixed(1) : "--", unit: "%", icon: Droplets, color: "#258bc9", background: "#e5f3fc", change: h, subtitle: "Menunggu data" });

  const charts = (sub1 = "Perubahan temperatur lingkungan", sub2 = "Perubahan kelembapan lingkungan") => (
    <div className="ac-grid2">
      <ChartCard title="Suhu Udara" subtitle={sub1} data={recentData} dataKey="temperature" color="#e99b43" fill="#fce8d0" unit="°C" icon={Thermometer} />
      <ChartCard title="Kelembapan Udara" subtitle={sub2} data={recentData} dataKey="humidity" color="#3996d8" fill="#dceffc" unit="%" icon={Droplets} />
    </div>
  );

  const rangeSelect = (
    <div className="ac-seg">
      {[30, 60, 150, 300].map((n) => (
        <button key={n} className={range === n ? "on" : ""} onClick={() => setRange(n)}>{n} data</button>
      ))}
    </div>
  );

  // Kecocokan kondisi sensor terhadap rentang suhu & kelembapan tanaman
  const liveMatch = (
    <InfoCard title="Kecocokan Sensor dengan Kebutuhan Tanaman" subtitle="Suhu dan kelembapan terukur vs rentang kebutuhan tanaman (curah hujan tidak diukur sensor)" icon={Sprout}>
      <div className="ac-table-wrap">
        <table className="ac-table">
          <thead><tr><th>Tanaman</th><th>Suhu ({fmt(temperature, "°C")})</th><th>Kelembapan ({fmt(humidity, "%")})</th><th>Hasil</th></tr></thead>
          <tbody>
            {liveEval.map(({ crop, checks, status, color }) => (
              <tr key={crop.name}>
                <td><strong>{crop.icon} {crop.name}</strong></td>
                <td><Check ok={checks.t} /> {crop.t.join("–")} °C</td>
                <td><Check ok={checks.h} /> {crop.h.join("–")} %</td>
                <td>{temperature == null ? "--" : <Badge color={color}>{status}</Badge>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </InfoCard>
  );

  // ===== Piramida DIKW: tiap lapisan diisi dari data yang sudah ada =====
  const sesuaiSim = simEval.filter((e) => e.color === "green").map((e) => e.crop.name);
  const sesuaiLive = liveEval.filter((e) => e.color === "green").map((e) => e.crop.name);
  const periodeKini = simEval.filter((e) => inMonths(currentMonth, e.crop.m));
  const list = (a) => (a.length ? a.join(", ") : "Tidak ada");
  const SHAPES = [
    { key: "Wisdom", label: "Wisdom", y: 66, pts: "200,10 245,85 155,85" },
    { key: "Knowledge", label: "Knowledge", y: 128, pts: "155,85 245,85 290,160 110,160" },
    { key: "Information", label: "Information", y: 203, pts: "110,160 290,160 335,235 65,235" },
    { key: "Data", label: "Data", y: 278, pts: "65,235 335,235 380,310 20,310" },
  ];
  const DIKW = {
    Data: {
      title: "Data", sub: "Fakta mentah hasil pengukuran", tag: "Data sensor nyata", real: true, color: "#cfe9d7", ink: "#1f4d33", page: "Riwayat Data",
      desc: "Angka suhu dan kelembapan apa adanya dari sensor DHT22, belum diberi arti.",
      rows: [["Suhu terkini", fmt(temperature, "°C")], ["Kelembapan terkini", fmt(humidity, "%")], ["Waktu pengukuran", lastUpdate], ["Jumlah data tersimpan", `${chartData.length} titik`]],
      next: "Data ini diolah menjadi statistik pada lapisan Information.",
    },
    Information: {
      title: "Information (Informasi)", sub: "Data yang diolah dan diberi konteks", tag: "Olahan data sensor nyata", real: true, color: "#9fd5b3", ink: "#17402a", page: "Analisis Mikroklimat",
      desc: `Statistik dari ${recentData.length} data terakhir dan kondisi yang dapat dibaca.`,
      rows: [["Rata-rata suhu", fmt(stats.tAvg, "°C")], ["Rentang suhu", `${fmt(stats.tMin)} – ${fmt(stats.tMax, "°C")}`], ["Rata-rata kelembapan", fmt(stats.hAvg, "%")], ["Rentang kelembapan", `${fmt(stats.hMin)} – ${fmt(stats.hMax, "%")}`], ["Kondisi suhu", tempCondition(temperature)], ["Kondisi kelembapan", humCondition(humidity)]],
      next: "Statistik ini dibandingkan dengan pola iklim dan kebutuhan tanaman pada lapisan Knowledge.",
    },
    Knowledge: {
      title: "Knowledge (Pengetahuan)", sub: "Informasi yang dihubungkan dengan pola dan aturan", tag: "Sensor nyata + data iklim", real: false, color: "#5fb785", ink: "#0f3220", page: "Kesesuaian Tanaman",
      desc: "Informasi dicocokkan dengan klasifikasi iklim dan rentang kebutuhan tanaman.",
      rows: [["Schmidt-Ferguson (2020–2025)", `Tipe ${sf.type} · ${sf.label}`], ["Köppen (2020–2025)", `Kelompok ${koppenGroup}`], ["Tanaman sesuai (2020–2025)", list(sesuaiSim)], ["Cocok dengan sensor saat ini", temperature == null ? "--" : list(sesuaiLive)]],
      next: "Pengetahuan ini dipakai untuk mempertimbangkan keputusan pada lapisan Wisdom.",
    },
    Wisdom: {
      title: "Wisdom (Kebijaksanaan)", sub: "Pertimbangan keputusan berdasarkan pengetahuan", tag: "Data iklim + kalender contoh", real: false, color: "#2f7d52", ink: "#ffffff", page: "Pertimbangan Waktu Tanam",
      desc: "Pertimbangan kapan dan apa yang ditanam, dengan memperhatikan keterbatasan data.",
      rows: [["Bulan berjalan", MONTHS[currentMonth - 1]], ["periode tanam contoh bulan ini", list(periodeKini.map((e) => e.crop.name))], ["Sesuai dan dalam periode", list(periodeKini.filter((e) => e.color === "green").map((e) => e.crop.name))], ["Status", "Contoh, bukan rekomendasi resmi"]],
      next: "Keputusan nyata tetap membutuhkan data cuaca, curah hujan, kondisi tanah, dan kalender musim yang valid.",
    },
  };

  const pyramid = (
    <svg viewBox="0 0 400 320" width="100%" role="img" aria-label="Piramida DIKW" style={{ display: "block", maxWidth: 440, height: "auto", margin: "6px auto 12px" }}>
      {SHAPES.map((sh) => (
        <g key={sh.key} className="ac-layer" role="button" tabIndex={0} onClick={() => setDikw(sh.key)} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && setDikw(sh.key)}>
          <polygon points={sh.pts} fill={DIKW[sh.key].color} stroke={dikw === sh.key ? "#20372a" : "#ffffff"} strokeWidth={dikw === sh.key ? 3 : 2} strokeLinejoin="round" />
          <text x="200" y={sh.y} textAnchor="middle" fill={DIKW[sh.key].ink} fontSize="14" fontWeight="700">{sh.label}</text>
        </g>
      ))}
    </svg>
  );

  const wisdom = (
    <Wisdom crops={simEval} month={currentMonth} temperature={temperature}
      humidity={humidity} online={online} time={lastUpdate} />
  );
  /* --- Halaman --- */
  const pages = {
    Dashboard: () => (
      <>
        <PageHeading eyebrow="IOT MICROCLIMATE INTELLIGENCE" title="Dashboard AgroClimate"
          description="Sistem monitoring mikroklimat untuk mendukung analisis iklim, kesesuaian tanaman, dan pertimbangan waktu tanam."
          right={<div className="ac-date"><Clock size={16} />{formatDate(new Date())}</div>} />
        <section className={`ac-connection ${sensorData.status}`}>
          {online ? <Wifi size={21} /> : <WifiOff size={21} />}
          <div>
            <strong>{online ? "Perangkat Terhubung" : sensorData.status === "connecting" ? "Menghubungkan Perangkat" : "Perangkat Tidak Terhubung"}</strong>
            <span>ESP32 · DHT22 · Blynk IoT · data terakhir {lastUpdate}</span>
          </div>
          <span className="ac-conn-badge"><i className={`ac-dot ${online ? "g" : "r"}`} />{online ? "Online" : "Offline"}</span>
        </section>
        <section className="ac-grid4">
          <StatCard {...tempStat(tChange)} />
          <StatCard {...humStat(hChange)} />
          <div className="ac-card ac-stat">
            <div className="ac-row"><div className="ac-icon" style={{ color: "#36815a", background: "#e5f4e9" }}>{online ? <Wifi size={20} /> : <WifiOff size={20} />}</div><span className="ac-muted">Status Perangkat</span></div>
            <div className="ac-big" style={{ color: online ? "#38875c" : "#cf4e4e", fontSize: 24 }}>{online ? "Online" : "Offline"}</div>
            <div className="ac-muted ac-sm">{online ? "Sensor terhubung" : "Data tidak diterima"}</div>
          </div>
          <StatCard title="Data Tersimpan" value={chartData.length} unit="data" icon={Database} color="#8263bc" background="#f0eafb" subtitle={`Maksimum ${MAX_POINTS} titik (lokal)`} />
        </section>
        <InfoCard title="Rekomendasi Saat Ini" subtitle="Berdasarkan sensor real time" icon={Sprout}>{wisdom}</InfoCard>
  <div className="ac-title"><div><h2>Monitoring Mikroklimat</h2><p>Perubahan suhu dan kelembapan secara real-time</p></div>{rangeSelect}</div>
        {charts()}
        <div className="ac-grid2">
          <InfoCard title="Kondisi Mikroklimat" subtitle="Ringkasan hasil pengukuran" icon={Thermometer}>
            <Rows items={[["Suhu udara", `${fmt(temperature, "°C")} · ${tempCondition(temperature)}`], ["Kelembapan udara", `${fmt(humidity, "%")} · ${humCondition(humidity)}`], ["Rata-rata suhu", fmt(stats.tAvg, "°C")], ["Rata-rata kelembapan", fmt(stats.hAvg, "%")]]} />
            <Note>Kondisi mikroklimat belum mewakili klasifikasi iklim formal dan belum cukup untuk menentukan waktu tanam.</Note>
          </InfoCard>
          <InfoCard title="Informasi Sistem" subtitle="Konfigurasi perangkat" icon={Gauge}>
            <Rows items={[["Perangkat", "ESP32"], ["Sensor", "DHT22 (GPIO 4)"], ["Platform IoT", "Blynk"], ["Interval pembaruan", "5 detik"], ["Data terakhir", lastUpdate]]} />
          </InfoCard>
        </div>
        <InfoCard title="Piramida DIKW" subtitle="Dari data sensor menjadi pertimbangan keputusan" icon={Layers}>
          {pyramid}
          <button className="ac-btn wide" onClick={() => go("Piramida DIKW")}>Lihat detail piramida</button>
        </InfoCard>
      </>
    ),

    "Monitoring Mikroklimat": () => (
      <>
        <PageHeading eyebrow="REAL-TIME SENSOR" title="Monitoring Mikroklimat" description="Pemantauan suhu dan kelembapan udara menggunakan sensor DHT22." right={rangeSelect} />
        <section className="ac-grid2"><StatCard {...tempStat(tChange)} /><StatCard {...humStat(hChange)} /></section>
        {charts("Riwayat pengukuran", "Riwayat pengukuran")}
        {liveMatch}
        <InfoCard title="Informasi Pengukuran" subtitle="Keterangan sistem monitoring" icon={Activity}>
          <Rows items={[["Jenis sensor", "DHT22"], ["Parameter", "Suhu & kelembapan"], ["Interval pembaruan", "5 detik"], ["Status perangkat", online ? "Terhubung" : "Terputus"], ["Waktu pengukuran", lastUpdate]]} />
        </InfoCard>
      </>
    ),

    "Analisis Mikroklimat": () => (
      <>
        <PageHeading eyebrow="MICROCLIMATE ANALYSIS" title="Analisis Mikroklimat" description={`Analisis statistik dari ${recentData.length} data terakhir yang direkam sistem.`} right={rangeSelect} />
        <section className="ac-grid2">
          <StatCard title="Rata-rata Suhu" value={stats.tAvg != null ? stats.tAvg.toFixed(1) : "--"} unit="°C" icon={Thermometer} color="#d9852e" background="#fff0df" subtitle="Berdasarkan histori" />
          <StatCard title="Rata-rata Kelembapan" value={stats.hAvg != null ? stats.hAvg.toFixed(1) : "--"} unit="%" icon={Droplets} color="#258bc9" background="#e5f3fc" subtitle="Berdasarkan histori" />
        </section>
        {charts("Fluktuasi suhu pengamatan", "Fluktuasi kelembapan pengamatan")}
        <div className="ac-grid2">
          <InfoCard title="Statistik Suhu" subtitle="Berdasarkan data tersimpan" icon={Thermometer}>
            <Rows items={[["Minimum", fmt(stats.tMin, "°C")], ["Maksimum", fmt(stats.tMax, "°C")], ["Rata-rata", fmt(stats.tAvg, "°C")], ["Rentang", stats.tMin != null ? fmt(stats.tMax - stats.tMin, "°C") : "--"]]} />
          </InfoCard>
          <InfoCard title="Statistik Kelembapan" subtitle="Berdasarkan data tersimpan" icon={Droplets}>
            <Rows items={[["Minimum", fmt(stats.hMin, "%")], ["Maksimum", fmt(stats.hMax, "%")], ["Rata-rata", fmt(stats.hAvg, "%")], ["Rentang", stats.hMin != null ? fmt(stats.hMax - stats.hMin, "%") : "--"]]} />
          </InfoCard>
        </div>
        <Note>Analisis memakai data yang tersimpan pada browser. Interpretasi iklim jangka panjang membutuhkan periode pengamatan memadai dan parameter tambahan.</Note>
      </>
    ),

    "Klasifikasi Iklim": () => (
      <>
        <PageHeading eyebrow="CLIMATE CLASSIFICATION" title="Klasifikasi Iklim" description="Contoh klasifikasi iklim yang dihitung dari data iklim." />
        <SimulationNotice />
        <section className="ac-grid4">
          <StatCard title="Suhu Rata-rata" value={SIM.temperature} unit="°C" icon={Thermometer} color="#d9852e" background="#fff0df" subtitle="Open-Meteo 2020–2025" />
          <StatCard title="Kelembapan" value={SIM.humidity} unit="%" icon={Droplets} color="#258bc9" background="#e5f3fc" subtitle="Open-Meteo 2020–2025" />
          <StatCard title="Curah Hujan" value={SIM.rainfall} unit="mm/tahun" icon={CloudRain} color="#438ac0" background="#e5f3fc" subtitle="Open-Meteo 2020–2025" />
          <StatCard title="Bulan Basah" value={SIM.wetMonths} unit="bulan" icon={CalendarDays} color="#36815a" background="#e5f4e9" subtitle="Open-Meteo 2020–2025" />
        </section>
        <div className="ac-banner">
          <CloudRain size={28} />
          <div>
            <h3>Hasil: Schmidt-Ferguson Tipe {sf.type} ({sf.label})</h3>
            <p>Q = bulan kering ÷ bulan basah = {SIM.dryMonths} ÷ {SIM.wetMonths} = {sf.q.toFixed(2)}. Suhu rata-rata {SIM.temperature} °C (≥ 18 °C) menempatkan data ini pada kelompok Köppen {koppenGroup}. Dihitung dari data model cuaca.</p>
          </div>
        </div>
        <div className="ac-grid2">
          <InfoCard title="Data Iklim" subtitle="Parameter iklim" icon={Database}>
            <Rows items={[["Lokasi", SIM.location], ["Periode", SIM.period], ["Suhu rata-rata", `${SIM.temperature} °C`], ["Curah hujan", `${SIM.rainfall} mm/tahun`], ["Bulan basah", `${SIM.wetMonths} bulan`], ["Bulan lembap", `${SIM.humidMonths} bulan`], ["Bulan kering", `${SIM.dryMonths} bulan`], ["Total bulan", `${SIM.wetMonths + SIM.humidMonths + SIM.dryMonths} bulan`]]} />
          </InfoCard>
          <InfoCard title="Hasil per Metode" subtitle="Dihitung dari data iklim yang tersedia" icon={Cloud}>
            <div className="ac-method"><strong>Köppen</strong><p>Suhu rata-rata ≥ 18 °C → kelompok A (tropis). Subtipe (Af/Am/Aw) butuh curah hujan tiap bulan.</p><Badge color="yellow">Kelompok {koppenGroup}</Badge></div>
            <div className="ac-method"><strong>Schmidt-Ferguson</strong><p>Q = {sf.q.toFixed(2)} (batas tipe A: Q &lt; 0,143), memakai jumlah bulan kering dan basah.</p><Badge color="green">Tipe {sf.type} · {sf.label}</Badge></div>
            <div className="ac-method"><strong>Oldeman</strong><p>Bulan basah (≥ 200 mm) berturut-turut: {SIM.oldeman?.bulanBasah ?? "--"} bulan.</p><Badge color="green">Zona {SIM.oldeman?.zona ?? "--"}</Badge></div>
          </InfoCard>
        </div>
        <InfoCard title="Data yang Diperlukan untuk Klasifikasi Aktual" subtitle="Kebutuhan pengembangan sistem" icon={Gauge}>
          {["Data suhu bulanan", "Data curah hujan bulanan", "Data klimatologi jangka panjang", "Lokasi geografis pengamatan", "Validasi sumber data klimatologi"].map((i) => (
            <div className="ac-line" key={i}><span><AlertTriangle size={15} color="#b48032" /> {i}</span></div>
          ))}
        </InfoCard>
      </>
    ),

    "Kesesuaian Tanaman": () => (
      <>
        <PageHeading eyebrow="CROP CLIMATE SUITABILITY" title="Kesesuaian Tanaman" description="Evaluasi dihitung dengan membandingkan data iklim dengan rentang kebutuhan tiap tanaman." />
        <SimulationNotice />
        <section className="ac-grid3">
          <StatCard title="Suhu Rata-rata" value={SIM.temperature} unit="°C" icon={Thermometer} color="#d9852e" background="#fff0df" subtitle="Open-Meteo 2020–2025" />
          <StatCard title="Kelembapan Rata-rata" value={SIM.humidity} unit="%" icon={Droplets} color="#258bc9" background="#e5f3fc" subtitle="Open-Meteo 2020–2025" />
          <StatCard title="Curah Hujan Rata-rata" value={SIM.rainfall} unit="mm/tahun" icon={CloudRain} color="#438ac0" background="#e5f3fc" subtitle="Open-Meteo 2020–2025" />
        </section>
        <InfoCard title="Komoditas Pertanian" subtitle="Hasil evaluasi data iklim" icon={Sprout}>
          <div className="ac-crops">
            {simEval.map(({ crop, ok, total, status, color }) => (
              <div className="ac-crop" key={crop.name}>
                <div style={{ fontSize: 26 }}>{crop.icon}</div>
                <strong>{crop.name}</strong>
                <span className="ac-muted ac-sm">{crop.category}</span>
                <Badge color={color}>{status}</Badge>
                <span className="ac-muted ac-sm">{ok}/{total} parameter</span>
              </div>
            ))}
          </div>
        </InfoCard>
        <InfoCard title="Tabel Evaluasi Kesesuaian" subtitle="✓ = nilai data iklim berada dalam rentang kebutuhan tanaman" icon={BarChart3}>
          <div className="ac-table-wrap">
            <table className="ac-table">
              <thead><tr><th>Tanaman</th><th>Suhu ({SIM.temperature} °C)</th><th>Kelembapan ({SIM.humidity}%)</th><th>Curah hujan ({SIM.rainfall} mm)</th><th>Hasil</th></tr></thead>
              <tbody>
                {simEval.map(({ crop, checks, status, color }) => (
                  <tr key={crop.name}>
                    <td><strong>{crop.icon} {crop.name}</strong></td>
                    <td><Check ok={checks.t} /> {crop.t.join("–")} °C</td>
                    <td><Check ok={checks.h} /> {crop.h.join("–")} %</td>
                    <td><Check ok={checks.r} /> {crop.r.map((n) => n.toLocaleString("id-ID")).join("–")} mm</td>
                    <td><Badge color={color}>{status}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Note>Aturan penilaian: 3 dari 3 parameter sesuai = Sesuai; 2 dari 3 = Cukup Sesuai; kurang dari itu = Kurang Sesuai. Ini aturan sederhana untuk ilustrasi, bukan standar evaluasi lahan resmi.</Note>
        </InfoCard>
        {liveMatch}
        <InfoCard title="Parameter untuk Evaluasi Aktual" subtitle="Data yang dibutuhkan" icon={Gauge}>
          {["Suhu udara", "Kelembapan relatif", "Curah hujan", "Intensitas cahaya matahari", "Kelembapan tanah", "pH tanah", "Jenis tanaman", "Fase pertumbuhan"].map((i) => (
            <div className="ac-line" key={i}><span><CheckCircle2 size={15} color="#4a9668" /> {i}</span></div>
          ))}
        </InfoCard>
      </>
    ),

    "Pertimbangan Waktu Tanam": () => (
      <>
        <PageHeading eyebrow="PLANTING TIME CONSIDERATION" title="Pertimbangan Waktu Tanam" description="Contoh kalender tanam yang dikaitkan dengan hasil kesesuaian data iklim." />
        <SimulationNotice />
        <InfoCard title="Kalender Tanam (Contoh)" subtitle={`Bulan berjalan: ${MONTHS[currentMonth - 1]} (kolom bertanda)`} icon={CalendarDays}>
          <div className="ac-table-wrap">
            <table className="ac-cal">
              <thead><tr><th>Tanaman</th>{MONTHS.map((m, i) => <th key={m} className={i + 1 === currentMonth ? "now" : ""}>{m}</th>)}</tr></thead>
              <tbody>
                {CROPS.map((c) => (
                  <tr key={c.name}>
                    <td><strong>{c.icon} {c.name}</strong></td>
                    {MONTHS.map((m, i) => <td key={m} className={`${inMonths(i + 1, c.m) ? "on" : ""} ${i + 1 === currentMonth ? "now" : ""}`} />)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </InfoCard>
        <InfoCard title="Cara Membaca Kalender" subtitle="Keterangan warna dan istilah" icon={CalendarDays}>
          <div className="ac-legend">
            <span><i className="ac-sw on" />Hijau: periode tanam contoh</span>
            <span><i className="ac-sw" />Abu-abu: di luar periode</span>
            <span><i className="ac-sw now" />Bingkai oranye: bulan berjalan ({MONTHS[currentMonth - 1]})</span>
          </div>
          <Rows items={[
            ["Baris", "Satu baris untuk satu tanaman"],
            ["Kolom", "Bulan Januari sampai Desember"],
            ["Padi (Nov–Feb)", "Periode melewati pergantian tahun: Nov, Des, Jan, Feb"],
            ["Bulan ini", periodeKini.length ? `periode tanam contoh: ${list(periodeKini.map((e) => e.crop.name))}` : "Tidak ada tanaman dalam periode"],
            ["Dasar periode", "Contoh musim (awal hujan, peralihan, relatif kering), bukan data resmi"],
          ]} />
          <Note>Kalender ini ilustrasi. Penentuan jadwal tanam sebenarnya perlu prakiraan musim dari sumber klimatologi resmi, curah hujan, dan kondisi tanah.</Note>
        </InfoCard>
        <InfoCard title="Contoh Periode Tanam" subtitle="Per komoditas" icon={Sprout}>
          <div className="ac-grid2">
            {simEval.map(({ crop, status, color }) => (
              <div className="ac-crop left" key={crop.name}>
                <div className="ac-row"><span style={{ fontSize: 24 }}>{crop.icon}</span><div><strong>{crop.name}</strong><div className="ac-muted ac-sm">{crop.season}</div></div></div>
                <div className="ac-period">{monthLabel(crop.m)}</div>
                <div className="ac-row"><Badge color={color}>{status} (2020–2025)</Badge>{inMonths(currentMonth, crop.m) && <Badge color="green">Dalam periode saat ini</Badge>}</div>
              </div>
            ))}
          </div>
        </InfoCard>
        <InfoCard title="Faktor Pertimbangan" subtitle="Parameter yang perlu diperhatikan" icon={Gauge}>
          {[["Kondisi suhu", "Sesuaikan dengan kebutuhan tanaman dan fase pertumbuhan."], ["Kelembapan udara", "Nilai potensi lingkungan yang terlalu kering atau lembap."], ["Curah hujan", "Gunakan untuk menentukan ketersediaan air dan musim tanam."], ["Ketersediaan air", "Pertimbangkan sumber air, drainase, dan kelembapan tanah."], ["Kondisi tanah", "Perhatikan pH, tekstur, dan kesuburan."], ["Kalender musim", "Rujuk prakiraan dari sumber klimatologi yang valid."]].map(([t, x], i) => (
            <div className="ac-step" key={t}><b>{i + 1}</b><div><strong>{t}</strong><p>{x}</p></div></div>
          ))}
        </InfoCard>
        <Note>Periode pada halaman ini adalah contoh dan bukan rekomendasi resmi. Penentuan waktu tanam membutuhkan data cuaca, curah hujan, kondisi tanah, jenis komoditas, dan kalender musim.</Note>
      </>
    ),

    "Piramida DIKW": () => {
      const cur = DIKW[dikw];
      return (
        <>
          <PageHeading eyebrow="DATA · INFORMATION · KNOWLEDGE · WISDOM" title="Piramida DIKW" description="Alur dari data sensor mentah menjadi informasi, pengetahuan, dan pertimbangan keputusan tanam." />
          <div className="ac-grid2">
            <section className="ac-card">
              <div className="ac-head"><div><h3>Piramida DIKW AgroClimate</h3><p>Klik lapisan untuk melihat isinya</p></div><Layers size={21} color="#3d865c" /></div>
              {pyramid}
              <div className="ac-row" style={{ justifyContent: "center" }}><Badge color="green">Data sensor nyata</Badge><Badge color="yellow">Model iklim / contoh</Badge></div>
            </section>
            <InfoCard title={cur.title} subtitle={cur.sub} icon={Layers}>
              <div className="ac-row" style={{ marginBottom: 10 }}><Badge color={cur.real ? "green" : "yellow"}>{cur.tag}</Badge></div>
              <p className="ac-dikw-desc">{cur.desc}</p>
              <Rows items={cur.rows} />
              {dikw !== "Wisdom" && <Note>{cur.next}</Note>}
{dikw === "Wisdom" && wisdom}
              <button className="ac-btn wide" onClick={() => go(cur.page)}>Buka halaman {cur.page}</button>
            </InfoCard>
          </div>
          <InfoCard title="Alur dari Data ke Keputusan" subtitle="Dari bawah ke atas piramida" icon={Gauge}>
            {Object.values(DIKW).map((l, i) => (
              <div className="ac-step" key={l.title}><b>{i + 1}</b><div><strong>{l.title}</strong><p>{l.desc}</p></div></div>
            ))}
          </InfoCard>
        </>
      );
    },

    "Kalibrasi Sensor": () => <Kalibrasi />,
    "Riwayat Data": () => (
      <>
        <PageHeading eyebrow="SENSOR DATA HISTORY" title="Riwayat Data" description="Rekaman pengamatan mikroklimat yang disimpan pada browser." />
        <section className="ac-grid3">
          <div className="ac-card ac-tight"><span className="ac-muted ac-sm">Total data</span><strong className="ac-num">{chartData.length}</strong></div>
          <div className="ac-card ac-tight"><span className="ac-muted ac-sm">Rata-rata suhu</span><strong className="ac-num">{fmt(stats.tAvg, "°C")}</strong></div>
          <div className="ac-card ac-tight"><span className="ac-muted ac-sm">Rata-rata kelembapan</span><strong className="ac-num">{fmt(stats.hAvg, "%")}</strong></div>
        </section>
        <section className="ac-card">
          <div className="ac-head">
            <div><h3>Tabel Pengamatan</h3><p>Data terbaru ditampilkan terlebih dahulu</p></div>
            <div className="ac-row">
              <button className="ac-btn" onClick={exportCSV}><Download size={15} />Ekspor CSV</button>
              <button className="ac-btn danger" onClick={() => window.confirm("Hapus seluruh histori sensor?") && setChartData([])}>Hapus Histori</button>
            </div>
          </div>
          <div className="ac-table-wrap">
            <table className="ac-table">
              <thead><tr><th>No.</th><th>Tanggal</th><th>Waktu</th><th>Suhu</th><th>Kelembapan</th></tr></thead>
              <tbody>
                {chartData.length ? chartData.slice().reverse().map((d, i) => (
                  <tr key={`${d.timestamp}-${i}`}>
                    <td>{i + 1}</td><td>{new Date(d.timestamp).toLocaleDateString("id-ID")}</td><td>{d.time}</td>
                    <td>{d.temperature.toFixed(1)} °C</td><td>{d.humidity.toFixed(1)} %</td>
                  </tr>
                )) : <tr><td colSpan="5" className="ac-muted" style={{ textAlign: "center", padding: 28 }}>Belum ada data pengamatan.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>
      </>
    ),

    Pengaturan: () => (
      <>
        <PageHeading eyebrow="SYSTEM CONFIGURATION" title="Pengaturan Sistem" description="Informasi konfigurasi perangkat, sensor, dan aplikasi AgroClimate." />
        <div className="ac-grid2">
          <InfoCard title="Perangkat IoT" subtitle="Konfigurasi hardware & stack" icon={Settings}>
            <Rows items={[["Perangkat", "ESP32 Dev Module"], ["Sensor", "DHT22"], ["Pin data", "GPIO 4"], ["Platform IoT", "Blynk IoT"], ["Backend", "Node.js + Express"], ["Frontend", "React + Vite"]]} />
          </InfoCard>
          <InfoCard title="Monitoring" subtitle="Pengambilan data" icon={RefreshCw}>
            <Rows items={[["Interval polling", "5 detik"], ["Histori maksimum", `${MAX_POINTS} titik`], ["Histori tersimpan", `${chartData.length} titik`], ["Status API", online ? "Terhubung" : "Terputus"], ["Pembaruan terakhir", lastUpdate]]} />
            <button className="ac-btn wide" disabled={loading} onClick={async () => { setLoading(true); await fetchSensorData(); setLoading(false); }}>
              <RefreshCw size={16} className={loading ? "ac-spin" : ""} />{loading ? "Memperbarui..." : "Perbarui Data"}
            </button>
          </InfoCard>
        </div>
        <InfoCard title="Sumber Data Aplikasi" subtitle="Pembeda data nyata dan data iklim" icon={Database}>
          <Rows items={[["Dashboard, Monitoring, Analisis, Riwayat", "Data sensor nyata (/api/sensor)"], ["Klasifikasi, Kesesuaian, Waktu Tanam", "Open-Meteo (reanalisis)"], ["Nama sistem", "AgroClimate (PWA)"]]} />
        </InfoCard>
      </>
    ),
  };

  const go = (name) => { setActiveMenu(name); setMobileMenu(false); window.scrollTo?.({ top: 0 }); };

  return (
    <div className="agro-app">
      <style>{styles}</style>
      {mobileMenu && <button className="ac-overlay" onClick={() => setMobileMenu(false)} aria-label="Tutup menu" />}
      <aside className={`ac-sidebar ${mobileMenu ? "open" : ""}`}>
        <div className="ac-brand">
          <div className="ac-brand-icon"><Sprout size={25} /></div>
          <div><strong>AgroClimate</strong><span>Climate Intelligence</span></div>
          <button className="ac-close" onClick={() => setMobileMenu(false)} aria-label="Tutup menu"><X size={20} /></button>
        </div>
        <div className="ac-sidebar-label">NAVIGASI SISTEM</div>
        <nav className="ac-nav">
          {MENUS.map(({ name, icon: Icon }) => (
            <button key={name} className={`ac-nav-item ${activeMenu === name ? "active" : ""}`} onClick={() => go(name)}>
              <Icon size={18} /><span>{name}</span>{activeMenu === name && <ChevronRight size={15} style={{ marginLeft: "auto" }} />}
            </button>
          ))}
        </nav>
        <div className="ac-device">
          <div className="ac-row" style={{ marginBottom: 8 }}><i className={`ac-dot ${online ? "g" : "r"}`} />Perangkat {online ? "Aktif" : "Offline"}</div>
          <strong>ESP32 · DHT22</strong>
        </div>
      </aside>

      <main className="ac-main">
        <header className="ac-topbar">
          <button className="ac-menu" onClick={() => setMobileMenu(true)} aria-label="Buka menu"><Menu size={22} /></button>
          <div className="ac-crumb"><span>AgroClimate</span><span>/</span><strong>{activeMenu}</strong></div>
          <div className="ac-row"><i className={`ac-dot ${online ? "g" : "r"}`} /><span className="ac-sm">{online ? "Online" : "Offline"}</span></div>
        </header>
        <div className="ac-content">
          {sensorError && <div className="ac-error"><WifiOff size={17} /><span>{sensorError}</span></div>}
          {!SIM.siap && ["Klasifikasi Iklim", "Kesesuaian Tanaman", "Pertimbangan Waktu Tanam", "Piramida DIKW"].includes(activeMenu) && <Note>{SIM.error ? "Gagal mengambil data iklim: " + SIM.error : "Memuat data iklim..."}</Note>}
          {(pages[activeMenu] || pages.Dashboard)()}
          <footer className="ac-footer"><span>AgroClimate · Microclimate Monitoring System</span><span>ESP32 · DHT22 · Blynk IoT · PWA</span></footer>
        </div>
      </main>
    </div>
  );
}

/* ===== CSS ===== */
const styles = `
*{box-sizing:border-box}
.agro-app{min-height:100vh;display:flex;background:#f4f7f4;color:#263b2e;font-family:Inter,"Segoe UI",Arial,sans-serif;font-size:14px}
.ac-sidebar{width:260px;position:fixed;inset:0 auto 0 0;z-index:50;display:flex;flex-direction:column;padding:22px 14px 16px;color:#fff;background:#173d2b}
.ac-brand{display:flex;align-items:center;gap:11px;padding:0 6px;margin-bottom:26px}
.ac-brand-icon{width:43px;height:43px;border-radius:13px;display:flex;align-items:center;justify-content:center;background:#d9f1e1;color:#246542}
.ac-brand strong{display:block;font-size:18px}.ac-brand span{display:block;color:#a9c6b3;font-size:12px;margin-top:3px}
.ac-sidebar-label{color:#92b19d;font-size:11px;font-weight:700;letter-spacing:1.2px;padding:0 10px;margin-bottom:10px}
.ac-nav{display:flex;flex-direction:column;gap:4px;overflow-y:auto}
.ac-nav-item{display:flex;align-items:center;gap:10px;width:100%;padding:11px 10px;border:0;border-radius:9px;background:transparent;color:#b7cdbf;font-size:13px;text-align:left;cursor:pointer}
.ac-nav-item:hover{background:#244e37;color:#fff}.ac-nav-item.active{background:#d9f1e1;color:#1b5937;font-weight:700}
.ac-device{margin-top:auto;padding:14px;border:1px solid #365b45;border-radius:12px;background:#204832;font-size:12px;color:#c6e8d0}
.ac-device strong{color:#fff}
.ac-main{width:calc(100% - 260px);margin-left:260px;min-height:100vh}
.ac-topbar{height:64px;display:flex;align-items:center;justify-content:space-between;padding:0 28px;background:#fff;border-bottom:1px solid #e9eee9}
.ac-crumb{display:flex;gap:9px;color:#89948c;font-size:13px}.ac-crumb strong{color:#2c4234}
.ac-content{max-width:1400px;margin:auto;padding:26px 28px}
.ac-welcome{display:flex;justify-content:space-between;align-items:flex-start;gap:15px;margin-bottom:20px;flex-wrap:wrap}
.ac-eyebrow{display:block;font-size:11px;font-weight:700;letter-spacing:1.3px;color:#41815b;margin-bottom:8px}
.ac-welcome h1{font-size:26px;margin:0;color:#20372a}.ac-welcome p{color:#6f7e73;font-size:14px;line-height:1.6;max-width:680px;margin:8px 0 0}
.ac-date{display:flex;align-items:center;gap:7px;padding:9px 12px;background:#fff;border:1px solid #e9eee9;border-radius:9px;color:#66756b;font-size:12px}
.ac-connection{display:flex;align-items:center;gap:12px;padding:13px 15px;margin-bottom:18px;border:1px solid #d5eadc;border-radius:11px;background:#eaf5ed;color:#36764e}
.ac-connection.offline,.ac-connection.connecting{border-color:#f0d9c1;background:#fff7ed;color:#c17a32}
.ac-connection strong{display:block;font-size:14px}.ac-connection span:not(.ac-conn-badge){display:block;font-size:12px;opacity:.8;margin-top:3px}
.ac-conn-badge{margin-left:auto;display:flex!important;align-items:center;gap:6px;font-size:12px;font-weight:700}
.ac-dot{display:inline-block;width:8px;height:8px;border-radius:50%}.ac-dot.g{background:#44bb73}.ac-dot.r{background:#df5656}
.ac-grid4{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:13px;margin-bottom:20px}
.ac-grid3{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:13px;margin-bottom:20px}
.ac-grid2{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px;margin-bottom:6px}
.ac-card{background:#fff;border:1px solid #e9eee9;border-radius:12px;padding:16px;min-width:0;margin-bottom:14px}
.ac-grid4 .ac-card,.ac-grid3 .ac-card,.ac-grid2 .ac-card{margin-bottom:0}
.ac-grid2>.ac-card{margin-bottom:14px}
.ac-tight{padding:13px}.ac-tight strong{display:block;margin-top:6px;font-size:14px;color:#35493a}.ac-num{font-size:22px!important}
.ac-stat{min-height:138px}
.ac-row{display:flex;align-items:center;gap:9px;flex-wrap:wrap}
.ac-icon{width:36px;height:36px;border-radius:9px;display:flex;align-items:center;justify-content:center;flex-shrink:0}
.ac-muted{color:#6f7e73}.ac-sm{font-size:12px}
.ac-big{font-size:30px;letter-spacing:-.7px;font-weight:700;margin:12px 0 8px;color:#2b4032}.ac-big small{font-size:14px;font-weight:500;margin-left:4px}
.ac-head{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:14px}
.ac-head h3{margin:0;font-size:15px;color:#2d4234}.ac-head p{margin:4px 0 0;font-size:12px;color:#6f7e73}
.ac-chip{padding:5px 9px;border-radius:6px;background:#f2f5f2;color:#6f7e73;font-size:12px}
.ac-title{display:flex;justify-content:space-between;align-items:center;gap:10px;margin:4px 0 14px;flex-wrap:wrap}
.ac-title h2{font-size:17px;margin:0}.ac-title p{font-size:12px;color:#6f7e73;margin:4px 0 0}
.ac-seg{display:flex;background:#fff;border:1px solid #e1e8e1;border-radius:9px;overflow:hidden}
.ac-seg button{border:0;background:transparent;padding:8px 12px;font-size:12px;color:#66756b;cursor:pointer}
.ac-seg button.on{background:#d9f1e1;color:#1b5937;font-weight:700}
.ac-mini3{display:grid;grid-template-columns:repeat(3,1fr);gap:7px;margin-bottom:8px}
.ac-mini3 div{padding:8px;border-radius:7px;background:#f8faf8}.ac-mini3 span{display:block;color:#6f7e73;font-size:11px;margin-bottom:3px}.ac-mini3 strong{font-size:13px}
.ac-chart{height:210px;width:100%}
.ac-empty{height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;color:#8a958d;font-size:12px}
.ac-line{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:10px 0;border-bottom:1px solid #eff2ef;font-size:13px}
.ac-line:last-child{border-bottom:0}.ac-line span{color:#6f7e73;display:flex;align-items:center;gap:8px}.ac-line strong{text-align:right;color:#35493a}
.ac-note{display:flex;gap:8px;align-items:flex-start;padding:12px;margin:12px 0;border-radius:9px;background:#fff8eb;color:#7d6030;font-size:12px;line-height:1.6}
.ac-note svg{flex-shrink:0;margin-top:2px}
.ac-sim{display:flex;gap:12px;padding:15px;margin-bottom:14px;border:1px solid #edcf96;background:#fff8e9;border-radius:11px;color:#7d5f26}
.ac-sim svg{flex-shrink:0}.ac-sim strong{font-size:13px;letter-spacing:.4px}.ac-sim p{margin:6px 0 0;font-size:12px;line-height:1.6}
.ac-banner{display:flex;gap:14px;align-items:center;padding:17px;border:1px solid #e6e9ce;background:#f7f8ed;border-radius:12px;margin-bottom:16px;color:#718044}
.ac-banner svg{flex-shrink:0}.ac-banner h3{font-size:15px;margin:0;color:#465b34}.ac-banner p{font-size:13px;line-height:1.6;margin:5px 0 0;color:#6b7753}
.ac-method{padding:12px 0;border-bottom:1px solid #eff2ef}.ac-method:last-child{border-bottom:0}
.ac-method p{color:#6f7e73;font-size:13px;line-height:1.6;margin:6px 0 8px}
.ac-badge{display:inline-block;font-size:12px;font-weight:700;padding:5px 8px;border-radius:6px;white-space:nowrap}
.ac-badge.green{color:#2f7348;background:#e8f5eb}.ac-badge.yellow{color:#85652a;background:#fff3d6}.ac-badge.red{color:#a63f3f;background:#ffeded}
.ac-crops{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:10px}
.ac-crop{display:flex;flex-direction:column;align-items:center;text-align:center;gap:6px;padding:14px 8px;border:1px solid #e8eee8;border-radius:10px;background:#fafcfa}
.ac-crop.left{align-items:flex-start;text-align:left}.ac-period{font-size:18px;font-weight:700;color:#38764e}
.ac-table-wrap{overflow-x:auto}.ac-table{width:100%;border-collapse:collapse}
.ac-table th,.ac-table td{text-align:left;white-space:nowrap;padding:11px 12px;border-bottom:1px solid #edf1ed;font-size:13px}
.ac-table th{background:#f7faf7;color:#5f6f64;font-weight:600}.ac-table td svg{vertical-align:middle;margin-right:4px}
.ac-cal{width:100%;border-collapse:separate;border-spacing:3px;min-width:640px}
.ac-cal th{font-size:11px;color:#6f7e73;font-weight:600;padding:4px 0}.ac-cal th:first-child,.ac-cal td:first-child{text-align:left;padding-right:10px;white-space:nowrap;font-size:13px}
.ac-cal td{height:28px;background:#f1f4f1;border-radius:5px}.ac-cal td.on{background:#6bbf8a}.ac-cal td.now{outline:2px solid #d9852e;outline-offset:-1px}.ac-cal th.now{color:#d9852e;font-weight:800}
.ac-step{display:flex;gap:11px;padding:12px 0;border-bottom:1px solid #eff2ef}.ac-step:last-child{border-bottom:0}
.ac-step b{display:flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:8px;background:#eaf4ec;color:#43815b;font-size:12px;flex-shrink:0}
.ac-step p{font-size:13px;color:#6f7e73;margin:4px 0 0;line-height:1.5}
.ac-btn{display:flex;align-items:center;justify-content:center;gap:6px;border:1px solid #dce9df;background:#f2f8f4;color:#36764e;border-radius:8px;padding:9px 12px;font-size:12px;font-weight:600;cursor:pointer}
.ac-btn.danger{border-color:#f0d6d6;background:#fff5f5;color:#c24d4d}.ac-btn.wide{width:100%;margin-top:13px}.ac-btn:disabled{opacity:.6;cursor:not-allowed}
.ac-spin{animation:ac-spin 1s linear infinite}@keyframes ac-spin{to{transform:rotate(360deg)}}
.ac-error{display:flex;align-items:center;gap:8px;padding:11px 13px;margin-bottom:16px;border-radius:9px;background:#fff0f0;border:1px solid #f0d2d2;color:#b83d3d;font-size:13px}
.ac-footer{display:flex;justify-content:space-between;gap:10px;padding:12px 0 18px;color:#8a958d;font-size:11px;flex-wrap:wrap}
.ac-pyramid{width:100%;max-width:440px;display:block;margin:6px auto 12px}
.ac-layer{cursor:pointer}.ac-layer:hover polygon{filter:brightness(.94)}.ac-layer:focus{outline:none}.ac-layer:focus-visible polygon{stroke:#d9852e}
.ac-legend{display:flex;gap:16px;flex-wrap:wrap;margin:0 0 8px;font-size:12px;color:#5f6f64}.ac-legend span{display:flex;align-items:center;gap:6px}
.ac-sw{width:16px;height:16px;border-radius:4px;background:#f1f4f1;display:inline-block}.ac-sw.on{background:#6bbf8a}.ac-sw.now{outline:2px solid #d9852e;outline-offset:-1px}
.ac-dikw-desc{font-size:13px;color:#6f7e73;line-height:1.6;margin:0 0 6px}
.ac-menu,.ac-close,.ac-overlay{display:none}
@media(max-width:1150px){.ac-grid4{grid-template-columns:repeat(2,minmax(0,1fr))}.ac-crops{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:850px){
.ac-sidebar{transform:translateX(-100%);transition:transform .25s}.ac-sidebar.open{transform:none}
.ac-main{margin-left:0;width:100%}.ac-topbar{padding:0 16px;gap:12px}
.ac-menu{display:flex;border:0;background:transparent;color:#354a3b;cursor:pointer}
.ac-close{display:flex;margin-left:auto;border:0;background:transparent;color:#fff}
.ac-overlay{display:block;position:fixed;inset:0;z-index:40;border:0;background:rgba(0,0,0,.35)}
.ac-grid2{grid-template-columns:1fr}}
@media(max-width:600px){
.ac-content{padding:16px 12px}.ac-welcome h1{font-size:22px}
.ac-grid4{gap:9px}.ac-grid3{grid-template-columns:1fr}.ac-crops{grid-template-columns:repeat(2,minmax(0,1fr))}
.ac-big{font-size:25px}.ac-chart{height:190px}}
`;
