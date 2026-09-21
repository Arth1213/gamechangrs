import json
import math
import os
import tempfile
from pathlib import Path

CLASSIFIERS = {'over_wicket', 'entry_dismissed6'}
TARGETS = ('over_runs', 'over_wicket', 'over_dot_fraction', 'entry_runs6', 'entry_dismissed6')

def sigmoid(x):
    return 1 / (1 + math.exp(-x)) if x >= 0 else math.exp(x) / (1 + math.exp(x))

def validate_artifact(a):
    n=len(a['featureNames'])
    if not n or len(set(a['featureNames'])) != n or a['target'] not in TARGETS or a['schemaVersion'] != 1:
        raise ValueError('invalid_artifact')
    for key in ('impute','mean','scale','coef'):
        if len(a[key])!=n or not all(math.isfinite(x) for x in a[key]): raise ValueError('invalid_artifact_array')
    if any(x<=0 for x in a['scale']) or not math.isfinite(a['intercept']): raise ValueError('invalid_artifact_transform')
    if a['link'] != ('logistic' if a['target'] in CLASSIFIERS else 'identity'): raise ValueError('invalid_artifact_link')
    if a['calibrator'] is not None and (a['target'] not in CLASSIFIERS or not all(math.isfinite(a['calibrator'][k]) for k in ('slope','intercept'))):
        raise ValueError('invalid_calibrator')
    json.dumps(a,allow_nan=False)
    return a

def artifact_from_pipeline(pipeline,target,feature_names):
    model=pipeline.named_steps['model']
    return validate_artifact(dict(schemaVersion=1,target=target,featureNames=feature_names,
        impute=pipeline.named_steps['impute'].statistics_.tolist(),mean=pipeline.named_steps['scale'].mean_.tolist(),
        scale=pipeline.named_steps['scale'].scale_.tolist(),coef=model.coef_.reshape(-1).tolist(),intercept=float(model.intercept_.reshape(-1)[0] if hasattr(model.intercept_,'reshape') else model.intercept_),
        link='logistic' if target in CLASSIFIERS else 'identity',
        clip=[1e-12,1-1e-12] if target in CLASSIFIERS else [0,1] if target=='over_dot_fraction' else [0,None],calibrator=None))

def predict_artifact(a,features,raw=False):
    validate_artifact(a)
    x=[a['impute'][i] if features.get(k) is None else float(features[k]) for i,k in enumerate(a['featureNames'])]
    if not all(math.isfinite(v) for v in x): raise ValueError('nonfinite_features')
    value=a['intercept']+sum((v-a['mean'][i])/a['scale'][i]*a['coef'][i] for i,v in enumerate(x))
    if a['calibrator']: value=value*a['calibrator']['slope']+a['calibrator']['intercept']
    if a['link']=='logistic': value=sigmoid(value)
    if not math.isfinite(value): raise ValueError('nonfinite_prediction')
    if not raw:
        low,high=a['clip']
        if low is not None: value=max(low,value)
        if high is not None: value=min(high,value)
    return value

def write_private(path,body):
    path=Path(path);path.parent.mkdir(parents=True,exist_ok=True,mode=0o700)
    if path.exists() or path.is_symlink(): raise ValueError('output_exists')
    fd,temp=tempfile.mkstemp(prefix='.t20-',dir=path.parent)
    try:
        with os.fdopen(fd,'w') as stream:
            json.dump(body,stream,allow_nan=False,sort_keys=True,separators=(',',':'));stream.flush();os.fsync(stream.fileno())
        # Hard-link is an atomic create-without-overwrite on the same filesystem.
        os.link(temp,path)
    finally: os.unlink(temp)
