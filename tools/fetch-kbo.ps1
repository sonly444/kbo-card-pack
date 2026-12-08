# KBO 공식 기록실(koreabaseball.com)에서 정규시즌 선수 기록을 팀별로 받아 data/raw-*.json 으로 저장한다.
# 사용법:  powershell -ExecutionPolicy Bypass -File tools\fetch-kbo.ps1 [-Season 2026]
param([int]$Season = 2026)

$ErrorActionPreference = 'Stop'
$base   = 'https://www.koreabaseball.com/Record/Player'
$prefix = 'ctl00$ctl00$ctl00$cphContents$cphContents$cphContents$'
$teams  = [ordered]@{ SS='삼성'; KT='KT'; HT='KIA'; LG='LG'; OB='두산'; SK='SSG'; LT='롯데'; NC='NC'; HH='한화'; WO='키움' }
$pages  = [ordered]@{
  hitter1 = "$base/HitterBasic/Basic1.aspx"
  hitter2 = "$base/HitterBasic/Basic2.aspx"
  pitcher = "$base/PitcherBasic/Basic1.aspx"
  defense = "$base/Defense/Basic.aspx"
  runner  = "$base/Runner/Basic.aspx"
}

function Get-Hidden($html) {
  $f = @{}
  foreach ($m in [regex]::Matches($html, '<input type="hidden" name="([^"]+)" id="[^"]*" value="([^"]*)"')) {
    $f[$m.Groups[1].Value] = [System.Net.WebUtility]::HtmlDecode($m.Groups[2].Value)
  }
  # 드롭다운의 현재 선택값도 함께 보낸다
  foreach ($m in [regex]::Matches($html, '<select name="([^"]+)"(.*?)</select>', 'Singleline')) {
    $sel = [regex]::Match($m.Groups[2].Value, '<option selected="selected" value="([^"]*)"')
    if (-not $sel.Success) { $sel = [regex]::Match($m.Groups[2].Value, '<option value="([^"]*)"') }
    $f[$m.Groups[1].Value] = $sel.Groups[1].Value
  }
  $f
}

function Set-Filter($f, $code) {
  $f["${prefix}ddlSeason`$ddlSeason"] = "$Season"
  $f["${prefix}ddlSeries`$ddlSeries"] = '0'
  $f["${prefix}ddlTeam`$ddlTeam"]     = $code
}

function Get-Rows($html) {
  $i = $html.IndexOf('<tbody>'); $e = $html.IndexOf('</tbody>', $i)
  if ($i -lt 0) { return @() }
  $body = $html.Substring($i, $e - $i)
  foreach ($tr in [regex]::Matches($body, '<tr>(.*?)</tr>', 'Singleline')) {
    $t = $tr.Groups[1].Value
    $p = [regex]::Match($t, 'playerId=(\d+)">([^<]+)</a>')
    if (-not $p.Success) { continue }
    $row = [ordered]@{ id = $p.Groups[1].Value; name = $p.Groups[2].Value.Trim() }
    $tds = [regex]::Matches($t, '<td(?: data-id="([^"]*)")?[^>]*>(.*?)</td>', 'Singleline')
    if ($tds.Count -gt 2) { $row.team = ($tds[2].Groups[2].Value -replace '<[^>]+>', '').Trim() }
    $ci = 0
    foreach ($td in $tds) {
      $ci++
      $key = $td.Groups[1].Value
      $val = ($td.Groups[2].Value -replace '<[^>]+>', '').Trim()
      if ($key) { $row[$key] = $val } elseif ($ci -eq 4 -and $html -match 'Defense/Basic') { $row.POS = $val }
    }
    [pscustomobject]$row
  }
}

function Get-TeamTable($url, $code) {
  $s = $null
  $r = Invoke-WebRequest -UseBasicParsing $url -SessionVariable s -TimeoutSec 60
  $f = Get-Hidden $r.Content
  $f['__EVENTTARGET'] = "${prefix}ddlTeam`$ddlTeam"
  Set-Filter $f $code
  $r =Invoke-WebRequest -UseBasicParsing $url -WebSession $s -Method Post -Body $f -TimeoutSec 60
  $all = @(Get-Rows $r.Content)
  $pg = 2
  while ($r.Content -match [regex]::Escape("ucPager`$btnNo$pg")) {
    $f = Get-Hidden $r.Content
    $f['__EVENTTARGET'] = "${prefix}ucPager`$btnNo$pg"
    Set-Filter $f $code
    $r =Invoke-WebRequest -UseBasicParsing $url -WebSession $s -Method Post -Body $f -TimeoutSec 60
    $all += @(Get-Rows $r.Content)
    $pg++
    Start-Sleep -Milliseconds 400
  }
  $all
}

$out = Join-Path $PSScriptRoot '..\data'
New-Item -ItemType Directory -Force $out | Out-Null
foreach ($k in $pages.Keys) {
  $rows = @()
  foreach ($code in $teams.Keys) {
    $t = @(Get-TeamTable $pages[$k] $code)
    Write-Host ("{0,-8} {1,-4} {2,3} rows" -f $k, $teams[$code], $t.Count)
    $rows += $t
    Start-Sleep -Milliseconds 400
  }
  $json = ConvertTo-Json -InputObject $rows -Depth 4
  [System.IO.File]::WriteAllText((Join-Path $out "raw-$k.json"), $json, (New-Object System.Text.UTF8Encoding $false))
}
Write-Host 'done'
