$bl = 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe'
$base = 'D:\sites-ia\07-olho-ia'
$log = "$base\blender\render.log"
"inicio $(Get-Date) (3 em paralelo)" | Out-File $log
$ps = foreach ($v in 'visivel', 'infra', 'ultra') {
  Start-Process -FilePath $bl -ArgumentList '-b', '-P', "$base\blender\olho.py", '--', $v, "$base\quadros-novos\$v" -PassThru -NoNewWindow -RedirectStandardOutput "$base\blender\render-$v.out"
}
$ps | Wait-Process
"fim $(Get-Date)" | Out-File $log -Append
