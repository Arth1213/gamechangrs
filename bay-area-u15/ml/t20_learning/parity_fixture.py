"""Generate cross-runtime golden values from fitted synthetic data only."""
import argparse
import json
from pathlib import Path
from .train import fit_target
from .artifact import TARGETS,artifact_from_pipeline,predict_artifact,write_private

FEATURES=['innings2','phasePowerplay','phaseMiddle','phaseDeath','score','wickets','ballsRemaining','runsRequired','requiredRate','priorDotStreak','strikerBalls','nonStrikerBalls','candidateBallsBowled','candidateOversRemaining','priorPlayerBalls','priorPlayerRunsPerBall','priorPlayerWicketsPerBall','priorPlayerDotFraction','priorOpponentBalls','priorOpponentRunsPerBall']
def build_fixture():
    rows=[{'features':{k:(None if j==19 or i%13==0 else (i*(j+1))%31) for j,k in enumerate(FEATURES)},
           'targets':{'over_runs':i%15,'over_wicket':int(i%4==0),'over_dot_fraction':(i%7)/6,'entry_runs6':i%10,'entry_dismissed6':int(i%3==0)}} for i in range(60)]
    fixtures=[]
    for target in TARGETS:
        a=artifact_from_pipeline(fit_target(rows,target,FEATURES,1,20260920),target,FEATURES)
        if a['link']=='logistic': a['calibrator']={'slope':.8,'intercept':.1}
        tests=[]
        for label,features in [('ordinary',rows[7]['features']),('missing',{}),('extreme',{k:1e6 for k in FEATURES})]:
            tests.append({'id':target+'-'+label,'features':features,'expected':predict_artifact(a,features)})
        fixtures.append({'artifact':a,'rows':tests})
    return {'source':'synthetic fitted sklearn pipelines; no match data','targets':fixtures}
if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--output',required=True);args=p.parse_args();write_private(args.output,build_fixture())
