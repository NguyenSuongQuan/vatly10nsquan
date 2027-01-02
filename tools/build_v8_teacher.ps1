param(
  [string]$SourceIndex = ".\index.html",
  [string]$PatchFile = ".\assets\js\teacher-v8-patch.js",
  [string]$OutTeacherJs = ".\assets\js\teacher-app.js"
)

$ErrorActionPreference = "Stop"
Add-Type -AssemblyName System.Web.Extensions
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)
$rootDir = (Get-Location).Path

Write-Host "=== VAT LI 10 PROMAX v8 - BUILD TEACHER-APP.JS & WORKER KEYS ===" -ForegroundColor Cyan

if (-not (Test-Path $SourceIndex)) { throw "Khong tim thay $SourceIndex (ban v7.9.2 goc)!" }
if (-not (Test-Path $PatchFile))   { throw "Khong tim thay $PatchFile! Hay luu teacher-v8-patch.js truoc." }

$src = [System.IO.File]::ReadAllText((Resolve-Path $SourceIndex), [System.Text.Encoding]::UTF8)
if ($src.Length -lt 300000) {
  throw "File $SourceIndex qua nho (<300 KB) - co ve ban da thay bang index.html v8 roi! Hay tro -SourceIndex ve file index_v792_backup.html."
}

function Extract-Range {
  param([string]$Text, [string]$StartMarker, [string]$EndMarker, [string]$Label)
  $i1 = $Text.IndexOf($StartMarker)
  if ($i1 -lt 0) { throw "Khong tim thay moc bat dau [$Label]: $StartMarker" }
  $i2 = $Text.IndexOf($EndMarker, $i1 + $StartMarker.Length)
  if ($i2 -lt 0) { throw "Khong tim thay moc ket thuc [$Label]: $EndMarker" }
  $chunk = $Text.Substring($i1, $i2 - $i1).TrimEnd()
  Write-Host ("  [OK] Trich khoi {0,-26} : {1,6:N1} KB" -f $Label, ($chunk.Length / 1024)) -ForegroundColor Green
  return $chunk
}

$blocks = New-Object System.Collections.ArrayList
[void]$blocks.Add("/* ==================== VAT LI 10 MASTER PROMAX v8 - TEACHER MODULE (LAZY LOADED) ==================== */")

[void]$blocks.Add((Extract-Range $src "function initTeacherTab()" "/* ==================== V6.2 ENGINE:" "01_Auth_Overview_CMS"))
[void]$blocks.Add((Extract-Range $src "function updateCmsMissingImgBanner()" "async function checkUrlAssignment()" "02_CMS_Audit_Heatmap_CTT"))
[void]$blocks.Add((Extract-Range $src "const AI_PROVIDERS = {" "function normStudentName(str)" "03_MultiAI_ZeroPII"))
[void]$blocks.Add((Extract-Range $src "function cleanRosterLine(raw)" "const PIN_SAVED_KEY =" "04_Roster_Helpers"))
[void]$blocks.Add((Extract-Range $src "let _teacherShowPins = false;" "const rosterVerifyCache = {};" "05_Roster_PIN_Gen"))
[void]$blocks.Add((Extract-Range $src "function editDistance(a, b)" "/* ==================== BOOTSTRAP ==================== */" "06_Roster_Attendance_CSV"))
[void]$blocks.Add((Extract-Range $src "function renderClassroomEssayAiConfigUI()" "/* Student Exam Essay Photo Helpers" "07_EssayAI_ExamServer_Cfg"))
[void]$blocks.Add((Extract-Range $src "/* ==================== TEACHER ESSAY RE-GRADING STUDIO ==================== */" "/* ==================== STUDENT TWO-WAY ZERO-PII TEACHER REVIEW RECEIVER ==================== */" "08_EssayStudio_BatchAI"))
[void]$blocks.Add((Extract-Range $src "/* ==================== V5: RED PEN CANVAS ANNOTATION ENGINE ==================== */" "function openStudentReviewModal(histId)" "09_RedPen_Canvas"))
[void]$blocks.Add((Extract-Range $src "let MX_UPLOADED_FILES = [];" "/* --- Pure-JS Seeded PRNG" "10_Matrix_State"))
[void]$blocks.Add((Extract-Range $src "/* --- Native Pure-JS DOCX Table & Text Extractor" "/* --- Core Deterministic Matrix Exam Builder" "11_Matrix_DOCX_AI"))
[void]$blocks.Add((Extract-Range $src "function getCurrentMatrixConfigFromUI()" "/* --- Student Exam Lobby Auto-Discovery" "12_Matrix_Publish_UI"))
[void]$blocks.Add((Extract-Range $src "/* ==================== V7.6 PROMAX: VISUAL CLASS GRADEBOOK PDF" "function printStudentReviewPDF(histId)" "13_Gradebook_FeedbackPDF"))
[void]$blocks.Add((Extract-Range $src "function printTeacherEssaySinglePDF()" "function handleStartupTabRoute()" "14_SingleEssay_PDF"))
[void]$blocks.Add((Extract-Range $src "async function toggleAssignmentEssayResubmit(assignId, enabled)" "async function checkUrlEssayResubmit()" "15_Teacher_Resub_Toggle"))
[void]$blocks.Add((Extract-Range $src "let _trRenameCtx = null;" "function getPdfShowIntegrityPref()" "16_Teacher_Rename_Modal"))

