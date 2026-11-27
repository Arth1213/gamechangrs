import copy
import json
import numpy as np
import pytest
from t20_learning.train import fit_target, train_dataset, fit_baseline, baseline_predict
from t20_learning.artifact import artifact_from_pipeline, predict_artifact

TARGETS = ['over_runs', 'over_wicket', 'over_dot_fraction', 'entry_runs6', 'entry_dismissed6']

def rows():
    return [dict(date=f'2025-09-{1+i//10:02}', matchId=str(i//10), split='train', phase='middle',
                 features={'score': float(i), 'empty': None, 'innings2': 0},
                 targets={k: (i%2 if k in ['over_wicket','entry_dismissed6'] else i/60 if k=='over_dot_fraction' else 2*i+3) for k in TARGETS}) for i in range(60)]

def test_transform_fits_only_training_and_json_predicts():
    data = rows()[:20]
    model = fit_target(data, 'over_runs', ['score'], 0.1, 20260920)
    artifact = artifact_from_pipeline(model, 'over_runs', ['score'])
    assert artifact['impute'] == [9.5]
    assert artifact['mean'] == [9.5]
    assert abs(predict_artifact(artifact, {'score': 7.0})-max(0,float(model.predict([[7.0]])[0]))) < 1e-8
    assert np.isfinite(predict_artifact(artifact, {'score': None}))

@pytest.mark.parametrize('target', TARGETS)
def test_all_five_shapes_and_empty_feature(target):
    data=rows()
    pipeline=fit_target(data,target,['score','empty'],1,20260920)
    artifact=artifact_from_pipeline(pipeline,target,['score','empty'])
    assert len(artifact['coef'])==2
    actual=float(pipeline.predict_proba([[7,0]])[0,1]) if artifact['link']=='logistic' else float(pipeline.predict([[7,0]])[0])
    if target=='over_dot_fraction': actual=np.clip(actual,0,1)
    if target.endswith('runs') or target=='entry_runs6': actual=max(0,actual)
    assert abs(predict_artifact(artifact,{'score':7})-actual)<1e-8
    json.dumps(artifact,allow_nan=False)

def test_one_class_and_too_few_are_untrainable():
    assert fit_target(rows()[:1],'over_runs',['score'],1,1) is None
    data=rows()
    for r in data: r['targets']['over_wicket']=0
    assert fit_target(data,'over_wicket',['score'],1,1) is None

def test_baseline_uses_training_groups_only():
    data=rows()
    b=fit_baseline(data,'over_runs')
    assert baseline_predict(b,data[0])==np.mean([r['targets']['over_runs'] for r in data])
    assert baseline_predict(b,dict(phase='death',features={'innings2':1}))==b['global']

def dataset():
    data=rows()
    for i,r in enumerate(data): r['rowId']=str(i)
    data += [dict(rowId='val',date='2025-09-07',matchId='7',split='validation',phase='middle',features={'score':1e9,'empty':None,'innings2':0},targets={'over_runs':0}),
             dict(rowId='test',date='2025-09-08',matchId='8',split='test',phase='middle',features={'score':2e9,'empty':None,'innings2':0},targets={'over_runs':0})]
    return {'datasetHash':'a'*64,'manifest':{'featureNames':['score','empty'],'identityVersion':'v1','featureVersion':'v1','policyHash':'b'*64,
            'split':{'trainDates':[f'2025-09-{i:02}' for i in range(1,7)],'validationDates':['2025-09-07'],'testDates':['2025-09-08']}},'rows':data}

def policy(): return {'seed':20260920,'ridgeAlphas':[.1,1,10],'logisticCs':[.1,1,10],'developmentFolds':3}

def test_training_deterministic_and_no_holdout_transform_or_label_leakage():
    d=dataset(); a,ma=train_dataset(d,policy())
    changed=copy.deepcopy(d)
    for r in changed['rows']:
        if r['split']!='train': r['features']['score']=-1e9;r['targets']={k:1e6 for k in TARGETS}
    b,mb=train_dataset(changed,policy())
    assert a==b and ma==mb
    assert a['targets']['over_runs']['mean'][0]==29.5
    assert a['support']['over_runs']['score']==[0.,59.]
    assert ma['targets']['over_runs']['folds']==3

def test_forbidden_split_overlap_rejected():
    d=dataset();d['rows'][-1]['matchId']='0'
    with pytest.raises(ValueError,match='split'): train_dataset(d,policy())
