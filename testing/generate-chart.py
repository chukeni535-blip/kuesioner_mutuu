import json
import matplotlib.pyplot as plt
import os

RESULTS_DIR = "testing/results"
files = {
    10: f"{RESULTS_DIR}/hasil_c10.json",
    50: f"{RESULTS_DIR}/hasil_c50.json",
    100: f"{RESULTS_DIR}/hasil_c100.json",
    200: f"{RESULTS_DIR}/hasil_c200.json"
}

concurrency, latency_avg, latency_p99, rps, errors = [], [], [], [], []

for c, f in files.items():
    if not os.path.exists(f):
        print(f"File tidak ditemukan: {f}")
        continue
    data = json.load(open(f))
    concurrency.append(c)
    latency_avg.append(data["latency"]["average"])
    latency_p99.append(data["latency"]["p99"])
    rps.append(data["requests"]["average"])
    errors.append(data.get("errors", 0))

fig, axs = plt.subplots(1, 3, figsize=(15, 4))

axs[0].plot(concurrency, latency_avg, marker='o', label='Avg')
axs[0].plot(concurrency, latency_p99, marker='o', label='P99')
axs[0].set_title("Latency vs Concurrent Users")
axs[0].set_xlabel("Concurrent Users")
axs[0].set_ylabel("Latency (ms)")
axs[0].legend()

axs[1].plot(concurrency, rps, marker='o', color='green')
axs[1].set_title("Throughput (RPS) vs Concurrent Users")
axs[1].set_xlabel("Concurrent Users")
axs[1].set_ylabel("Requests/sec")

axs[2].bar(concurrency, errors, color='red')
axs[2].set_title("Error Count vs Concurrent Users")
axs[2].set_xlabel("Concurrent Users")
axs[2].set_ylabel("Jumlah Error")

plt.tight_layout()
plt.savefig("testing/results/stress_test_report.png", dpi=200)
print("Grafik tersimpan di testing/results/stress_test_report.png")