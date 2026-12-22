import fs from "fs";
const file = process.argv[2] || "src/App.jsx";
let s = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
if (s.includes("useIklim")) { console.log("File sudah pernah diubah."); process.exit(0); }
fs.writeFileSync(file + ".backup", s);

const ganti = (cari, baru) => {
  if (typeof cari === "string" ? !s.includes(cari) : !cari.test(s)) console.warn("Tidak ditemukan:", String(cari));
  s = s.replace(cari, () => baru);
};

ganti(/\/\* =+ DATA SIMULASI[\s\S]*?\n};\n/, "");
ganti('} from "recharts";', '} from "recharts";\nimport { useIklim } from "./iklim";');
ganti("export default function App() {", "export default function App() {\n  const SIM = useIklim();");
ganti("evaluateCrop(c, { t: SIM.temperature, h: SIM.humidity, r: SIM.rainfall }) })), []);",
  "evaluateCrop(c, { t: SIM.temperature, h: SIM.humidity, r: SIM.rainfall }) })), [SIM]);");

// Keterangan sumber data
ganti(/const SimulationNotice = \(\) => \([\s\S]*?\n\);\n/, `const SimulationNotice = () => (
  <Note>Sumber iklim: <a href="https://open-meteo.com" target="_blank" rel="noreferrer">Open-Meteo</a>, Kota Serang 2020–2025 (data reanalisis model cuaca, bukan pengukuran stasiun). Rentang kebutuhan tanaman dan kalender tanam masih contoh.</Note>
);
`);
ganti("{(pages[activeMenu] || pages.Dashboard)()}",
  `{!SIM.siap && ["Klasifikasi Iklim", "Kesesuaian Tanaman", "Pertimbangan Waktu Tanam", "Piramida DIKW"].includes(activeMenu) && <Note>{SIM.error ? "Gagal mengambil data iklim: " + SIM.error : "Memuat data iklim..."}</Note>}
          {(pages[activeMenu] || pages.Dashboard)()}`);

// Oldeman sekarang bisa dihitung
ganti(/<div className="ac-method"><strong>Oldeman<\/strong>.*<\/div>/,
  `<div className="ac-method"><strong>Oldeman</strong><p>Bulan basah (≥ 200 mm) berturut-turut: {SIM.oldeman?.bulanBasah ?? "--"} bulan.</p><Badge color="green">Zona {SIM.oldeman?.zona ?? "--"}</Badge></div>`);

// Label
[
  ["Kalender Tanam Simulasi", "Kalender Tanam (Contoh)"],
  [/periode tanam simulasi/gi, "periode tanam contoh"],
  ["Data simulasi (contoh)", "Data iklim + kalender contoh"],
  ["Mengandung simulasi", "Model iklim / contoh"],
  [/Nilai simulasi|Data ilustrasi/g, "Open-Meteo 2020–2025"],
  [/ Simulasi"/g, ' Rata-rata"'],
  [/\(simulasi\)/g, "(2020–2025)"],
  [/Hasil Simulasi/g, "Hasil"],
  [/ Ini ilustrasi, bukan klasifikasi wilayah sebenarnya\./g, " Dihitung dari data model cuaca."],
  [/Contoh Data Iklim/g, "Data Iklim"],
  [/data contoh/g, "data ini"],
  [/Data simulasi\/ilustrasi/g, "Open-Meteo (reanalisis)"],
  [/data simulasi/gi, "data iklim"],
  [/Parameter simulasi/g, "Parameter iklim"],
  [/simulasi/g, "data iklim"],
  [/Simulasi/g, "Data Iklim"],
].forEach(([a, b]) => { s = s.replaceAll(a, b); });

fs.writeFileSync(file, s);
console.log("Selesai. Cadangan:", file + ".backup");
