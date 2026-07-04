$URL = "http://localhost:3000/api/responses"
$levels = @(10, 50, 100, 200)

foreach ($C in $levels) {
    Write-Host "Menjalankan test dengan $C concurrent connections..."
    node testing/stress-test.js $URL $C 30
    Start-Sleep -Seconds 5
}

Write-Host "Semua test selesai. Cek folder testing/results/"