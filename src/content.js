export const email='rudrakshkapoor2004@gmail.com'
export const gh='https://github.com/ItsRudraksh'
export const linkedin='https://www.linkedin.com/in/rudraksh-kapoor/'
export const bio='I’m Rudraksh Kapoor, a software developer working across product interfaces, backend services and applied AI. I like turning something you normally can’t see, like a keystroke or a database relationship, into something you can play with.'
export const items=[
 {name:'Cadence',tag:'Mechanical keyboard studio',stack:'Three.js · WebGL · Audio',repo:'cadence',url:'https://cadennce.netlify.app/',role:'Interactive 3D',
 intro:'How do you try a keyboard through a screen?',
 text:'I built a virtual keyboard lab where you can switch layouts, move the camera and hear different switch profiles. Each keystroke travels through the model, the lighting and the audio together.',
 detail:'Three layouts, five camera views and live speed and accuracy measurements let you compare how a setup feels over a whole typing session.'},
 {name:'VinylDeck',tag:'A turntable for Windows',stack:'Tauri · Rust · React',repo:'vinyldeck',url:'https://vinyldeck.netlify.app/',role:'Desktop application',
 intro:'Your music already has a player. I gave it a physical presence.',
 text:'VinylDeck listens to the active Windows media session. Artwork appears on the label, the platter follows playback, and the deck responds when the track changes.',
 detail:'I used Rust to read system media controls and Tauri to connect them to a React interface. The desktop app works alongside the player you already use.',release:gh+'/vinyldeck/releases/tag/v2.3.2'},
 {name:'Kinema',tag:'Cinema atlas and diary',stack:'Next.js · TypeScript · React Three Fiber',repo:'kinema',url:'https://kinema-atlas.vercel.app/',role:'Spatial discovery',
 intro:'What if you could spin a film collection in your hands?',
 text:'I arranged film posters around a draggable globe. Visitors can discover films through TMDB, open a title and keep a personal screening diary in sync across devices.',
 detail:'Instanced geometry keeps the globe responsive as the collection grows. Shader animation carries the posters through the transition from browsing to choosing.'},
 {name:'Voxa',tag:'Local audiobook generator',stack:'Python · FastAPI · Kokoro · FFmpeg',repo:'voxa',role:'Speech synthesis',
 intro:'A document goes in. An audiobook comes out.',
 text:'I built a local pipeline to extract text, queue narration jobs and turn documents into audio with Kokoro. The finished books live in a browser library with a player.',
 detail:'The synthesis runs locally. A background queue lets readers check long jobs without keeping an HTTP request open. The sample here was generated with Kokoro too.'},
 {name:'SketchSQL',tag:'Visual schema editor',stack:'React Flow · PostgreSQL · MySQL',repo:'sketchsql',url:'https://sketchsql.netlify.app/',role:'Developer tools',
 intro:'Draw a relationship once. Use it in your database.',
 text:'SketchSQL gives tables and foreign keys a canvas. I built the editor to work in both directions. You can draw a schema and export SQL, or paste existing table definitions to see the model.',
 detail:'The editor orders foreign-key dependencies during export. It also previews ORM models and lets you describe a starting schema in plain language.'},
 {name:'Sarv Bio Labs',tag:'Software developer · Trainee Executive, IT',stack:'Java · Spring Boot · React · PostgreSQL',role:'August 2026 — present',
 intro:'Software for the people running a pharmaceutical operation.',
 text:'I work on internal ERP workflows for production, procurement and quality assurance. I also built a visitor intake and staff approval portal and deployed it on Linux.',
 detail:'A dashboard tracks work across five states and streams audit exports. I’ve also tested migration dry runs and data reconciliation between MySQL and PostgreSQL.'},
 {name:'Waterr AI',tag:'Software engineering intern',stack:'React · Node.js · PostgreSQL · Electron',role:'July 2025 — January 2026',
 intro:'Real-time conversations leave little room for delay.',
 text:'I worked on voice and video services, evaluation tools and a desktop assistant. My work spanned shared React components, APIs and the database behind them.',
 detail:'I also worked on Azure DevOps workflows across three applications, bringing application delivery into the same engineering cycle as the product features.'},
 {name:'Rudraksh Kapoor',tag:'Software developer',stack:'Chitkara University · B.E. Computer Science & Engineering · 2026',role:'About & contact',
 intro:'I build software you can feel working.',
 text:bio,detail:'I’m currently building internal software at Sarv Bio Labs. My personal projects explore mechanical interfaces, music, cinema, speech and data.'}
]
export const chapters=[
 {p:0,act:'I',title:'The Key',headline:'Everything begins<br>with a <em>single touch.</em>',kicker:'The machine behind the click',hint:'Press and hold'},
 {p:1.55,act:'II',title:'Beneath the surface',headline:'You see the <em>keys.</em><br>I see the <em>system.</em>',kicker:'Cadence',hint:'Type or tap a key'},
 {p:2.55,act:'III',title:'The Orchestra',headline:'Some things<br>are meant to be <em>felt.</em>',kicker:'VinylDeck',hint:'Drag the record'},
 {p:3.55,act:'IV',title:'The Projection Room',headline:'A world made<br>of <em>frames.</em>',kicker:'Kinema',hint:'Drag to spin'},
 {p:4.37,act:'V',title:'Giving information a voice',headline:'Listen to<br>the <em>page.</em>',kicker:'Voxa',hint:'Play the voice'},
 {p:4.76,act:'V',title:'Connecting the data',headline:'Draw the<br><em>connection.</em>',kicker:'SketchSQL',hint:'Join the two sockets'},
 {p:5.55,act:'VI',title:'The Reveal',headline:'Rudraksh<br><em>Kapoor</em>',kicker:'Software developer',hint:'Lift the keycap'},
 {p:6,act:'VII',title:'Explore the machine',headline:'',kicker:'',hint:'Drag to orbit'}]
export const voiceText='Here is a page you can hear. Every letter becomes a vibration. Every pause gives the next word room to breathe.'
