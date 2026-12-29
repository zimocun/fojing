$ErrorActionPreference = 'Continue'
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
Set-Location -LiteralPath $PSScriptRoot

Write-Host "==================================================" -ForegroundColor Yellow
Write-Host "  佛经 · 一键发布到 GitHub Pages 并生成 iPad 9 二维码" -ForegroundColor Yellow
Write-Host "==================================================" -ForegroundColor Yellow
Write-Host ""

$gh = Get-Command gh -ErrorAction SilentlyContinue
if (-not $gh) {
    Write-Host "[错误] 未找到 GitHub CLI (gh)，请先安装 https://cli.github.com/" -ForegroundColor Red
    exit 1
}

& gh auth status 2>$null
if ($LASTEXITCODE -ne 0) {
    Write-Host "[1/5] 检测到尚未登录 GitHub，即将启动浏览器授权..." -ForegroundColor Cyan
    Write-Host "      请按下方提示按 Enter 打开浏览器，并粘贴 8 位验证码完成授权。" -ForegroundColor Cyan
    Write-Host ""
    & gh auth login -h github.com -p https -w
    if ($LASTEXITCODE -ne 0) {
        Write-Host "[取消] GitHub 登录未完成。" -ForegroundColor Red
        exit 1
    }
}

$ghUser = (& gh api user -q .login 2>$null).Trim()
if (-not $ghUser) {
    Write-Host "[错误] 无法获取 GitHub 用户名，请重试。" -ForegroundColor Red
    exit 1
}

$repoName = "fojing"
$pagesUrl = "https://$ghUser.github.io/$repoName/"

Write-Host "[2/5] 检查并提交本地代码..." -ForegroundColor Cyan
if (-not (Test-Path ".git")) {
    & git init -b main
}
& git config user.name "fojing"
& git config user.email "fojing@local"
& git add -A
& git diff --cached --quiet
if ($LASTEXITCODE -ne 0) {
    & git commit -m "Deploy FoJing iPad 9 PWA web version"
}

Write-Host "[3/5] 当前 GitHub 账号：$ghUser" -ForegroundColor Cyan
Write-Host "      正在创建/推送公开仓库 $ghUser/$repoName ..." -ForegroundColor Cyan
& gh repo view "$ghUser/$repoName" 2>$null
if ($LASTEXITCODE -ne 0) {
    & gh repo create $repoName --public --source=. --remote=origin --push
} else {
    $hasOrigin = & git remote get-url origin 2>$null
    if (-not $hasOrigin) {
        & git remote add origin "https://github.com/$ghUser/$repoName.git"
    }
    & git push -u origin main
}
if ($LASTEXITCODE -ne 0) {
    Write-Host "[错误] 推送到 GitHub 失败，请检查网络连接后重试。" -ForegroundColor Red
    exit 1
}

Write-Host "[4/5] 正在开启 GitHub Pages (GitHub Actions 自动构建)..." -ForegroundColor Cyan
& gh api -X POST "repos/$ghUser/$repoName/pages" -f build_type=workflow 2>$null | Out-Null
if ($LASTEXITCODE -ne 0) {
    & gh api -X PUT "repos/$ghUser/$repoName/pages" -f build_type=workflow 2>$null | Out-Null
}

Write-Host "[5/5] 正在生成 iPad 9 扫码安装页面..." -ForegroundColor Cyan
$enc = [uri]::EscapeDataString($pagesUrl)
$html = @"
<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<title>佛经 · iPad 9 扫码添加到桌面</title>
<style>
  body { font-family: 'PingFang SC','Microsoft YaHei',sans-serif; background:#F7F3E9; color:#1F1E1B; display:flex; align-items:center; justify-content:center; min-height:100vh; margin:0; }
  .card { background:#fff; border:1.5px solid #D9CEB8; border-radius:24px; padding:32px 36px; max-width:460px; text-align:center; box-shadow:0 12px 32px rgba(0,0,0,.08); }
  h1 { margin:0 0 8px; font-size:24px; color:#B83B2B; }
  p { color:#555; font-size:14px; line-height:1.7; }
  .qr { margin:20px auto; padding:14px; background:#fff; border:1px solid #E2D6BE; border-radius:16px; display:inline-block; }
  .url { font-family:monospace; font-size:13px; background:#F7F3E9; padding:8px 12px; border-radius:10px; word-break:break-all; color:#2D4654; }
  ol { text-align:left; font-size:13px; color:#4A463F; line-height:1.85; padding-left:20px; }
  .tip { margin-top:14px; font-size:12px; color:#756F63; background:#FCFBF7; border:1px solid #E2D6BE; border-radius:12px; padding:10px 12px; text-align:left; }
</style>
</head>
<body>
  <div class="card">
    <h1>佛经 · iPad 9 网页版</h1>
    <p>用 iPad 9 相机扫码，在 <b>Safari</b> 打开并添加到主屏幕，即可全屏无地址栏使用：</p>
    <div class="qr"><img src="https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=$enc" width="240" height="240" alt="QR Code"></div>
    <div class="url"><a href="$pagesUrl" target="_blank">$pagesUrl</a></div>
    <ol>
      <li>等待 GitHub Actions 部署完成（首次推送约需 1～2 分钟）</li>
      <li>用 iPad 9 相机扫码并在 <b>Safari</b> 中打开上方网址</li>
      <li>点击右上角 <b>分享按钮</b> → 选择 <b>「添加到主屏幕」</b></li>
      <li>桌面即出现「佛经藏阁」朱砂印章图标，横竖屏自适应全屏诵读</li>
    </ol>
    <div class="tip"><b>iPad 9 使用提示：</b>支持 Apple Pencil 一代防误触批注，打开过的经书自动离线缓存。</div>
  </div>
</body>
</html>
"@
$utf8Bom = New-Object System.Text.UTF8Encoding($true)
[System.IO.File]::WriteAllText((Join-Path $PSScriptRoot "iPad9扫码安装.html"), $html, $utf8Bom)

Write-Host ""
Write-Host "==================================================" -ForegroundColor Green
Write-Host "  发布完成！" -ForegroundColor Green
Write-Host "  iPad 9 访问网址：$pagesUrl" -ForegroundColor Green
Write-Host "  (首次 GitHub Actions 构建约需 1～2 分钟生效)" -ForegroundColor Green
Write-Host "==================================================" -ForegroundColor Green
Start-Process (Join-Path $PSScriptRoot "iPad9扫码安装.html")