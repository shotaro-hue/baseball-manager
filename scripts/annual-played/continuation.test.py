import copy,importlib.util,json,os,tempfile,unittest,fcntl,subprocess,hashlib,socket
from pathlib import Path
from unittest.mock import patch
spec=importlib.util.spec_from_file_location('continuation',os.environ.get('CONTINUATION_SOURCE',str(Path(__file__).with_name('continue-validated-save.py'))))
m=importlib.util.module_from_spec(spec);spec.loader.exec_module(m)

class ContinuationSafetyTests(unittest.TestCase):
    def setUp(self):
        self.temp=tempfile.TemporaryDirectory(prefix='operator-tests-',dir=Path(__file__).parent);self.addCleanup(self.temp.cleanup)
        self.root=Path(self.temp.name);self.out=self.root/'browser';self.out.mkdir()
        self.source=self.out/'restored-source';self.source.mkdir();(self.source/'data').write_text('native profile fixture')
        for name,value in [('root',self.root),('out',self.out),('publish',lambda e:None)]:
            p=patch.object(m,name,value);p.start();self.addCleanup(p.stop)
        request=dict(year=2028,day=94,count=5,startedAt='2026-12-29T10:00:00Z')
        self.before=dict(years=5,seed=20261129,policy='fixture',saveId='fixture',activeProfile=str(self.source),complete=False,
            stage=dict(saveId='fixture',year=2028,day=94,revision=455,phase='season',load=dict(source='primary',status='primary'),archive=dict(status='legacy_unverified')),
            pageErrors=[],knownBatchWait=True,lastBatchRequest=request,observation=dict(batch=request,endReason='result-visible-and-queue-idle'),
            failure=dict(observerError=None,message='original failed assertion',caughtAt='2026-12-29T10:02:00Z'),checkpointSources=[],lastAttempt=dict(productTree='source',productDiffSha256='unchanged'))
        self.after=copy.deepcopy(self.before);self.after['stage'].update(day=99,revision=456)
        self.after.update(teamIds=list(range(12)),teamDays=[98]*12,
            results=[dict(day=str(d),log=1) for d in range(94,99)],
            clubResultRange=[dict(teamId=i,results=[dict(day=d,outcome=None) for d in range(94,99)]) for i in range(12)])
    def test_known_failure_is_eligible_without_reclassifying_it(self):
        self.assertTrue(m.eligible(self.before));self.assertEqual(self.before['failure']['message'],'original failed assertion')
    def test_original_page_error_rejects_even_when_probe_would_be_clean(self):
        self.before['pageErrors']=['unexpected worker error'];self.assertFalse(m.eligible(self.before))
    def test_unconfirmed_observation_rejects(self):
        self.before['observation']['endReason']='observation-window-ended';self.assertFalse(m.eligible(self.before))
    def test_stop_prevents_initial_report_read_and_child(self):
        (self.out/'STOP').write_text('resource stop')
        with patch.object(m,'read_state') as read,patch.object(m,'initialize') as init,patch.object(m.subprocess,'Popen') as popen:
            self.assertEqual(m.main(),0);read.assert_not_called();init.assert_not_called();popen.assert_not_called()
    def test_stop_prevents_verify_and_run(self):
        (self.out/'STOP').write_text('resource stop')
        with patch.object(m.archive_module,'tree') as tree,patch.object(m.subprocess,'Popen') as popen:
            self.assertFalse(m.verify(self.before));self.assertIsNone(m.run());tree.assert_not_called();popen.assert_not_called()
    def test_stop_prevents_large_state_parser(self):
        (self.out/'STOP').write_text('resource stop')
        with patch.object(m.subprocess,'run') as child,self.assertRaises(SystemExit):
            m.read_state()
        child.assert_not_called()
    def test_reviewed_native_receipt_requires_complete_source_report_and_stage(self):
        s=copy.deepcopy(self.before);receipt=self.root/'preservation-receipt.json'
        s['stage'].update(hashes=['a'*64]*13,counts={k:0 for k in ['contracts','reservations','resolutions','transactions','postingApplications','transitionReceipts','authorizations','oneOffCosts','teamHistory']})
        rows=m.archive_module.tree(self.source);(self.out/'report.json').write_text('retained report')
        data=dict(valid=True,STOPRetained=True,sourceProfile=str(self.source),sourceManifest=rows,reportSha256=m.archive_module.digest(self.out/'report.json'),saveId=s['saveId'],stage={k:s['stage'][k] for k in ['year','day','revision','hashes','counts','load']},productTree=s['lastAttempt']['productTree'])
        receipt.write_text(json.dumps(data));self.assertTrue(m.reviewed_native_receipt(s,receipt))
        for change in [lambda d:d['stage'].update(hashes=None),lambda d:d['stage'].update(hashes=['bad']*13),lambda d:d['stage'].update(counts={}),lambda d:d['stage']['counts'].update(contracts=-1),lambda d:d['stage']['load'].update(status='recovered'),lambda d:d['stage'].update(revision=True),lambda d:d.update(reportSha256='other')]:
            bad=copy.deepcopy(data);change(bad);receipt.write_text(json.dumps(bad));self.assertFalse(m.reviewed_native_receipt(s,receipt))
        missing=copy.deepcopy(s);missing['stage']['hashes']=None;bad=copy.deepcopy(data);bad['stage']['hashes']=None;receipt.write_text(json.dumps(bad));self.assertFalse(m.reviewed_native_receipt(missing,receipt))
        receipt.write_text(json.dumps(data));(self.source/'data').write_text('changed source');self.assertFalse(m.reviewed_native_receipt(s,receipt))

    def test_cpu_forfeit_rejects_and_retains_original_and_probe(self):
        self.after['clubResultRange'][0]['results'][0]['outcome']={'kind':'forfeit'}
        with patch.object(m,'run',return_value=0),patch.object(m,'read_state',return_value=self.after),patch.object(m.subprocess,'run') as archive:
            self.assertFalse(m.verify(self.before));archive.assert_not_called()
        self.assertEqual((self.source/'data').read_text(),'native profile fixture')
        self.assertTrue(list(self.root.glob('cold-verification-*/profile')))
    def test_saved_range_mismatch_rejects(self):
        self.after['stage']['day']=98
        with patch.object(m,'run',return_value=0),patch.object(m,'read_state',return_value=self.after),patch.object(m.subprocess,'run') as archive:
            self.assertFalse(m.verify(self.before));archive.assert_not_called()
        self.assertTrue(self.source.is_dir())
    def test_native_progress_retains_probe_report_and_only_removes_derived_profile(self):
        with patch.object(m,'run',return_value=0),patch.object(m,'read_state',return_value=self.after):
            self.assertTrue(m.verify(self.before))
        self.assertEqual((self.source/'data').read_text(),'native profile fixture')
        self.assertFalse(list(self.root.glob('cold-verification-*/profile')))
        receipts=list((self.root/'archives').glob('*.tar.gz.json'));self.assertEqual(len(receipts),1)
        receipt=json.loads(receipts[0].read_text());self.assertTrue(receipt['extractionVerified']);self.assertTrue(receipt['sourceCompacted'])
    def postseason_case(self,kind='game'):
        before=copy.deepcopy(self.before);before.update(knownBatchWait=False,lastBatchRequest=None,knownPostseasonWait=True,postseasonSingle=True)
        request=dict(year=2028,count=1,fromPlayed=1,revision=455,startedAt='2026-12-29T10:00:00Z')
        before.update(lastPostseasonRequest=request,observation=dict(operation='postseason',batch=request,endReason='result-visible-and-queue-idle'))
        before['stage'].update(day=144,hashes=['original']*13,postseason=dict(played=1,pastHistoryHash='past'))
        after=copy.deepcopy(before);after['stage'].update(revision=456,postseason=dict(played=1+int(kind=='game'),pastHistoryHash='past',championId=None,lastReceipt=dict(kind='annual-postseason',season=2028,baseRevision=455,revision=456,completed=int(kind=='game'),steps=[dict(kind=kind)])))
        after.update(teamIds=list(range(12)),teamDays=[143]*12,results=[dict(day=str(d),log=1) for d in range(1,144)],clubResultRange=[dict(teamId=i,results=[dict(day=d,outcome=None) for d in range(1,144)]) for i in range(12)])
        return before,after
    def test_postseason_single_eligible_but_bulk_or_other_observation_rejected(self):
        before,_=self.postseason_case();self.assertTrue(m.eligible(before))
        before['lastPostseasonRequest']['count']=40;self.assertFalse(m.eligible(before))
        before['lastPostseasonRequest']['count']=1;before['observation']['operation']='regularSeason';self.assertFalse(m.eligible(before))
    def test_native_postseason_game_is_confirmed_without_reclassifying_wait(self):
        before,after=self.postseason_case()
        with patch.object(m,'run',return_value=0),patch.object(m,'read_state',return_value=after):self.assertTrue(m.verify(before))
        self.assertEqual(before['failure']['message'],'original failed assertion');self.assertTrue(self.source.is_dir())
    def test_native_postseason_rest_is_valid_progress_without_inventing_a_game(self):
        before,after=self.postseason_case('rest')
        with patch.object(m,'run',return_value=0),patch.object(m,'read_state',return_value=after):self.assertTrue(m.verify(before))
    def test_championship_can_change_current_history_with_past_history_retained(self):
        before,after=self.postseason_case();after['stage']['hashes'][2]='current championship';after['stage']['postseason']['championId']=2
        with patch.object(m,'run',return_value=0),patch.object(m,'read_state',return_value=after):self.assertTrue(m.verify(before))
    def test_old_postseason_receipt_rejects_and_preserves_probe(self):
        before,after=self.postseason_case();after['stage']['postseason']['lastReceipt']['baseRevision']=454
        with patch.object(m,'run',return_value=0),patch.object(m,'read_state',return_value=after),patch.object(m.subprocess,'run') as archive:
            self.assertFalse(m.verify(before));archive.assert_not_called()
        self.assertTrue(list(self.root.glob('cold-verification-*/profile')))
    def test_multiple_postseason_steps_reject(self):
        before,after=self.postseason_case();after['stage']['postseason']['lastReceipt']['steps'].append(dict(kind='game'))
        with patch.object(m,'run',return_value=0),patch.object(m,'read_state',return_value=after),patch.object(m.subprocess,'run') as archive:
            self.assertFalse(m.verify(before));archive.assert_not_called()
    def test_changed_past_history_rejects(self):
        before,after=self.postseason_case();after['stage']['postseason']['pastHistoryHash']='changed'
        with patch.object(m,'run',return_value=0),patch.object(m,'read_state',return_value=after),patch.object(m.subprocess,'run') as archive:
            self.assertFalse(m.verify(before));archive.assert_not_called()
    def test_changed_regular_results_reject(self):
        before,after=self.postseason_case();after['stage']['hashes'][5]='changed regular result'
        with patch.object(m,'run',return_value=0),patch.object(m,'read_state',return_value=after),patch.object(m.subprocess,'run') as archive:
            self.assertFalse(m.verify(before));archive.assert_not_called()

    def posting_denial_case(self):
        before=copy.deepcopy(self.before);before.update(knownBatchWait=False,lastBatchRequest=None,knownPostingDenialWait=True)
        before['stage'].update(year=2028,day=144,phase='offseason',myId=4,hashes=['original']*13,counts=dict(transactions=10,postingApplications=3))
        request=dict(year=2028,day=144,count=1,teamId=4,revision=455,transactions=10,applications=3,startedAt='2026-12-30T10:00:00Z')
        before.update(lastPostingDenialRequest=request,observation=dict(operation='posting-denial',batch=request,endReason='result-visible-and-queue-idle'))
        actual=dict(saveId='fixture',epoch='epoch',baseRevision=455,season=2028,date='2028-12-01',teamId=4,requestId='request',decision='reject')
        txid=json.dumps(['human-posting-decision',actual],separators=(',',':'))
        p=dict(predecessorEconomyHash='original',transactionId=txid,command=dict(id=txid,type='decide-posting',requestId='request',decision='reject'),sourceRequest=actual,decisionRecord=dict(id=txid,kind='decision',requestId='request',decision='reject'),originalRequest=dict(id='request',playerId='player',teamId=4,season=2028),application=dict(id='request',playerId='player',teamId=4,season=2028,status='rejected'),transactions=11,applications=4)
        after=copy.deepcopy(before);after['stage'].update(revision=456,postingDenialProof=p,counts=dict(transactions=11,postingApplications=4));after['stage']['hashes'][1]='new economy'
        after.update(teamIds=list(range(12)),teamDays=[143]*12,results=[dict(day=str(d),log=1) for d in range(1,144)],clubResultRange=[dict(teamId=i,results=[dict(day=d,outcome=None) for d in range(1,144)]) for i in range(12)])
        return before,after
    def test_posting_denial_requires_exact_observation_and_current_baseline(self):
        before,_=self.posting_denial_case();self.assertTrue(m.eligible(before))
        before['observation']['operation']='retirements';self.assertFalse(m.eligible(before))
        before['observation']['operation']='posting-denial';before['lastPostingDenialRequest']['revision']-=1;self.assertFalse(m.eligible(before))
    def test_native_posting_rejection_is_confirmed_without_reclassifying_click(self):
        before,after=self.posting_denial_case()
        with patch.object(m,'run',return_value=0),patch.object(m,'read_state',return_value=after):self.assertTrue(m.verify(before))
        self.assertEqual(before['failure']['message'],'original failed assertion');self.assertTrue(self.source.is_dir());self.assertFalse(list(self.root.glob('cold-verification-*/profile')))
    def rejected_posting_proof(self,change):
        before,after=self.posting_denial_case();change(after)
        with patch.object(m,'run',return_value=0),patch.object(m,'read_state',return_value=after),patch.object(m.subprocess,'run') as archive:self.assertFalse(m.verify(before));archive.assert_not_called()
        self.assertTrue(self.source.is_dir());self.assertTrue(list(self.root.glob('cold-verification-*/profile')))
    def test_posting_approval_is_never_a_rejection(self):
        self.rejected_posting_proof(lambda a:a['stage']['postingDenialProof']['command'].update(decision='approve'))
    def test_posting_old_history_change_rejects(self):
        self.rejected_posting_proof(lambda a:a['stage']['postingDenialProof'].update(predecessorEconomyHash='changed history'))
    def test_posting_money_or_player_change_rejects(self):
        self.rejected_posting_proof(lambda a:a['stage']['hashes'].__setitem__(0,'changed team'))
    def test_posting_extra_transaction_rejects(self):
        self.rejected_posting_proof(lambda a:a['stage']['counts'].update(transactions=12))
    def test_posting_extra_application_rejects(self):
        self.rejected_posting_proof(lambda a:a['stage']['counts'].update(postingApplications=5))
    def test_posting_wrong_request_owner_rejects(self):
        self.rejected_posting_proof(lambda a:a['stage']['postingDenialProof']['originalRequest'].update(teamId=5))
    def test_posting_wrong_season_rejects(self):
        self.rejected_posting_proof(lambda a:a['stage']['postingDenialProof']['application'].update(season=2027))
    def test_posting_source_revision_mismatch_rejects(self):
        self.rejected_posting_proof(lambda a:a['stage']['postingDenialProof']['sourceRequest'].update(baseRevision=454))
    def test_posting_missing_proof_rejects(self):
        self.rejected_posting_proof(lambda a:a['stage'].update(postingDenialProof=None))
    def test_posting_unpublished_rejects(self):
        self.rejected_posting_proof(lambda a:a['stage'].update(revision=455))
    def test_posting_request_id_mismatch_rejects(self):
        self.rejected_posting_proof(lambda a:a['stage']['postingDenialProof']['application'].update(id='different'))
    def test_posting_stop_after_native_read_retains_probe(self):
        before,after=self.posting_denial_case()
        def stopped(*args,**kwargs):(self.out/'STOP').write_text('resource stop');return 0
        with patch.object(m,'run',side_effect=stopped),patch.object(m,'read_state') as read:self.assertFalse(m.verify(before));read.assert_not_called()
        self.assertTrue(list(self.root.glob('cold-verification-*/profile')))

    def renewal_case(self):
        before=copy.deepcopy(self.before);before.update(knownBatchWait=False,lastBatchRequest=None,knownRenewalOfferWait=True,attemptCount=1)
        before['lastAttempt']['time']='2026-12-30T10:00:00.000Z';before['failure']['caughtAt']='2026-12-30T10:02:00.000Z'
        before['stage'].update(year=2028,day=144,phase='offseason',myId=4,hashes=['original']*13,counts=dict(transactions=10,reservations=0,contracts=2,resolutions=1,authorizations=1,postingApplications=3,transitionReceipts=4,oneOffCosts=1,teamHistory=12))
        request=dict(saveId='fixture',year=2028,day=144,teamId=4,revision=455,playerId='player',salary=1200,years=1,invariantHash='a'*64,attempt=1,startedAt='2026-12-30T10:00:01.000Z',hashes=before['stage']['hashes'][:],counts=before['stage']['counts'].copy())
        before.update(lastRenewalOfferRequest=request,observation=dict(operation='renewal-offer',batch=copy.deepcopy(request),endReason='result-visible-and-queue-idle'))
        after=copy.deepcopy(before);after['stage'].update(revision=456,renewalOfferProof=dict(proposalId='proposal',playerId='player',teamId=4,season=2028,status='pending',baseRevision=455,revision=456,salary=1200,years=1,startSeason=2029,guaranteed=True))
        after['stage']['renewalInvariantHash']='a'*64;after['stage']['hashes'][1]='new economy';after['stage']['counts'].update(transactions=11,reservations=1)
        after.update(teamIds=list(range(12)),teamDays=[143]*12,results=[dict(day=str(d),log=1) for d in range(1,144)],clubResultRange=[dict(teamId=i,results=[dict(day=d,outcome=None) for d in range(1,144)]) for i in range(12)])
        return before,after
    def test_native_renewal_offer_is_confirmed(self):
        before,after=self.renewal_case()
        with patch.object(m,'run',return_value=0),patch.object(m,'read_state',return_value=after):self.assertTrue(m.verify(before))
        self.assertEqual(before['failure']['message'],'original failed assertion');self.assertTrue(self.source.is_dir());self.assertFalse(list(self.root.glob('cold-verification-*/profile')))
    def test_renewal_stale_or_wrong_request_rejects_before_inspection(self):
        for key,value in dict(saveId='other',attempt=0,startedAt='1990-01-01T00:00:00.000Z',year=2027,day=143,teamId=3,revision=454,salary=0,years=0,playerId='',hashes=['other']*13,counts={}).items():
            with self.subTest(key=key):
                before,_=self.renewal_case();before['lastRenewalOfferRequest'][key]=value;before['observation']['batch']=copy.deepcopy(before['lastRenewalOfferRequest'])
                with patch.object(m,'run') as run:self.assertFalse(m.verify(before));run.assert_not_called()
    def test_renewal_pending_ui_observation_rejects(self):
        before,_=self.renewal_case();before['observation']['endReason']='observation-window-ended';self.assertFalse(m.eligible(before))
    def test_renewal_other_observation_rejects(self):
        before,_=self.renewal_case();before['observation']['operation']='posting-denial';self.assertFalse(m.eligible(before))
    def test_renewal_original_page_error_rejects(self):
        before,_=self.renewal_case();before['pageErrors']=['worker failed'];self.assertFalse(m.eligible(before))
    def test_renewal_observer_error_rejects(self):
        before,_=self.renewal_case();before['failure']['observerError']='budget';self.assertFalse(m.eligible(before))
    def test_renewal_request_after_failure_rejects(self):
        before,_=self.renewal_case();before['lastRenewalOfferRequest']['startedAt']='9999-01-01T00:00:00.000Z';self.assertFalse(m.eligible(before))
    def rejected_renewal(self,change):
        before,after=self.renewal_case();change(after)
        with patch.object(m,'run',return_value=0),patch.object(m,'read_state',return_value=after),patch.object(m.subprocess,'run') as archive:self.assertFalse(m.verify(before));archive.assert_not_called()
        self.assertTrue(self.source.is_dir());self.assertTrue(list(self.root.glob('cold-verification-*/profile')))
    def test_renewal_missing_native_proof_rejects(self):self.rejected_renewal(lambda a:a['stage'].update(renewalOfferProof=None))
    def test_renewal_unpublished_rejects(self):self.rejected_renewal(lambda a:a['stage'].update(revision=455))
    def test_renewal_wrong_player_rejects(self):self.rejected_renewal(lambda a:a['stage']['renewalOfferProof'].update(playerId='other'))
    def test_renewal_wrong_team_rejects(self):self.rejected_renewal(lambda a:a['stage']['renewalOfferProof'].update(teamId=3))
    def test_renewal_wrong_salary_rejects(self):self.rejected_renewal(lambda a:a['stage']['renewalOfferProof'].update(salary=1300))
    def test_renewal_wrong_term_rejects(self):self.rejected_renewal(lambda a:a['stage']['renewalOfferProof'].update(years=2))
    def test_renewal_wrong_start_rejects(self):self.rejected_renewal(lambda a:a['stage']['renewalOfferProof'].update(startSeason=2028))
    def test_renewal_wrong_base_rejects(self):self.rejected_renewal(lambda a:a['stage']['renewalOfferProof'].update(baseRevision=454))
    def test_renewal_not_pending_rejects(self):self.rejected_renewal(lambda a:a['stage']['renewalOfferProof'].update(status='accepted'))
    def test_renewal_wrong_guarantee_rejects(self):self.rejected_renewal(lambda a:a['stage']['renewalOfferProof'].update(guaranteed=False))
    def test_renewal_extra_transaction_rejects(self):self.rejected_renewal(lambda a:a['stage']['counts'].update(transactions=12))
    def test_renewal_extra_reservation_rejects(self):self.rejected_renewal(lambda a:a['stage']['counts'].update(reservations=2))
    def test_renewal_changed_contract_ledger_rejects(self):self.rejected_renewal(lambda a:a['stage']['counts'].update(contracts=3))
    def test_renewal_past_data_rejects(self):self.rejected_renewal(lambda a:a['stage']['hashes'].__setitem__(2,'past changed'))
    def test_renewal_cpu_forfeit_rejects(self):self.rejected_renewal(lambda a:a['clubResultRange'][0]['results'][0].update(outcome={'kind':'forfeit'}))
    def test_renewal_source_product_change_rejects(self):self.rejected_renewal(lambda a:a['lastAttempt'].update(productDiffSha256='changed'))
    def test_renewal_stop_after_native_read_retains_probe(self):
        before,after=self.renewal_case()
        def stopped(*args,**kwargs):(self.out/'STOP').write_text('resource stop');return 0
        with patch.object(m,'run',side_effect=stopped),patch.object(m,'read_state') as read:self.assertFalse(m.verify(before));read.assert_not_called()
        self.assertTrue(list(self.root.glob('cold-verification-*/profile')))

