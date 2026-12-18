import numpy as np
from kokoro_onnx import Kokoro
from pathlib import Path
import soundfile as sf,json
k=Kokoro('kokoro-v1.0.int8.onnx','voices-v1.0.bin')
samples,sr=k.create("Here is a page you can hear. Every letter becomes a vibration. Every pause gives the next word room to breathe.",voice='af_heart',speed=1.03,lang='en-us')
sf.write('speech.wav', samples,sr)
env=[round(float(min(1,np.sqrt(np.mean(samples[i:i+sr//40]**2))*6)),3) for i in range(0,len(samples),sr//40)]
Path('src/envelope.json').write_text(json.dumps(env))

