import argparse
import json
import math
import platform
from importlib.metadata import version
from pathlib import Path
import numpy as np
from sklearn.impute import SimpleImputer
from sklearn.preprocessing import StandardScaler
from sklearn.pipeline import Pipeline
from sklearn.linear_model import Ridge, LogisticRegression
from .artifact import TARGETS, CLASSIFIERS, artifact_from_pipeline, predict_artifact, write_private

def fit_target(train_rows,target,feature_names,regularization,seed):
    rows=[r for r in train_rows if target in r['targets']]
    if target not in TARGETS or regularization<=0: raise ValueError('invalid_fit_config')
    X=np.asarray([[np.nan if r['features'].get(k) is None else r['features'][k] for k in feature_names] for r in rows],dtype=float)
    y=np.asarray([r['targets'][target] for r in rows],dtype=float)
    if not np.isfinite(y).all() or np.isinf(X).any(): raise ValueError('nonfinite_training_data')
    classifier=target in CLASSIFIERS
    if classifier and not set(y).issubset({0,1}): raise ValueError('invalid_binary_target')
    if len(rows)<2 or (classifier and len(set(y))<2): return None
    estimator=LogisticRegression(C=regularization,max_iter=2000,random_state=seed) if classifier else Ridge(alpha=regularization)
    model=Pipeline([('impute',SimpleImputer(strategy='median',keep_empty_features=True)),('scale',StandardScaler()),('model',estimator)])
    return model.fit(X,y)

def validate_dataset(dataset):
    rows=dataset['rows']; split=dataset['manifest']['split']; all_dates=[]; seen={}; ids=set()
    for block,key in [('train','trainDates'),('validation','validationDates'),('test','testDates')]:
        dates=split[key];all_dates+=dates
        for row in (r for r in rows if r['split']==block):
            if row['date'] not in dates: raise ValueError('split_date_mismatch')
            if row['matchId'] in seen and seen[row['matchId']]!=(block,row['date']): raise ValueError('split_match_overlap')
            seen[row['matchId']]=(block,row['date'])
            if row['rowId'] in ids: raise ValueError('duplicate_row')
            ids.add(row['rowId'])
    if len(ids)!=len(rows) or len(set(all_dates))!=len(all_dates) or all_dates!=sorted(all_dates): raise ValueError('invalid_split')
    names=dataset['manifest']['featureNames']
    if not names or len(names)!=len(set(names)): raise ValueError('invalid_feature_order')

def group_key(row): return f"{row['phase']}:{int(row['features']['innings2'])}"

def fit_baseline(rows,target):
    usable=[r for r in rows if target in r['targets']]
    if not usable: return None
    groups={}
    for r in usable: groups.setdefault(group_key(r),[]).append(r['targets'][target])
    return {'global':float(np.mean([r['targets'][target] for r in usable])),
            'groups':{key:float(np.mean(values)) for key,values in groups.items() if len(values)>=20}}

def baseline_predict(baseline,row): return baseline['groups'].get(group_key(row),baseline['global'])

def loss(target,truth,pred):
    y=np.asarray(truth);p=np.asarray(pred)
    if target in CLASSIFIERS:
        p=np.clip(p,1e-12,1-1e-12);return float(np.mean(-y*np.log(p)-(1-y)*np.log(1-p)))
    return float(np.mean(np.abs(y-p)))

def development_folds(rows,count):
    dates=sorted({r['date'] for r in rows})
    if len(dates)<count+1: return []
    chunks=np.array_split(dates,count+1)
    return [([r for r in rows if r['date'] in np.concatenate(chunks[:i])],
             [r for r in rows if r['date'] in chunks[i]]) for i in range(1,count+1)]

