@echo off
powershell.exe -NoProfile -Command "$conn = Get-NetTCPConnection -LocalPort 8787 -State Listen -ErrorAction SilentlyContinue; foreach($c in $conn){$p = Get-CimInstance Win32_Process -Filter ('ProcessId='+$c.OwningProcess); if ($p.Name -eq 'node.exe' -and $p.CommandLine -match '\srede\.cjs$'){Stop-Process -Id $p.ProcessId}}"
