Set-StrictMode -Version Latest
$ErrorActionPreference='Stop'
if(-not ('NyraBoundedConsoleReaderV1' -as [type])){
 Add-Type -TypeDefinition 'using System; using System.Threading.Tasks; public static class NyraBoundedConsoleReaderV1 { public static Task<string> ReadLineAsync() { return Task.Run(() => Console.ReadLine()); } }'
}
function Start-NyraConsoleRead {return [NyraBoundedConsoleReaderV1]::ReadLineAsync()}
function Assert-NyraContinuous($Value,[string]$Code){if(!$Value){throw $Code}}
function Get-NyraContinuousHash([string]$Path){(Get-FileHash -LiteralPath $Path -Algorithm SHA256).Hash.ToLowerInvariant()}
function Read-NyraContinuousJson([string]$Path){[IO.File]::ReadAllText($Path)|ConvertFrom-Json -DateKind String}
function Get-NyraField($Object,[string]$Name){$P=$Object.PSObject.Properties[$Name];if($null -ne $P){return $P.Value};return $null}
function Test-NyraContinuousScope($Scope,[string]$Kind,$Initial,[DateTimeOffset]$Now){
 Assert-NyraContinuous ($Scope.schema -ceq 'nyra.stage3g.discovery-operation-scope.v1' -and $Scope.kind -ceq $Kind -and $Scope.approved -eq $false -and $Scope.nonPublishing -eq $true -and $Scope.maximumProtectedSeconds -eq 900) 'EXACT_NATIVE_SCOPE_KIND_AND_LIMITS'
 Assert-NyraContinuous ($Scope.mainSHA -ceq '1111111111111111111111111111111111111111' -and $Scope.treeSHA -ceq '2222222222222222222222222222222222222222' -and $Scope.resourceId -ceq '900000001' -and $Scope.targetSHA256 -ceq 'ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff') 'EXACT_SOURCE_TREE_RESOURCE_TARGET'
 foreach($N in @('reviewSHA256','sessionId','startsAt','endsAt','repositoryTrustSHA256','executionPolicySHA256')){Assert-NyraContinuous ((Get-NyraField $Scope $N) -ceq (Get-NyraField $Initial $N)) 'CONTINUOUS_SESSION_OR_REVIEW_CHANGED'}
 Assert-NyraContinuous ([DateTimeOffset]::Parse($Scope.startsAt) -le $Now -and $Now -lt [DateTimeOffset]::Parse($Scope.endsAt)) 'SCOPE_SESSION_EXPIRED_NO_CALL'
 if($Kind -ne 'installation'){Assert-NyraContinuous ($Scope.ownerDecisionId -cmatch '^[a-f0-9-]{36}$') 'NEW_SIGNED_OWNER_DECISION_BINDING'}
}
function Get-NyraContinuousRemaining($Context){
 $Wall=($Context.Deadline-[DateTimeOffset]::UtcNow).TotalSeconds
 return [Math]::Max(0,[Math]::Min($Wall,900-$Context.Watch.Elapsed.TotalSeconds))
}
function Assert-NyraPhaseAdmission([string]$Action,[double]$Remaining){
 $Minimum=@{renew=810;activate=570;reserve=480;verify=100;close=70}
 Assert-NyraContinuous ($Minimum.ContainsKey($Action) -and $Remaining -ge $Minimum[$Action]) 'WHOLE_PHASE_AND_CLOSURE_MARGIN_NO_CALL'
}
function Test-NyraPublicRun($Run,[string]$RunID,[DateTimeOffset]$ReservedAt){
 Assert-NyraContinuous ([string]$Run.id -ceq $RunID -and $Run.run_attempt -eq 1 -and $Run.event -ceq 'workflow_dispatch' -and $Run.head_branch -ceq 'main' -and $Run.head_sha -ceq '1111111111111111111111111111111111111111') 'ONE_EXACT_OWNER_RUN_CONTEXT'
 Assert-NyraContinuous ($Run.repository.full_name -ceq 'Noctua76/eliaskalyvas-website' -and $Run.actor.login -ceq 'Noctua76' -and [string]$Run.actor.id -ceq '217035723') 'EXACT_OWNER_DISPATCH_ACTOR'
 Assert-NyraContinuous ($Run.path -ceq '.github/workflows/nyra-live-trust-acceptance.yml' -and [DateTimeOffset]::Parse($Run.created_at) -ge $ReservedAt.AddMilliseconds(-$ReservedAt.Millisecond)) 'EXACT_WORKFLOW_AND_RESERVATION_TIME'
 if($Run.status -ceq 'completed'){Assert-NyraContinuous ($Run.conclusion -ceq 'success') 'OWNER_WORKFLOW_NOT_SUCCESSFUL'}
}
function Read-NyraBoundedApproval([string]$Expected,[double]$Seconds,$Context,[double]$RequiredAfter){
 Assert-NyraContinuous ($Seconds -gt 0 -and $Seconds -le 30) 'BOUNDED_OWNER_PROMPT'
 Write-Host ('OWNER EXACT DECISION REQUIRED: '+$Expected)
 $Task=Start-NyraConsoleRead;$Clock=[Diagnostics.Stopwatch]::StartNew()
 while(!$Task.IsCompleted){
  Assert-NyraContinuous ($Clock.Elapsed.TotalSeconds -lt $Seconds -and (Get-NyraContinuousRemaining $Context) -ge $RequiredAfter) 'OWNER_DECISION_TIMEOUT_NO_NATIVE_CALL'
  Start-Sleep -Milliseconds 50
 }
 Assert-NyraContinuous ($Clock.Elapsed.TotalSeconds -le $Seconds -and (Get-NyraContinuousRemaining $Context) -ge $RequiredAfter -and $Task.GetAwaiter().GetResult() -ceq $Expected) 'EXACT_OWNER_DECISION_REQUIRED_NO_CALL'
 return $Expected
}
Export-ModuleMember -Function Assert-NyraContinuous,Get-NyraContinuousHash,Read-NyraContinuousJson,Get-NyraField,Test-NyraContinuousScope,Get-NyraContinuousRemaining,Assert-NyraPhaseAdmission,Test-NyraPublicRun,Read-NyraBoundedApproval,Start-NyraConsoleRead
