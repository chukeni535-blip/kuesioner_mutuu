const autocannon = require('autocannon');

const url = process.argv[2] || 'http://localhost:3000/api/responses';
const connections = parseInt(process.argv[3]) || 10;
const duration = parseInt(process.argv[4]) || 30;

autocannon({
  url,
  connections,
  duration,
}, (err, result) => {
  if (err) {
    console.error(err);
    process.exit(1);
  }
  const fs = require('fs');
  fs.writeFileSync(`./testing/results/hasil_c${connections}.json`, JSON.stringify(result, null, 2));
  console.log(`Selesai: c=${connections}, avg latency=${result.latency.average}ms, rps=${result.requests.average}`);
});