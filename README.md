# The machine behind the click
Rudraksh Kapoor's portfolio uses a shared Three.js renderer, six live environments and seven acts. The voice and data stories share one physical room. A chapter navigates to a camera position. Local mechanical interaction continues after the journey stops. No video files are used.

## Start
Requires Node 22.12 or newer, npm and a WebGL 2 browser. Install dependencies with npm ci and start Vite with npm run dev. Run npm run build for the static dist/ folder and npm run preview to review. To create a portable single-file copy, run node standalone.mjs. All art is procedural and all audio and fonts are served locally.

## Controls
- Tap the red key, hold R, or select Enter. Release a sustained hold early to let the key rebound. During a camera journey select Skip to land at the next stop.
- Wheel, swipe, use the arrows or choose a chapter in the bottom rail. The index gives direct access to projects, experience, contact details and a downloadable résumé. Escape dismisses panels or returns to the start.
- Type or tap a key and use the slider to separate the keyboard layers. Drag the record to scratch, select a speed, or lift the needle.
- Drag the globe. Hold the shutter button or Space to project into the next scene.
- Play the sample or read the transcript. Drag the orange socket to the blue one, or choose Connect nodes. Reverse the connection using Disconnect.
- Lift the cap. Rotate the city by dragging, zoom with a wheel, pinch or use the buttons. Choose a building or its label to visit.
- Direct entries use #key, #cadence, #vinyldeck, #kinema, #voxa, #sketchsql, #reveal and #city. Motion-reduction preference skips the travelling shots. Without WebGL the index and notes remain available.

## Editing
src/content.js holds copy and project links. The résumé is a single-page PDF in public, with its print layout in resume.html. src/main.js handles events, easing, audio and controls. src/engine.js controls the perspective camera, room preparation, transitions and screen-space projections. src/lens.js provides depth of field, ambient occlusion, bloom and optical transitions.
The intro uses src/film.js, studio.js, keyboard.js, switch.js and board.js. Other rooms use cadence.js, platter.js, cinema.js, voice.js, capital.js and districts.js.
The intro score was synthesized for the original proof with mix.py. The other rooms use the Web Audio score in sound.js. The local speech example uses Kokoro v1.0, af_heart and kokoro-onnx. Its precomputed 40 Hz amplitude envelope is in src/envelope.json. Voice, sample and film posters are illustrative. Font and Three.js license texts are in licenses/.
