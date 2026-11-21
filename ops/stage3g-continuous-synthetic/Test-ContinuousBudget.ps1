#requires -Version 7.7
param([Parameter(Mandatory)][string]$ModulePath)
$ErrorActionPreference='Stop'
Import-Module $ModulePath -Force -DisableNameChecking
$Checks=0
function Check([string]$Name,[scriptblock]$Body){& $Body;$script:Checks++;Write-Host ('PASS '+$Name)}
function Reject([string]$Name,[scriptblock]$Body){$Bad=$false;try{& $Body|Out-Null}catch{$Bad=$true};if(!$Bad){throw ('NOT_REJECTED_'+$Name)};$script:Checks++;Write-Host ('PASS reject '+$Name)}
$Now=[DateTimeOffset]::Parse('2026-11-21T12:00:00Z')
$Initial=[pscustomobject]@{schema='nyra.stage3g.discovery-operation-scope.v1';kind='installation';approved=$false;nonPublishing=$true;maximumProtectedSeconds=900;mainSHA='1111111111111111111111111111111111111111';treeSHA='2222222222222222222222222222222222222222';resourceId='900000001';targetSHA256='ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff';reviewSHA256=('a'*64);sessionId='11111111-1111-4111-8111-111111111111';startsAt='2026-11-21T11:59:00Z';endsAt='2026-11-21T13:00:00Z';repositoryTrustSHA256=('b'*64);executionPolicySHA256=('c'*64);ownerDecisionId=$null}
Check 'synthetic-installation-scope-only' {Test-NyraContinuousScope $Initial 'installation' $Initial $Now}
foreach($Field in @('mainSHA','treeSHA','resourceId','targetSHA256','reviewSHA256','sessionId','repositoryTrustSHA256','executionPolicySHA256')){
 $Copy=$Initial|ConvertTo-Json|ConvertFrom-Json -DateKind String;$Copy.$Field='changed'
 Reject ('changed-'+$Field) {Test-NyraContinuousScope $Copy 'installation' $Initial $Now}
}
$Copy=$Initial|ConvertTo-Json|ConvertFrom-Json -DateKind String;$Copy.approved=$true
Reject 'preapproved-scope-rejected' {Test-NyraContinuousScope $Copy 'installation' $Initial $Now}
$Copy=$Initial|ConvertTo-Json|ConvertFrom-Json -DateKind String;$Copy.maximumProtectedSeconds=901
Reject 'timer-extension-rejected' {Test-NyraContinuousScope $Copy 'installation' $Initial $Now}
Reject 'expired-scope' {Test-NyraContinuousScope $Initial 'installation' $Initial $Now.AddHours(2)}
Reject 'future-scope' {Test-NyraContinuousScope $Initial 'installation' $Initial $Now.AddHours(-2)}
foreach($Pair in @(@('renew',810),@('activate',570),@('reserve',480),@('verify',100),@('close',70))){
 $Action=[string]$Pair[0];$Minimum=[double]$Pair[1]
 Check ('exact-admission-'+$Action) {Assert-NyraPhaseAdmission $Action $Minimum}
 Reject ('under-admission-'+$Action) {Assert-NyraPhaseAdmission $Action ($Minimum-0.001)}
}
Reject 'unsupported-stage' {Assert-NyraPhaseAdmission 'dispatch' 900}
$Watch=[pscustomobject]@{Elapsed=[pscustomobject]@{TotalSeconds=901}}
Check 'monotonic-budget-cannot-extend' {if((Get-NyraContinuousRemaining ([pscustomobject]@{Deadline=[DateTimeOffset]::UtcNow.AddHours(1);Watch=$Watch})) -ne 0){throw 'CLOCK_EXTENDED'}}
$Run=[pscustomobject]@{id=123;run_attempt=1;event='workflow_dispatch';head_branch='main';head_sha=$Initial.mainSHA;repository=[pscustomobject]@{full_name='Noctua76/eliaskalyvas-website'};actor=[pscustomobject]@{login='Noctua76';id=217035723};path='.github/workflows/nyra-live-trust-acceptance.yml';created_at='2026-11-21T12:00:01Z';status='completed';conclusion='success'}
Check 'one-synthetic-owner-run' {Test-NyraPublicRun $Run '123' $Now}
foreach($Pair in @(@('run_attempt',2),@('event','push'),@('head_branch','other'),@('head_sha',('0'*40)),@('conclusion','failure'),@('created_at','2026-11-21T11:59:59Z'),@('path','.github/workflows/other.yml'))){
 $Copy=$Run|ConvertTo-Json -Depth 10|ConvertFrom-Json -DateKind String;$Copy.($Pair[0])=$Pair[1]
 Reject ('wrong-run-'+$Pair[0]) {Test-NyraPublicRun $Copy '123' $Now}
}
Reject 'wrong-run-id' {Test-NyraPublicRun $Run '124' $Now}
$Copy=$Run|ConvertTo-Json -Depth 10|ConvertFrom-Json -DateKind String;$Copy.actor.id=1
Reject 'wrong-dispatch-owner' {Test-NyraPublicRun $Copy '123' $Now}
$Copy=$Run|ConvertTo-Json -Depth 10|ConvertFrom-Json -DateKind String;$Copy.repository.full_name='other/repo'
Reject 'wrong-repository' {Test-NyraPublicRun $Copy '123' $Now}
Write-Host ('SYNTHETIC_CONTINUOUS_BUDGET_PASS='+$Checks)
