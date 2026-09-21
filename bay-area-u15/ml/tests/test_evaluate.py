import copy
import pytest
from t20_learning.evaluate import promotion_decision,evaluate_target,match_cluster_interval

POLICY=dict(minTrain=30,minValidation=10,minTest=10,minClassCount=20,minRelativeGain=.05,maxPhaseRegression=.10,minPhaseMatches=5,maxECE=.10,seed=20260920,bootstrapDraws=2000,reliabilityBins=5)
def good(): return dict(trainMatches=40,validationMatches=12,testMatches=11,baselineLoss=1.,candidateLoss=.95,improvementCI=[.01,.1],classification=False,phases={'middle':dict(matches=5,baselineLoss=1.,candidateLoss=.95)},compatible=True,untouched=True)

def test_exact_boundary_and_absent_phases():
    d=promotion_decision(good(),POLICY)
    assert d['eligible'] and d['supportedPhases']==['middle'] and not d['calibrated']

def test_zero_baseline_and_small_class_support_cannot_promote():
    m={**good(),'baselineLoss':0.,'candidateLoss':0.,'classification':True,'validationPos':19,'validationNeg':80,'testPos':40,'testNeg':90,'brierDelta':0,'ece':.03,'validationECE':.03,'calibrationAssessed':True}
    d=promotion_decision(m,POLICY)
    assert not d['eligible'] and 'zero_baseline_loss' in d['reasons'] and 'insufficient_class_support' in d['reasons']

@pytest.mark.parametrize('change,reason',[
    ({'improvementCI':[-.01,.1]},'uncertain_improvement'),({'candidateLoss':.951},'insufficient_gain'),
    ({'testMatches':9},'insufficient_matches'),({'untouched':False},'exposed_holdout'),({'compatible':False},'incompatible_schema'),
    ({'phases':{'death':dict(matches=5,baselineLoss=1,candidateLoss=1.11)}},'phase_regression')])
def test_adversarial_gates(change,reason):
    d=promotion_decision({**good(),**change,'eligible':True},POLICY)
    assert not d['eligible'] and reason in d['reasons']

@pytest.mark.parametrize('change,reason',[({'brierDelta':.01},'brier_regression'),({'ece':.11},'calibration_failed'),({'validationECE':.11},'calibration_failed'),({'calibrationAssessed':False},'calibration_failed')])
def test_classification_gate(change,reason):
    m={**good(),'classification':True,'validationPos':20,'validationNeg':40,'testPos':20,'testNeg':40,'brierDelta':0.,'ece':.05,'validationECE':.05,'calibrationAssessed':True,**change}
    d=promotion_decision(m,POLICY);assert not d['eligible'] and reason in d['reasons']

def test_cluster_reproducible_and_keeps_match_together():
    assert match_cluster_interval([1,1,-1,-1],['a','a','b','b'])==match_cluster_interval([1,-1],['a','b'])

def test_evaluation_slices_and_same_rows():
    rows=[dict(matchId=str(i//6),split='train' if i<60 else 'validation' if i<90 else 'test',date=f'2025-{1+i//30:02}-{1+(i//6)%5:02}',season=2025,phase='middle',features={'priorPlayerBalls':0},targets={'over_runs':4}) for i in range(120)]
    metrics=evaluate_target(rows,[4]*120,[5]*120,'over_runs',POLICY)
    assert metrics['candidateLoss']==0 and metrics['baselineLoss']==1 and metrics['improvementCI']==[1,1]
    assert metrics['slices']['history']['0']['samples']==30
    assert metrics['ruleComparison']=='not_comparable'
    with pytest.raises(ValueError,match='prediction'): evaluate_target(rows,[4],[5],'over_runs',POLICY)

def test_date_leakage_fails_evaluation():
    rows=[dict(matchId='a',date='2025-01-01',split='train',targets={'over_runs':1}),dict(matchId='b',date='2025-01-01',split='test',targets={'over_runs':1})]
    with pytest.raises(ValueError,match='date'): evaluate_target(rows,[1,1],[1,1],'over_runs',POLICY)

def test_nonfinite_metrics_cannot_pass():
    assert not promotion_decision({**good(),'candidateLoss':float('nan')},POLICY)['eligible']
