$bl = 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe'
$base = 'D:\sites-ia\02-cartao-3d'
$log = "$base\blender\render.log"
"inicio $(Get-Date) (3 em paralelo)" | Out-File $log
$ps = foreach ($v in 'ambar', 'metal', 'gelo') {
  Start-Process -FilePath $bl -ArgumentList '-b', '-P', "$base\blender\cartao.py", '--', $v, '192', "$base\quadros\$v" -PassThru -NoNewWindow -RedirectStandardOutput "$base\blender\render-$v.out"
}
$ps | Wait-Process
"fim $(Get-Date)" | Out-File $log -Append