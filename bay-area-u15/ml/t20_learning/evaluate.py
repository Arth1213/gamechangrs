"""Predeclared observational evaluation; no claim of causal coaching benefit."""
import argparse
import json
import math
from pathlib import Path
import numpy as np
from .artifact import CLASSIFIERS,predict_artifact,write_private
from .train import validate_dataset,baseline_predict

def losses(y,p,classification):
    y=np.asarray(y,dtype=float);p=np.asarray(p,dtype=float)
    if classification:
        p=np.clip(p,1e-12,1-1e-12);return -y*np.log(p)-(1-y)*np.log(1-p)
    return np.abs(y-p)

def match_cluster_interval(loss_delta,match_ids,seed=20260920,draws=2000):
    groups=sorted(set(match_ids))
    if not groups: return None
    rng=np.random.default_rng(seed);ids=np.asarray(match_ids);deltas=np.asarray(loss_delta)
    sums=np.array([deltas[ids==m].sum() for m in groups]);counts=np.array([(ids==m).sum() for m in groups])
    sampled=rng.integers(0,len(groups),size=(draws,len(groups)))
    return np.quantile(sums[sampled].sum(axis=1)/counts[sampled].sum(axis=1),[.025,.975]).tolist()

def reliability(y,p):
    y=np.asarray(y);p=np.asarray(p);bins=[];ece=0.
    for i in range(5):
        mask=(p>=i/5)&(p<((i+1)/5) if i<4 else p<=1)
        count=int(mask.sum());observed=float(y[mask].mean()) if count else None;mean=float(p[mask].mean()) if count else None
        bins.append(dict(low=i/5,high=(i+1)/5,count=count,observedRate=observed,meanPrediction=mean))
        if count: ece+=count/len(y)*abs(observed-mean)
    return {'bins':bins,'ece':ece if len(y) else None}

def promotion_decision(m,policy):
    reasons=[]
    def finite(value):
        if isinstance(value,dict): return all(finite(v) for v in value.values())
        if isinstance(value,list): return all(finite(v) for v in value)
        return not isinstance(value,(int,float)) or math.isfinite(value)
    if not finite(m): return {'eligible':False,'reasons':['nonfinite_metrics'],'supportedPhases':[],'calibrated':False}
    if any(m.get(k,0)<policy[p] for k,p in [('trainMatches','minTrain'),('validationMatches','minValidation'),('testMatches','minTest')]): reasons.append('insufficient_matches')
    if m.get('compatible') is not True: reasons.append('incompatible_schema')
    if m.get('untouched') is not True: reasons.append('exposed_holdout')
    b=m.get('baselineLoss');c=m.get('candidateLoss')
    if b is None or b<=0: reasons.append('zero_baseline_loss')
    elif c is None or (b-c)/b+1e-12<policy['minRelativeGain']: reasons.append('insufficient_gain')
    ci=m.get('improvementCI')
    if not ci or ci[0]<=0: reasons.append('uncertain_improvement')
    phases=[]
    for phase,data in m.get('phases',{}).items():
        if data['matches']<policy.get('minPhaseMatches',5): continue
        if data['candidateLoss']>data['baselineLoss']*(1+policy['maxPhaseRegression']): reasons.append('phase_regression')
        else: phases.append(phase)
    if not phases: reasons.append('no_supported_phase')
    calibrated=False
    if m.get('classification'):
        if any(m.get(k,0)<policy['minClassCount'] for k in ['validationPos','validationNeg','testPos','testNeg']): reasons.append('insufficient_class_support')
        if m.get('brierDelta') is None or m['brierDelta']>0: reasons.append('brier_regression')
        calibrated=(m.get('calibrationAssessed') is True and all(m.get(k) is not None and m[k]<=policy['maxECE'] for k in ['ece','validationECE']))
        if not calibrated: reasons.append('calibration_failed')
    return {'eligible':not reasons,'reasons':sorted(set(reasons)),'supportedPhases':sorted(phases),'calibrated':calibrated and not reasons}

