/**
 * Simulasi "ribuan mahasiswa mengisi kuesioner serentak" untuk
 * membuktikan connection pooling + summary table incremental
 * mampu menangani peak traffic tanpa deadlock/timeout berlebihan.
 *
 * Jalankan (server harus sudah nyala di PORT):
 *   npm run load-test -- --n=1000 --templateId=1 --dosenId=1
 */
require('dotenv').config();

function parseArgs() {
  const args = {};
  process.argv.slice(2).forEach((a) => {
    const [k, v] = a.replace(/^--/, '').split('=');
    args[k] = v;
  });
  return args;
}

async function kirimSatu(baseUrl, templateId, dosenId, i) {
  const nim = `SIM-${i}-${Date.now()}`;
  const body = {
    nim,
    templateId: Number(templateId),
    dosenId: Number(dosenId),
    jawaban: { q1: 1 + (i % 5), q2: 1 + ((i + 2) % 5) },
    komentarTeks: i % 7 === 0 ? 'wifi lambat dan ruang kelas panas' : 'dosen menjelaskan dengan jelas',
  };
  const res = await fetch(`${baseUrl}/api/responses`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return res.status;
}

(async () => {
  const { n = 500, templateId = 1, dosenId = 1, baseUrl = `http://localhost:${process.env.PORT || 3000}` } = parseArgs();
  const total = Number(n);
  const konkurensi = 50; // batch paralel, mensimulasikan lonjakan bersamaan

  console.log(`Mengirim ${total} submit paralel (batch ${konkurensi}) ke ${baseUrl} ...`);
  const mulai = Date.now();
  let sukses = 0, gagal = 0;

  for (let batchStart = 0; batchStart < total; batchStart += konkurensi) {
    const batch = [];
    for (let i = batchStart; i < Math.min(batchStart + konkurensi, total); i++) {
      batch.push(
        kirimSatu(baseUrl, templateId, dosenId, i)
          .then((status) => { if (status === 201) sukses++; else gagal++; })
          .catch(() => { gagal++; })
      );
    }
    await Promise.all(batch);
  }

  const durasiMs = Date.now() - mulai;
  console.log(`\nSelesai: ${sukses} sukses, ${gagal} gagal, durasi ${durasiMs}ms`);
  console.log(`Throughput ~${(total / (durasiMs / 1000)).toFixed(1)} request/detik`);
})();
