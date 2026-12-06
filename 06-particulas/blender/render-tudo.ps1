$bl = 'C:\Program Files\Blender Foundation\Blender 5.2\blender.exe'
$base = 'D:\sites-ia\06-particulas'
$log = "$base\blender\render.log"
"inicio $(Get-Date) (3 em paralelo)" | Out-File $log
$ps = foreach ($i in 0, 1, 2) {
  Start-Process -FilePath $bl -ArgumentList '-b', '-P', "$base\blender\particulas.py", '--', "$base\quadros", $i, 3 -PassThru -NoNewWindow -RedirectStandardOutput "$base\blender\render-$i.out"
}
$ps | Wait-Process
"fim $(Get-Date)" | Out-File $log -Append