class ControllerAdmissionTests(unittest.TestCase):
    def admission(self,scenario='valid'):
        with tempfile.TemporaryDirectory(prefix='admission-') as temporary:
            root=Path(temporary);formal=root/'browser';formal.mkdir();source=formal/'profile';source.mkdir();out=formal
            lock=(formal/'.validation.lock').open('a');self.addCleanup(lock.close);fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
            ticks=lambda pid:Path('/proc/'+str(pid)+'/stat').read_text().split(') ')[1].split()[19]
            control=formal/'admission.json';active=formal/'active.json';probe=root/'probe.mjs'
            probe.write_text("import{acquireControllerAdmission as acquire}from "+json.dumps((m.repo/'scripts/annual-played/controllerAdmission.js').as_uri())+";import{writeFile,readFile}from'node:fs/promises';const[file,out,scenario]=process.argv.slice(2);try{const a=await acquire(file,out);if(scenario==='stop-after')await writeFile(a.state.formalOut+'/STOP','stop');if(scenario==='hold-after')await writeFile(a.state.formalOut+'/HOLD.json','{}');if(scenario==='rewrite')await writeFile(file,(await readFile(file,'utf8'))+' ');if(scenario==='reclaim')await acquire(file,out);await a.check();console.log('admitted');}catch(e){console.error(String(e));process.exitCode=1;}")
            state=dict(token='unique',owner=dict(pid=os.getpid(),startTicks=ticks(os.getpid())),child=None,formalOut=str(formal),sourceProfile=str(source),allowedOut=str(out),allowedProfile=str(source),mode='validation',copyVerified=False,lockPath=str(formal/'.validation.lock'),activeFile=str(active))
            extra=[]
            if scenario.startswith('preserve'):
                (formal/'STOP').write_text('unchanged-stop');out=root/'inspection';out.mkdir();copy=out/'profile';copy.mkdir()
                state.update(mode='preservation',allowedOut=str(out),allowedProfile=str(copy),copyVerified=True,stopSha256=hashlib.sha256((formal/'STOP').read_bytes()).hexdigest());extra=['--inspect-only']
                if scenario=='preserve-gm':extra.append('--gm-policy-approved')
                if scenario=='preserve-source':state['allowedProfile']=str(source)
                if scenario=='preserve-unverified':state['copyVerified']=False
            if scenario=='held':(formal/'HOLD.json').write_text('{}')
            if scenario=='stopped':(formal/'STOP').write_text('stop')
            if scenario=='owner-expired':state['owner']['startTicks']='0'
            if scenario=='no-lock':fcntl.flock(lock,fcntl.LOCK_UN)
            command=['node',str(probe),str(control),str(out),scenario,*extra];state['allowedArgs']=command[2:]
            if scenario=='args':state['allowedArgs'].append('--injected')
            if scenario=='alternate-out':state['allowedOut']=str(root/'other')
            m.atomic_json(control,state);m.atomic_json(active,dict(token='unique',stateFile=str(control)))
            child=subprocess.Popen(command,cwd='/tmp',stdout=subprocess.PIPE,stderr=subprocess.PIPE,text=True)
            state['child']=dict(pid=child.pid,startTicks=ticks(child.pid))
            if scenario=='child-reuse':state['child']['pid']=os.getpid()
            if scenario=='superseded':m.atomic_json(active,dict(token='other',stateFile=str(control)))
            m.atomic_json(control,state);stdout,stderr=child.communicate(timeout=5)
            return child.returncode,stdout,stderr
    def test_listener_from_an_unrelated_process_is_not_accepted_as_vite(self):
        spec=importlib.util.spec_from_file_location('server_control',Path(__file__).with_name('server_control.py'));server=importlib.util.module_from_spec(spec);spec.loader.exec_module(server)
        with socket.socket() as listener:
            listener.bind(('127.0.0.1',0));listener.listen();port=listener.getsockname()[1]
            self.assertIn(os.getpid(),server.listener_pids(port))
            with self.assertRaisesRegex(RuntimeError,'Listener does not belong'):
                server.verify_server(m.repo,'http://127.0.0.1:'+str(port))
        with self.assertRaisesRegex(RuntimeError,'Only an identified local'):
            server.verify_server(m.repo,'https://example.invalid')

    def test_live_exclusive_owner_admits_bound_child_from_other_cwd(self):
        code,stdout,stderr=self.admission();self.assertEqual(code,0,stderr);self.assertIn('admitted',stdout)
    def test_preservation_retains_stop_and_admits_only_verified_separate_read(self):
        code,_,stderr=self.admission('preserve');self.assertEqual(code,0,stderr)
    def test_held_stopped_expired_reused_or_reconfigured_children_fail_closed(self):
        for case in ['held','stopped','owner-expired','no-lock','args','alternate-out','child-reuse','superseded','stop-after','hold-after','rewrite','reclaim','preserve-gm','preserve-source','preserve-unverified']:
            with self.subTest(case=case):
                code,stdout,stderr=self.admission(case);self.assertEqual(code,1);self.assertNotIn('admitted',stdout)


if __name__=='__main__':
    group=next((a.split('=',1)[1] for a in __import__('sys').argv if a.startswith('--group=')),None)
    if group:
        suite=unittest.TestSuite()
        cls=ControllerAdmissionTests if group=='admission' else ContinuationSafetyTests
        for name in unittest.defaultTestLoader.getTestCaseNames(cls):
            renewal='renewal' in name
            if group=='admission' or (group=='renewal')==renewal:suite.addTest(cls(name))
        raise SystemExit(not unittest.TextTestRunner().run(suite).wasSuccessful())
    unittest.main()
