# data/raw-*.json 을 읽어 게임용 카드 데이터 js/players.js 를 만든다.
# 사용법:  powershell -ExecutionPolicy Bypass -File tools\build-cards.ps1
$ErrorActionPreference = 'Stop'
$root = Join-Path $PSScriptRoot '..'
function Read-Raw($k) { Get-Content -Raw -Encoding UTF8 (Join-Path $root "data\raw-$k.json") | ConvertFrom-Json }
function Num($v) { $d = 0.0; if ([double]::TryParse(("$v" -replace ',', ''), [ref]$d)) { $d } else { 0.0 } }
function Inn($v) {   # "159 2/3" -> 159.667
  $s = "$v".Trim(); $t = 0.0
  foreach ($part in $s -split ' ') {
    if ($part -match '^(\d+)/(\d+)$') { $t += [double]$matches[1] / [double]$matches[2] } else { $t += Num $part }
  }
  $t
}
# 값 배열에서 각 값의 백분위(0~1, 클수록 좋음)
function Get-Pct([double[]]$vals, [double]$x) {
  $below = ($vals | Where-Object { $_ -lt $x }).Count
  $eq = ($vals | Where-Object { $_ -eq $x }).Count
  if ($vals.Count -le 1) { return 0.5 }
  ($below + ($eq - 1) / 2) / ($vals.Count - 1)
}
function Stat($p) { [int][Math]::Round(35 + 64 * $p) }

$teamCode = @{ '삼성'='SS'; 'KT'='KT'; 'KIA'='HT'; 'LG'='LG'; '두산'='OB'; 'SSG'='SK'; '롯데'='LT'; 'NC'='NC'; '한화'='HH'; '키움'='WO' }

$h1 = Read-Raw hitter1; $h2 = Read-Raw hitter2; $pi = Read-Raw pitcher; $de = Read-Raw defense; $ru = Read-Raw runner
$h2m = @{}; foreach ($r in $h2) { $h2m[$r.id] = $r }
$rum = @{}; foreach ($r in $ru) { $rum[$r.id] = $r }
$posm = @{}; $gsm = @{}
foreach ($r in $de) {
  if ($r.POS_SC -eq '투수') { $gsm[$r.id] = Num $r.START_GAME_CN; continue }
  $g = Num $r.GAME_CN
  if (-not $posm.ContainsKey($r.id) -or $g -gt $posm[$r.id].g) { $posm[$r.id] = @{ pos = $r.POS_SC; g = $g } }
}

# ---------- 타자 ----------
$hit = @()
foreach ($r in $h1) {
  $pa = Num $r.PA_CN; if ($pa -lt 30) { continue }
  $x = $h2m[$r.id]; $y = $rum[$r.id]
  $ab = Num $r.AB_CN; $h = Num $r.HIT_CN; $tb = Num $r.TB_CN; $hr = Num $r.HR_CN
  $bb = Num $x.BB_CN; $hbp = Num $x.HP_CN
  $sb = if ($y) { Num $y.SB_CN } else { 0 }; $cs = if ($y) { Num $y.CS_CN } else { 0 }
  $rc = if (($ab + $bb + $hbp) -gt 0) { ($h + $bb + $hbp) * $tb / ($ab + $bb + $hbp) } else { 0 }
  $hit += [pscustomobject]@{
    r = $r; x = $x; pa = $pa; ab = $ab; h = $h; tb = $tb; hr = $hr; bb = $bb; hbp = $hbp; sb = $sb; cs = $cs; rc = $rc
    con = ($h + 0.250 * 60) / ($ab + 60)
    pow = ($tb - $h + 0.120 * 60) / ($ab + 60)
    eye = ($bb + $hbp + 0.085 * 60) / ($pa + 60)
    spd = $sb + 2 * (Num $r.H3_CN)
  }
}
$lgRate = ($hit | Measure-Object rc -Sum).Sum / ($hit | Measure-Object pa -Sum).Sum
foreach ($p in $hit) { $p | Add-Member val ($p.rc - ($lgRate - 0.033) * $p.pa + 0.2 * $p.sb - 0.4 * $p.cs) }

# ---------- 투수 ----------
$pit = @()
foreach ($r in $pi) {
  $ip = Inn $r.INN2_CN; if ($ip -lt 10) { continue }
  $k = Num $r.KK_CN; $bb = Num $r.BB_CN; $runs = Num $r.R_CN
  $pit += [pscustomobject]@{
    r = $r; ip = $ip; k = $k; bb = $bb; runs = $runs
    kp  = ($k + 7.5 * 2) / ($ip + 18) * 9
    ctl = - ($bb + 3.5 * 2) / ($ip + 18) * 9
    stb = - ($runs + 5.0 * 2) / ($ip + 18) * 9
  }
}
$lgRA9 = ($pit | Measure-Object runs -Sum).Sum / ($pit | Measure-Object ip -Sum).Sum * 9
$rep = $lgRA9 * 1.25
foreach ($p in $pit) { $p | Add-Member val ($rep * $p.ip / 9 - $p.runs + 0.5 * (Num $p.r.SV_CN) + 0.3 * (Num $p.r.HOLD_CN)) }