$patchText = [System.IO.File]::ReadAllText((Resolve-Path $PatchFile), [System.Text.Encoding]::UTF8)
[void]$blocks.Add($patchText)

$finalJs = ($blocks -join "`n`n") + "`n"
$outFull = Join-Path $rootDir $OutTeacherJs.TrimStart('.\')
[System.IO.File]::WriteAllText($outFull, $finalJs, $utf8NoBom)
Write-Host ""
Write-Host ("[DONE] Da tao thanh cong {0} ({1:N1} KB)!" -f $OutTeacherJs, ($finalJs.Length / 1024)) -ForegroundColor Cyan

# Bonus: Xuat worker-keys-vl10.json (toan bo dap an P1-P3 tu bank-hk1.js + bank-hk2.js) cho Cloudflare Worker Cap 2
$hk1Path = Join-Path $rootDir "assets\data\bank-hk1.js"
$hk2Path = Join-Path $rootDir "assets\data\bank-hk2.js"
if ((Test-Path $hk1Path) -and (Test-Path $hk2Path)) {
  $ser = New-Object System.Web.Script.Serialization.JavaScriptSerializer
  $ser.MaxJsonLength = 67108864
  $keysMap = @{}
  foreach ($bp in @($hk1Path, $hk2Path)) {
    $raw = [System.IO.File]::ReadAllText($bp, [System.Text.Encoding]::UTF8)
    $m = [regex]::Match($raw, "(?s)window\.BANK_VL10_HK[12]\s*=\s*(\[.*\]);")
    if ($m.Success) {
      $arr = $ser.DeserializeObject($m.Groups[1].Value)
      foreach ($q in $arr) {
        $id = [string]$q["id"]
        $t  = [string]$q["type"]
        if ($t -eq "mcq" -and $q.ContainsKey("correct")) {
          $keysMap[$id] = @{ type = "mcq"; correct = [int]$q["correct"]; lessonId = [string]$q["lessonId"]; errCode = [string]$q["errCode"] }
        } elseif ($t -eq "tf" -and $q.ContainsKey("answers")) {
          $keysMap[$id] = @{ type = "tf"; answers = $q["answers"]; lessonId = [string]$q["lessonId"]; errCode = [string]$q["errCode"] }
        } elseif ($t -eq "sa" -and $q.ContainsKey("answer")) {
          $tolVal = if ($q.ContainsKey("tol")) { [double]$q["tol"] } else { 0.01 }
          $keysMap[$id] = @{ type = "sa"; answer = [string]$q["answer"]; tol = $tolVal; lessonId = [string]$q["lessonId"]; errCode = [string]$q["errCode"] }
        }
      }
    }
  }
  $keysJson = $ser.Serialize($keysMap)
  [System.IO.File]::WriteAllText((Join-Path $rootDir "worker-keys-vl10.json"), $keysJson, $utf8NoBom)
  Write-Host ("[DONE] Da xuat worker-keys-vl10.json ({0} khoa dap an P1-P3 cho Cloudflare Worker)!" -f $keysMap.Count) -ForegroundColor Yellow
}