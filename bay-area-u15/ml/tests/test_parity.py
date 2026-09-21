import json
from pathlib import Path
from t20_learning.parity_fixture import build_fixture
from t20_learning.artifact import predict_artifact

def test_golden_is_from_actual_fits_and_python_predictions():
    golden=json.loads((Path(__file__).parent/'fixtures/parity.json').read_text())
    fresh=build_fixture()
    for a,b in zip(golden['targets'],fresh['targets']):
        for old,new in zip(a['rows'],b['rows']):
            assert abs(old['expected']-new['expected'])<1e-8
            assert abs(predict_artifact(a['artifact'],old['features'])-old['expected'])<1e-8