def choose_regularization(rows,target,names,policy):
    folds=development_folds(rows,policy['developmentFolds']);candidates=policy['logisticCs'] if target in CLASSIFIERS else policy['ridgeAlphas']
    trials=[]
    for reg in candidates:
        predictions=[];truth=[];logits=[]
        for train,validation in folds:
            model=fit_target(train,target,names,reg,policy['seed'])
            if model is None: continue
            a=artifact_from_pipeline(model,target,names)
            for r in validation:
                if target not in r['targets']: continue
                p=predict_artifact(a,r['features']);predictions.append(p);truth.append(r['targets'][target])
                if target in CLASSIFIERS: logits.append(math.log(p/(1-p)))
        if predictions: trials.append((loss(target,truth,predictions),reg,logits,truth))
    if not trials: return 1,None,0
    best=min(trials,key=lambda t:(t[0],t[1] if target in CLASSIFIERS else -t[1]))
    calibrator=None
    # Calibration uses out-of-fold training logits, never validation or test labels.
    if target in CLASSIFIERS and min(best[3].count(0),best[3].count(1))>=policy.get('minClassCount',20):
        calibration=LogisticRegression(C=1,max_iter=2000,random_state=policy['seed']).fit(np.asarray(best[2]).reshape(-1,1),best[3])
        calibrator={'slope':float(calibration.coef_[0,0]),'intercept':float(calibration.intercept_[0])}
    return best[1],calibrator,len(folds)

def train_dataset(dataset,policy):
    validate_dataset(dataset)
    rows=[r for r in dataset['rows'] if r['split']=='train'];names=dataset['manifest']['featureNames']
    if not rows: raise ValueError('empty_training_block')
    targets={};metrics={};support={}
    for target in TARGETS:
        usable=[r for r in rows if target in r['targets']]
        reg,calibrator,folds=choose_regularization(usable,target,names,policy)
        pipeline=fit_target(usable,target,names,reg,policy['seed'])
        baseline=fit_baseline(usable,target)
        metric={'status':'untrainable' if pipeline is None else 'fitted','samples':len(usable),'matches':len({r['matchId'] for r in usable}),
                'regularization':reg,'folds':folds,'exploratory':folds==0,'baseline':baseline}
        if pipeline is not None:
            a=artifact_from_pipeline(pipeline,target,names);a['calibrator']=calibrator;targets[target]=a
            support[target]={}
            for name in names:
                values=[float(r['features'][name]) for r in usable if r['features'].get(name) is not None]
                support[target][name]=[min(values),max(values)] if values else None
            raw=[predict_artifact(a,r['features'],raw=True) for r in usable];low,high=a['clip']
            metric['rawPredictionRange']=[min(raw),max(raw)]
            metric['outOfBoundCount']=sum((low is not None and p<low) or (high is not None and p>high) for p in raw)
        metrics[target]=metric
    manifest=dataset['manifest']
    artifact={'family':'t20-v1','datasetHash':dataset['datasetHash'],'policyHash':manifest['policyHash'],
              'identityVersion':manifest['identityVersion'],'featureVersion':manifest['featureVersion'],
              'trainCutoff':max(r['date'] for r in rows),'targets':targets,'support':support,'seed':policy['seed'],
              'software':{'python':platform.python_version(),**{k:version(k) for k in ('scikit-learn','numpy','scipy','joblib','threadpoolctl')}},
              'config':{'regularization':{k:v['regularization'] for k,v in metrics.items()},'developmentFolds':policy['developmentFolds']}}
    return artifact,{'datasetHash':dataset['datasetHash'],'policyHash':manifest['policyHash'],'targets':metrics,'status':'shadow'}

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--dataset',required=True);parser.add_argument('--policy',required=True);parser.add_argument('--output',required=True)
    args=parser.parse_args()
    for name in (args.dataset,args.policy,args.output):
        if not Path(name).is_absolute(): raise ValueError('absolute_paths_required')
    dataset=json.loads(Path(args.dataset).read_text());policy=json.loads(Path(args.policy).read_text())
    artifact,metrics=train_dataset(dataset,policy)
    write_private(Path(args.output)/'artifact.json',artifact);write_private(Path(args.output)/'metrics.json',metrics)
    parity={}
    for target,a in artifact['targets'].items():
        examples=[r['features'] for r in dataset['rows'] if r['split']=='train' and target in r['targets']][:3]+[{}]
        parity[target]=[{'features':f,'expected':predict_artifact(a,f)} for f in examples]
    write_private(Path(args.output)/'parity.json',parity)
    print(json.dumps({'status':'shadow','targets':{k:v['status'] for k,v in metrics['targets'].items()}}))

if __name__=='__main__': main()
