param(
  [string]$IndexPath = ".\index.html",
  [string]$CmsJsonPath = ""
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Web.Extensions
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

Write-Host "=== VAT LI 10 PROMAX v8 - DONG GOI KHO HOC LIEU & TACH TAI NGUYEN ===" -ForegroundColor Cyan

# 1. Tao thu muc chuan
$dirs = @("assets\css", "assets\data", "assets\js", "assets\labs", "tools")
foreach ($d in $dirs) {
  if (-not (Test-Path $d)) { New-Item -ItemType Directory -Path $d -Force | Out-Null }
}

if (-not (Test-Path $IndexPath)) {
  throw "Khong tim thay file nguon: $IndexPath. Hay chay script ngay tai thu muc chua index.html!"
}
$rootDir = (Get-Location).Path
$html = [System.IO.File]::ReadAllText((Resolve-Path $IndexPath), [System.Text.Encoding]::UTF8)

# 2. Trich xuat assets/css/app.css tu <style>...</style> trong index.html
$styleMatch = [regex]::Match($html, "(?s)<style>(.*?)</style>")
if (-not $styleMatch.Success) { throw "Khong tim thay the <style> trong index.html!" }
$cssContent = $styleMatch.Groups[1].Value.Trim()
[System.IO.File]::WriteAllText((Join-Path $rootDir "assets\css\app.css"), $cssContent + "`n", $utf8NoBom)
Write-Host ("[OK] Da trich assets\css\app.css ({0:N1} KB)" -f ($cssContent.Length / 1024)) -ForegroundColor Green

# 3. Trich xuat IMAGES, DEFAULT_STUDY_GUIDES, DEFAULT_CORE_FLASHCARDS, QUOTES tu index.html
function Extract-ConstLine {
  param([string]$Text, [string]$ConstName)
  $m = [regex]::Match($Text, "(?m)^const\s+" + [regex]::Escape($ConstName) + "\s*=\s*(.+?);?\s*$")
  if ($m.Success) { return $m.Groups[1].Value.Trim().TrimEnd(';') }
  return $null
}

$imagesRaw = Extract-ConstLine -Text $html -ConstName "IMAGES"
$guidesRaw = Extract-ConstLine -Text $html -ConstName "DEFAULT_STUDY_GUIDES"
$fcRaw     = Extract-ConstLine -Text $html -ConstName "DEFAULT_CORE_FLASHCARDS"
$quotesRaw = Extract-ConstLine -Text $html -ConstName "QUOTES"
$defQRaw   = Extract-ConstLine -Text $html -ConstName "DEFAULT_QUESTIONS"

if ($imagesRaw) {
  [System.IO.File]::WriteAllText((Join-Path $rootDir "assets\data\images-vl10.js"), ('window.IMAGES = ' + $imagesRaw + ";`n"), $utf8NoBom)
  Write-Host "[OK] Da trich assets\data\images-vl10.js" -ForegroundColor Green
}
if ($guidesRaw) {
  [System.IO.File]::WriteAllText((Join-Path $rootDir "assets\data\guides-vl10.js"), ('window.DEFAULT_STUDY_GUIDES = ' + $guidesRaw + ";`n"), $utf8NoBom)
  Write-Host ("[OK] Da trich assets\data\guides-vl10.js ({0:N1} KB)" -f ($guidesRaw.Length / 1024)) -ForegroundColor Green
}
if ($quotesRaw) {
  [System.IO.File]::WriteAllText((Join-Path $rootDir "assets\data\quotes-vl10.js"), ('window.QUOTES = ' + $quotesRaw + ";`n"), $utf8NoBom)
  Write-Host "[OK] Da trich assets\data\quotes-vl10.js" -ForegroundColor Green
}

# 4. Ham chuan hoa MathJax / font Vat li (100% pure ASCII - an toan tuyet doi tren PS 5.1)
$script:puaMap = @{
  [char]0xF044 = '$\Delta$'; [char]0xF061 = '$\alpha$'; [char]0xF062 = '$\beta$'
  [char]0xF067 = '$\gamma$'; [char]0xF06D = '$\mu$';    [char]0xF070 = '$\pi$'
  [char]0xF077 = '$\omega$'; [char]0xF066 = '$\varphi$';[char]0xF0B1 = '$\pm$'
  [char]0xF0B4 = '$\times$'; [char]0xF0A3 = '$\le$';    [char]0xF0B3 = '$\ge$'
  [char]0xF0B9 = '$\ne$';    [char]0xF0BB = '$\approx$';[char]0xF0AE = '$\rightarrow$'
  [char]0xF0DE = '$\Rightarrow$'; [char]0xF0D7 = '$\times$'; [char]0xF0B0 = [string][char]0x00B0
}

function Normalize-PhysicsMath {
  param([string]$Raw)
  if ([string]::IsNullOrEmpty($Raw)) { return "" }
  $s = $Raw
  $s = [regex]::Replace($s, '[\u200B\u200C\u200D\uFEFF\uFFFD]', '')
  $s = [regex]::Replace($s, '[\uF000-\uF8FF]', {
    param($m)
    $ch = $m.Value[0]
    if ($script:puaMap.ContainsKey($ch)) { return $script:puaMap[$ch] }
    return ''
  })
  $s = [regex]::Replace($s, '(?i)<br\s*/?>', "`n")
  $s = [regex]::Replace($s, '(?i)</?(p|div)[^>]*>', "`n")
  $s = [regex]::Replace($s, '(?i)<sup[^>]*>(.*?)</sup>', '^$1')
  $s = [regex]::Replace($s, '(?i)<sub[^>]*>(.*?)</sub>', '_$1')
  $s = [regex]::Replace($s, '(?i)</?(b|strong|i|em|u|span|font)[^>]*>', '')
  $s = [regex]::Replace($s, '\\\\(vec|overrightarrow|frac|dfrac|Delta|alpha|beta|gamma|mu|pi|omega|varphi|sqrt|cdot|times|le|ge|ne|approx|pm|text|mathrm|rightarrow|Rightarrow|sin|cos|tan|circ)', '\$1')
  $s = [regex]::Replace($s, '[\u20D6\u20E1]', [string][char]0x20D7)
  $s = [regex]::Replace($s, '([A-Za-z])\u20D7(?:_([A-Za-z0-9]+))?', {
    param($m)
    $let = $m.Groups[1].Value
    $sub = $m.Groups[2].Value
    if ($sub) { return '$\vec{' + $let + '}_{' + $sub + '}$' }
    return '$\vec{' + $let + '}$'
  })
  $s = [regex]::Replace($s, "`n{3,}", "`n`n").Trim()
  return $s
}

function Has-UnbalancedDollar {
  param([string]$Str)
  if ([string]::IsNullOrEmpty($Str)) { return $false }
  $c = $Str.Replace('\$', '').Replace('$$', '')
  $cnt = ([regex]::Matches($c, '\$')).Count
  return ($cnt % 2 -ne 0)
}

# 5. Tim file JSON CMS (1.143+ cau) hoac dung DEFAULT_QUESTIONS tu index.html
if ([string]::IsNullOrWhiteSpace($CmsJsonPath)) {
  $found = Get-ChildItem -Path "." -Filter "Kho_Hoc_Lieu_VL10_CMS*.json" | Sort-Object LastWriteTime -Descending | Select-Object -First 1
  if ($found) { $CmsJsonPath = $found.FullName }
}

$ser = New-Object System.Web.Script.Serialization.JavaScriptSerializer
$ser.MaxJsonLength = 67108864 # 64 MB

$questions = New-Object System.Collections.ArrayList
$flashcards = $null

if ($CmsJsonPath -and (Test-Path $CmsJsonPath)) {
  Write-Host "[INFO] Dang doc kho CMS JSON: $CmsJsonPath" -ForegroundColor Yellow
  $cmsText = [System.IO.File]::ReadAllText((Resolve-Path $CmsJsonPath), [System.Text.Encoding]::UTF8)
  $cmsObj = $ser.DeserializeObject($cmsText)
  $qSrc = $null
  if ($cmsObj -is [System.Collections.IDictionary] -and $cmsObj.ContainsKey("questions")) {
    $qSrc = $cmsObj["questions"]
    if ($cmsObj.ContainsKey("flashcards") -and $cmsObj["flashcards"]) { $flashcards = $cmsObj["flashcards"] }
  } elseif ($cmsObj -is [System.Collections.IEnumerable]) {
    $qSrc = $cmsObj
  }
  foreach ($item in $qSrc) { [void]$questions.Add($item) }
} else {
  Write-Host "[WARN] Khong thay file Kho_Hoc_Lieu_VL10_CMS_*.json -> dung tam kho mac dinh trong index.html." -ForegroundColor DarkYellow
  $arr = $ser.DeserializeObject($defQRaw)
  foreach ($item in $arr) { [void]$questions.Add($item) }
}

# 6. Chuan hoa toan bo cau hoi & tach HK1 (L1-L8) vs HK2/CDLC (L9-L14, CD1-CD3, khac)
$hk1Ids = @("L1","L2","L3","L4","L5","L6","L7","L8")
$bankHk1 = New-Object System.Collections.ArrayList
$bankHk2 = New-Object System.Collections.ArrayList
$fixedMathCnt = 0
$oddDollarIds = New-Object System.Collections.ArrayList
$missingImgIds = New-Object System.Collections.ArrayList

# Regex phat hien cau thieu anh (ma hoa \uXXXX thuan ASCII)
$imgNeedRe = '(?i)(h\u00ecnh\s*(v\u1ebd|b\u00ean|sau|d\u01b0\u1edbi|tr\u00ean|minh\s*h\u1ecda|\d+)|nh\u01b0\s*h\u00ecnh|cho\s*h\u00ecnh|\u1edf\s*h\u00ecnh|trong\s*h\u00ecnh|xem\s*h\u00ecnh|quan\s*s\u00e1t\s*(h\u00ecnh|\u0111\u1ed3\s*th\u1ecb|s\u01a1\s*\u0111\u1ed3)|\u0111\u1ed3\s*th\u1ecb\s*(b\u00ean|sau|d\u01b0\u1edbi|tr\u00ean|h\u00ecnh|nh\u01b0\s*h\u00ecnh)|s\u01a1\s*\u0111\u1ed3\s*(b\u00ean|sau|d\u01b0\u1edbi|h\u00ecnh))'

foreach ($q in $questions) {
  if (-not ($q -is [System.Collections.IDictionary])) { continue }
  $changed = $false
  $qid = [string]$q["id"]
  foreach ($k in @("text","explain","solution")) {
    if ($q.ContainsKey($k) -and $q[$k] -is [string]) {
      $nv = Normalize-PhysicsMath $q[$k]
      if ($nv -ne $q[$k]) { $q[$k] = $nv; $changed = $true }
      if (Has-UnbalancedDollar $nv) { [void]$oddDollarIds.Add($qid) }
    }
  }
  foreach ($ak in @("options","statements","hints")) {
    if ($q.ContainsKey($ak) -and $q[$ak] -is [System.Collections.IEnumerable] -and -not ($q[$ak] -is [string])) {
      $newArr = New-Object System.Collections.ArrayList
      foreach ($el in $q[$ak]) {
        $sEl = [string]$el
        $nv = Normalize-PhysicsMath $sEl
        if ($nv -ne $sEl) { $changed = $true }
        if (Has-UnbalancedDollar $nv) { [void]$oddDollarIds.Add($qid) }
        [void]$newArr.Add($nv)
      }
      $q[$ak] = $newArr.ToArray()
    }
  }
  if ($q.ContainsKey("rubric") -and $q["rubric"] -is [System.Collections.IEnumerable]) {
    foreach ($rb in $q["rubric"]) {
      if ($rb -is [System.Collections.IDictionary] -and $rb.ContainsKey("desc") -and $rb["desc"] -is [string]) {
        $nv = Normalize-PhysicsMath $rb["desc"]
        if ($nv -ne $rb["desc"]) { $rb["desc"] = $nv; $changed = $true }
      }
    }
  }
  if ($changed) { $fixedMathCnt++ }

  $hasImg = ($q.ContainsKey("imgKey") -and -not [string]::IsNullOrWhiteSpace([string]$q["imgKey"]))
  if (-not $hasImg) {
    $hay = [string]$q["text"]
    if ([regex]::IsMatch($hay, $imgNeedRe)) { [void]$missingImgIds.Add($qid) }
  }

  $lid = ([string]$q["lessonId"]).Trim().ToUpper()
  if ($hk1Ids -contains $lid) { [void]$bankHk1.Add($q) } else { [void]$bankHk2.Add($q) }
}

$jsonHk1 = $ser.Serialize($bankHk1.ToArray())
$jsonHk2 = $ser.Serialize($bankHk2.ToArray())

$outHk1 = 'window.BANK_VL10_HK1 = ' + $jsonHk1 + ";`n"
$outHk2 = 'window.BANK_VL10_HK2 = ' + $jsonHk2 + ";`n" + 'window.DEFAULT_QUESTIONS = (window.BANK_VL10_HK1 || []).concat(window.BANK_VL10_HK2 || []);' + "`n"

[System.IO.File]::WriteAllText((Join-Path $rootDir "assets\data\bank-hk1.js"), $outHk1, $utf8NoBom)
[System.IO.File]::WriteAllText((Join-Path $rootDir "assets\data\bank-hk2.js"), $outHk2, $utf8NoBom)

if ($flashcards) {
  $jsonFc = $ser.Serialize($flashcards)
  [System.IO.File]::WriteAllText((Join-Path $rootDir "assets\data\flashcards-vl10.js"), ('window.DEFAULT_CORE_FLASHCARDS = ' + $jsonFc + ";`n"), $utf8NoBom)
  Write-Host ("[OK] Da xuat assets\data\flashcards-vl10.js tu CMS ({0} the)" -f $flashcards.Count) -ForegroundColor Green
} elseif ($fcRaw) {
  [System.IO.File]::WriteAllText((Join-Path $rootDir "assets\data\flashcards-vl10.js"), ('window.DEFAULT_CORE_FLASHCARDS = ' + $fcRaw + ";`n"), $utf8NoBom)
  Write-Host "[OK] Da trich assets\data\flashcards-vl10.js tu index.html" -ForegroundColor Green
}

$uniqOdd = @($oddDollarIds | Select-Object -Unique)
$oddColor = if ($uniqOdd.Count -gt 0) { "Red" } else { "Green" }
$missColor = if ($missingImgIds.Count -gt 0) { "Yellow" } else { "Green" }

Write-Host ""
Write-Host "================ KET QUA KIEM DINH & DONG GOI ================" -ForegroundColor Cyan
Write-Host ("  + Kho HK1 (assets\data\bank-hk1.js): {0} cau ({1:N1} KB)" -f $bankHk1.Count, ($jsonHk1.Length / 1024)) -ForegroundColor Green
Write-Host ("  + Kho HK2/CD (assets\data\bank-hk2.js): {0} cau ({1:N1} KB)" -f $bankHk2.Count, ($jsonHk2.Length / 1024)) -ForegroundColor Green
Write-Host ("  + Tong so cau tinh da dong goi: {0} cau" -f ($bankHk1.Count + $bankHk2.Count)) -ForegroundColor White
Write-Host ("  + So cau duoc tu dong lam sach MathJax/Font: {0} cau" -f $fixedMathCnt) -ForegroundColor Yellow
Write-Host ('  + Canh bao cau co dau $ le: {0} cau' -f $uniqOdd.Count) -ForegroundColor $oddColor
Write-Host ("  + Canh bao cau nhac den hinh nhung chua gan imgKey: {0} cau" -f $missingImgIds.Count) -ForegroundColor $missColor
if ($uniqOdd.Count -gt 0) {
  Write-Host ('    -> Ma cau le $: ' + (($uniqOdd | Select-Object -First 15) -join ", ")) -ForegroundColor Red
}
Write-Host "==============================================================" -ForegroundColor Cyan
