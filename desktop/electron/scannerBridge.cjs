const { execFile } = require('child_process');

const runPowerShell = (script) =>
  new Promise((resolve, reject) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script],
      { timeout: 120000, maxBuffer: 20 * 1024 * 1024 },
      (error, stdout, stderr) => {
        if (error) return reject(new Error(stderr || error.message));
        resolve((stdout || '').trim());
      }
    );
  });

const getScannerStatus = async () => {
  const script = `
    try {
      $mgr = New-Object -ComObject WIA.DeviceManager
      $count = $mgr.DeviceInfos.Count
      if ($count -gt 0) { "Connected ($count devices)" } else { "No scanner detected" }
    } catch {
      "WIA unavailable"
    }
  `;
  return runPowerShell(script);
};

const scanAllPages = async () => {
  const script = `
    try {
      $dialog = New-Object -ComObject WIA.CommonDialog
      $items = @()
      $index = 1

      while ($true) {
        try {
          $img = $dialog.ShowAcquireImage()
          if ($null -eq $img) { break }

          $temp = Join-Path $env:TEMP ("grademate_scan_" + [guid]::NewGuid().ToString() + ".jpg")
          $img.SaveFile($temp)
          $bytes = [System.IO.File]::ReadAllBytes($temp)
          $b64 = [System.Convert]::ToBase64String($bytes)
          Remove-Item $temp -ErrorAction SilentlyContinue

          $items += @{
            name = ("scan_" + $index + ".jpg")
            mimeType = "image/jpeg"
            base64 = $b64
          }
          $index++

          if ($index -gt 200) { break }
        } catch {
          break
        }
      }

      if ($items.Count -eq 0) { "[]"; exit 0 }
      $items | ConvertTo-Json -Compress
    } catch {
      throw $_
    }
  `;

  const raw = await runPowerShell(script);
  try {
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? parsed : [parsed];
  } catch {
    return [];
  }
};

const installScannerBridge = (ipcMain) => {
  ipcMain.handle('scanner:get-status', async () => getScannerStatus());
  ipcMain.handle('scanner:scan-all-pages', async () => scanAllPages());
};

module.exports = { installScannerBridge };