def evaluate_target(rows,predictions,baseline_predictions,target,policy):
    if len(rows)!=len(predictions) or len(rows)!=len(baseline_predictions): raise ValueError('prediction_length_mismatch')
    if not all(np.isfinite(v) for v in predictions+baseline_predictions): raise ValueError('nonfinite_prediction')
    dates={};matches={};blocks={k:[] for k in ('train','validation','test')}
    for i,row in enumerate(rows):
        if row['date'] in dates and dates[row['date']]!=row['split']: raise ValueError('split_date_overlap')
        if row['matchId'] in matches and matches[row['matchId']]!=(row['split'],row['date']): raise ValueError('split_match_overlap')
        dates[row['date']]=row['split'];matches[row['matchId']]=(row['split'],row['date']);blocks[row['split']].append(i)
    order=[{'train':0,'validation':1,'test':2}[dates[d]] for d in sorted(dates)]
    if order!=sorted(order): raise ValueError('split_date_order')
    y=np.array([r['targets'][target] for r in rows]);p=np.array(predictions);b=np.array(baseline_predictions);classification=target in CLASSIFIERS
    candidate=losses(y,p,classification);baseline=losses(y,b,classification);test=blocks['test'];val=blocks['validation']
    def summary(indices):
        return {'matches':len({rows[i]['matchId'] for i in indices}),'samples':len(indices),
                'candidateLoss':float(candidate[indices].mean()) if indices else None,'baselineLoss':float(baseline[indices].mean()) if indices else None}
    m={f'{k}Matches':summary(v)['matches'] for k,v in blocks.items()}
    m.update({**summary(test),'classification':classification,'improvementCI':match_cluster_interval((baseline-candidate)[test],[rows[i]['matchId'] for i in test],policy['seed'],policy['bootstrapDraws']),
              'validation':summary(val),'phases':{},'slices':{'season':{},'history':{}},'ruleComparison':'not_comparable','compatible':True,'untouched':False})
    for phase in ('powerplay','middle','death'): m['phases'][phase]=summary([i for i in test if rows[i]['phase']==phase])
    for season in sorted({str(rows[i].get('season','unknown')) for i in test}): m['slices']['season'][season]=summary([i for i in test if str(rows[i].get('season','unknown'))==season])
    support=lambda i: '0' if not rows[i]['features'].get('priorPlayerBalls') else '1–29' if rows[i]['features']['priorPlayerBalls']<30 else '>=30'
    for key in ['0','1–29','>=30']: m['slices']['history'][key]=summary([i for i in test if support(i)==key])
    if classification:
        for label,indices in [('validation',val),('test',test)]:
            m[label+'Pos']=int((y[indices]==1).sum());m[label+'Neg']=int((y[indices]==0).sum())
            m[label+'Reliability']=reliability(y[indices],p[indices])
        m['brierDelta']=float(np.mean((p[test]-y[test])**2)-np.mean((b[test]-y[test])**2)) if test else None
        m['ece']=m['testReliability']['ece'];m['validationECE']=m['validationReliability']['ece'];m['calibrationAssessed']=bool(test and val)
    return m

def evaluate_dataset(dataset,artifact,training,policy):
    validate_dataset(dataset)
    manifest=dataset['manifest']
    if any(artifact[k]!=manifest[k] for k in ('policyHash','featureVersion','identityVersion')) or artifact['datasetHash']!=dataset['datasetHash']: raise ValueError('artifact_provenance_mismatch')
    targets={}
    for target,a in artifact['targets'].items():
        rows=[r for r in dataset['rows'] if target in r['targets']]
        targets[target]=evaluate_target(rows,[predict_artifact(a,r['features']) for r in rows],
            [baseline_predict(training['targets'][target]['baseline'],r) for r in rows],target,policy)
    return {'datasetHash':dataset['datasetHash'],'policyHash':manifest['policyHash'],'targets':targets,'decisions':{k:promotion_decision(v,policy) for k,v in targets.items()}}

def main():
    p=argparse.ArgumentParser()
    for key in ('dataset','artifact','training','policy','output'): p.add_argument('--'+key,required=True)
    args=p.parse_args();load=lambda name:json.loads(Path(getattr(args,name)).read_text())
    write_private(args.output,evaluate_dataset(load('dataset'),load('artifact'),load('training'),load('policy')))

if __name__=='__main__': main()
