#requires -Version 7.7
param([Parameter(Mandatory)][string]$ModulePath)
$ErrorActionPreference='Stop'
$PW=[string](Get-Process -Id $PID).Path
if($PSVersionTable.PSVersion.ToString() -cne '7.7.0'){throw 'EXACT770_REQUIRED'}
$Root=Join-Path ([IO.Path]::GetTempPath()) ('nyra-synthetic-process-'+[guid]::NewGuid().ToString('N'))
$null=New-Item -ItemType Directory -Path $Root;$Checks=0;$Processes=@()
try{
 $Echo=Join-Path $Root 'echo fixture.ps1'
 [IO.File]::WriteAllText($Echo,'param([string]$Approval,[string]$Path);@{approval=$Approval;path=$Path}|ConvertTo-Json -Compress')
 $Start=[Diagnostics.ProcessStartInfo]::new();$Start.FileName=$PW;$Start.UseShellExecute=$false;$Start.RedirectStandardOutput=$true
 foreach($A in @('-NoProfile','-File',$Echo,'-Approval','APPROVE SYNTHETIC abc','-Path',(Join-Path $Root 'with spaces.json'))){$Start.ArgumentList.Add($A)}
 $P=[Diagnostics.Process]::new();$P.StartInfo=$Start;$Processes+=,$P;$null=$P.Start();$Text=$P.StandardOutput.ReadToEnd();if(!$P.WaitForExit(10000)-or$P.ExitCode-ne0){throw 'ARGUMENT_FIXTURE_FAILED'}
 $R=$Text|ConvertFrom-Json -DateKind String
 if($R.approval-cne'APPROVE SYNTHETIC abc'-or$R.path-cne(Join-Path $Root 'with spaces.json')){throw 'ARGUMENT_CORRUPTION'};$Checks++
 $Prompt=Join-Path $Root 'prompt.ps1'
 [IO.File]::WriteAllText($Prompt,'param($Module);Import-Module $Module -Force -DisableNameChecking;$c=[pscustomobject]@{Deadline=[DateTimeOffset]::UtcNow.AddSeconds(900);Watch=[Diagnostics.Stopwatch]::StartNew()};try{$v=Read-NyraBoundedApproval "APPROVE SYNTHETIC abc" 1 $c 810;Write-Output "PROMPT_PASS"}catch{Write-Output $_.Exception.Message;exit 1}')
 foreach($Answer in @('APPROVE SYNTHETIC abc','approve synthetic abc','')){
  $S=[Diagnostics.ProcessStartInfo]::new();$S.FileName=$PW;$S.UseShellExecute=$false;$S.RedirectStandardInput=$true;$S.RedirectStandardOutput=$true
  foreach($A in @('-NoProfile','-File',$Prompt,'-Module',$ModulePath)){$S.ArgumentList.Add($A)}
  $P=[Diagnostics.Process]::new();$P.StartInfo=$S;$Processes+=,$P;$null=$P.Start()
  if($Answer){$P.StandardInput.WriteLine($Answer);$P.StandardInput.Flush()}
  if(!$P.WaitForExit(6000)){$P.Kill($true);throw 'UNBOUNDED_OWNER_PROMPT'}
  $Text=$P.StandardOutput.ReadToEnd();if($Answer-ceq'APPROVE SYNTHETIC abc'){if($P.ExitCode-ne0-or$Text-notmatch'PROMPT_PASS'){throw 'POSITIVE_OWNER_PROMPT'}}else{if($P.ExitCode-eq0){throw 'INVALID_OWNER_APPROVAL_ACCEPTED'}};$Checks++
 }
 $Grand=Join-Path $Root 'grand.ps1';[IO.File]::WriteAllText($Grand,'Start-Sleep -Seconds 60')
 $Child=Join-Path $Root 'child.ps1';$PidFile=Join-Path $Root 'synthetic-pids.json'
 [IO.File]::WriteAllText($Child,'param($Executable,$Grand,$Output);$s=[Diagnostics.ProcessStartInfo]::new();$s.FileName=$Executable;$s.UseShellExecute=$false;foreach($a in @("-NoProfile","-File",$Grand)){$s.ArgumentList.Add($a)};$p=[Diagnostics.Process]::new();$p.StartInfo=$s;$null=$p.Start();@{child=$PID;grandchild=$p.Id}|ConvertTo-Json|Set-Content -LiteralPath $Output;Start-Sleep -Seconds 60')
 $S=[Diagnostics.ProcessStartInfo]::new();$S.FileName=$PW;$S.UseShellExecute=$false
 foreach($A in @('-NoProfile','-File',$Child,'-Executable',$PW,'-Grand',$Grand,'-Output',$PidFile)){$S.ArgumentList.Add($A)}
 $P=[Diagnostics.Process]::new();$P.StartInfo=$S;$Processes+=,$P;$null=$P.Start();$Wait=[Diagnostics.Stopwatch]::StartNew()
 while(!(Test-Path -LiteralPath $PidFile)){if($Wait.Elapsed.TotalSeconds-gt8){throw 'SYNTHETIC_CHILD_NOT_READY'};Start-Sleep -Milliseconds 50}
 $IDs=Get-Content -LiteralPath $PidFile -Raw|ConvertFrom-Json
 if($P.WaitForExit(900)){throw 'SYNTHETIC_TIMEOUT_NOT_EXERCISED'};$P.Kill($true);$null=$P.WaitForExit(3000)
 foreach($ID in @($IDs.child,$IDs.grandchild)){if(Get-Process -Id $ID -ErrorAction SilentlyContinue){throw 'SYNTHETIC_DESCENDANT_SURVIVED'}};$Checks++
 Write-Host ('SYNTHETIC_LOCAL_PROCESS_BOUNDARY_PASS='+$Checks)
}finally{
 foreach($P in $Processes){try{if(!$P.HasExited){$P.Kill($true)}}catch{};$P.Dispose()}
 Remove-Item -LiteralPath $Root -Recurse -Force
}