# ---------- 등급/능력치 ----------
function Set-Rank($list) {
  $sorted = @($list | Sort-Object val -Descending); $n = $sorted.Count
  for ($i = 0; $i -lt $n; $i++) {
    $q = $i / [Math]::Max(1, $n - 1)       # 0 = 최고
    $p = 1 - $q
    $sorted[$i] | Add-Member ovr ([int][Math]::Round(50 + 49 * [Math]::Pow($p, 1.7)))
    $sorted[$i] | Add-Member grade $(if ($q -lt 0.04) { 3 } elseif ($q -lt 0.14) { 2 } elseif ($q -lt 0.40) { 1 } else { 0 })
  }
}
Set-Rank $hit; Set-Rank $pit

$cards = New-Object System.Collections.ArrayList
$v = @{ con = [double[]]$hit.con; pow = [double[]]$hit.pow; eye = [double[]]$hit.eye; spd = [double[]]$hit.spd }
foreach ($p in $hit) {
  $r = $p.r; $x = $p.x
  $pos = if ($posm.ContainsKey($r.id)) { $posm[$r.id].pos } else { '지명타자' }
  [void]$cards.Add([ordered]@{
    id = "h$($r.id)"; n = $r.name; t = $teamCode[$r.team]; k = 'H'; pos = $pos; g = $p.grade; o = $p.ovr
    a = @((Stat (Get-Pct $v.con $p.con)), (Stat (Get-Pct $v.pow $p.pow)), (Stat (Get-Pct $v.eye $p.eye)), (Stat (Get-Pct $v.spd $p.spd)))
    s = [ordered]@{ G = [int](Num $r.GAME_CN); AVG = $r.HRA_RT; HR = [int]$p.hr; RBI = [int](Num $r.RBI_CN); H = [int]$p.h; SB = [int]$p.sb; OPS = $x.OPS_RT }
  })
}
$v = @{ kp = [double[]]$pit.kp; ctl = [double[]]$pit.ctl; stb = [double[]]$pit.stb; ip = [double[]]$pit.ip }
foreach ($p in $pit) {
  $r = $p.r; $g = Num $r.GAME_CN; $gs = if ($gsm.ContainsKey($r.id)) { $gsm[$r.id] } else { 0 }
  $role = if ($gs -ge $g * 0.5) { '선발투수' } elseif ((Num $r.SV_CN) -ge 10) { '마무리투수' } else { '구원투수' }
  [void]$cards.Add([ordered]@{
    id = "p$($r.id)"; n = $r.name; t = $teamCode[$r.team]; k = 'P'; pos = $role; g = $p.grade; o = $p.ovr
    a = @((Stat (Get-Pct $v.kp $p.kp)), (Stat (Get-Pct $v.ctl $p.ctl)), (Stat (Get-Pct $v.stb $p.stb)), (Stat (Get-Pct $v.ip $p.ip)))
    s = [ordered]@{ G = [int]$g; W = [int](Num $r.W_CN); L = [int](Num $r.L_CN); SV = [int](Num $r.SV_CN); HLD = [int](Num $r.HOLD_CN); ERA = $r.ERA_RT; IP = $r.INN2_CN; SO = [int]$p.k; WHIP = $r.WHIP_RT }
  })
}

$json = ConvertTo-Json -InputObject @($cards) -Depth 5 -Compress
$js = "// 자동 생성 파일: tools/build-cards.ps1 (출처: KBO 공식 기록실 2026 정규시즌)`nwindow.KBO_SEASON = 2026;`nwindow.KBO_PLAYERS = $json;`n"
New-Item -ItemType Directory -Force (Join-Path $root 'js') | Out-Null
[IO.File]::WriteAllText((Join-Path $root 'js\players.js'), $js, (New-Object Text.UTF8Encoding $false))
"hitters=$($hit.Count) pitchers=$($pit.Count) total=$($cards.Count)"
foreach ($gr in 3, 2, 1, 0) { "grade $gr : $(($cards | Where-Object { $_.g -eq $gr }).Count)" }
"-- top hitters"; $hit | Sort-Object ovr -Descending | Select-Object -First 8 | ForEach-Object { "{0} {1} {2} OPS {3}" -f $_.ovr, $_.r.name, $_.r.team, $_.x.OPS_RT }
"-- top pitchers"; $pit | Sort-Object ovr -Descending | Select-Object -First 8 | ForEach-Object { "{0} {1} {2} ERA {3} IP {4}" -f $_.ovr, $_.r.name, $_.r.team, $_.r.ERA_RT, $_.r.INN2_CN }
