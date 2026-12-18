# Публікація оновлення «Кузні Світів» на GitHub Pages.
# Ставить файлам новий номер версії (щоб браузери не брали старі з кешу), робить коміт і push.
# Використання:  .\publish.ps1 "Що змінилось"
param([string]$Message = "Оновлення")
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot

# Палітра «Реверсу» генерується зі style.css і theme.css — перебудовуємо, щоб нові стилі теж мали свої кольори
python -I tools/make_rev_theme.py
if ($LASTEXITCODE -ne 0) { throw 'Не вдалося згенерувати css/rev.css' }

$v = Get-Date -Format 'yyyyMMddHHmm'
$html = [IO.File]::ReadAllText("$PSScriptRoot\index.html", [Text.Encoding]::UTF8)
$html = [regex]::Replace($html, '\?v=\d+', "?v=$v")

# Кожен модуль з папки js має бути в import map, інакше браузер може взяти його старий варіант
foreach ($f in Get-ChildItem "$PSScriptRoot\js" -Filter *.js) {
  if ($html -notmatch [regex]::Escape("`"./js/$($f.Name)`"")) {
    Write-Warning "Модуля js/$($f.Name) немає в import map у index.html — додай рядок: `"./js/$($f.Name)`": `"./js/$($f.Name)?v=$v`""
  }
}
[IO.File]::WriteAllText("$PSScriptRoot\index.html", $html, (New-Object Text.UTF8Encoding $false))

# Офлайн-кеш: нова назва кешу в sw.js — браузер оновить service worker і прибере старі версії файлів і моделей
$sw = [IO.File]::ReadAllText("$PSScriptRoot\sw.js", [Text.Encoding]::UTF8)
$sw = [regex]::Replace($sw, "const CACHE = 'kuznya-[^']*';", "const CACHE = 'kuznya-$v';")
[IO.File]::WriteAllText("$PSScriptRoot\sw.js", $sw, (New-Object Text.UTF8Encoding $false))

git add -A
git commit -m $Message

# Презентація історії розробки (history/): новий слайд для щойно зробленого коміту + знімок «після».
# Якщо щось не вийшло — публікація все одно йде далі
try {
  python -I tools/history_update.py --shot
  if ($LASTEXITCODE -eq 0) {
    git add history
    git diff --cached --quiet
    if ($LASTEXITCODE -ne 0) { git commit -m "Історія розробки: нові коміти" }
  } else { Write-Warning 'Не вдалося оновити презентацію історії (history/)' }
} catch { Write-Warning "Презентація історії: $_" }

git push
Write-Host "Опубліковано версію $v. Сайт оновиться приблизно за хвилину: https://gonoleksiy.github.io/kuznya-svitiv/"
