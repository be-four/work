# CIVILIS 1.0 — Living World

Native ARM64 Android experimental civilization simulator. Kotlin Compose UI, Filament renderer, embedded Chaquopy Python 3.11 simulation, SQLite saves. No remote simulation backend or bundled API keys.

## Build / install
Open Actions → CIVILIS Android → latest successful run → download CIVILIS-debug-apk. Extract ZIP and install the APK on an ARM64 Android 7+ device. Debug APK is for testing, not Play Store distribution. Source archive is also an Actions artifact. Local build: JDK 17, Android SDK 35, Gradle 8.9, Python 3.11; run gradle :app:assembleDebug.

## Use
Open World and press Run. Pause saves. Settings has three encrypted Gemini profiles, live model discovery, custom IDs and a daily session request cap. Save & use selects one profile. The simulation runs offline without keys. Model discovery does not identify free-tier eligibility: verify in AI Studio. Simulated citizen context is sent to Google when AI is enabled. No real people or private data should be included.

Observer mode observes; God mode enables resource, weather, and citizen controls. Drag/pinch the scene; use aerial, orbit, ground and citizen tracking camera presets. Settings offers sound and foreground service. Android may suspend or stop it; background work is not guaranteed.

## Implemented mechanics
50 adult founders (25/25), four islands, one central river, ocean, tile resources and replenishment, bounded inventories, needs, movement, aging, family and births, cap 500 living citizens, discoveries with resource prerequisites, knowledge sharing, shelters, farming, barter and primitive market indices, clans, leader selection, laws, basic alliances and symbols, weather, local saves and event journal. Gemini advises rotating citizens, with bounded actions and offline fallback. The graphics generator produces original procedural terrain, trees, human markers, water and huts; not photorealistic or rigged animation. The simulation is a simplified research sandbox, not a validated human model.

## Limitations
Advanced economics/banking, elections/constitutions, religion, warfare, independent languages and industrial building models are not fully simulated. The graphics presets are basic, not AAA. Real-device testing, live API testing, long-run survival tuning and production signing are pending. The API budget is per process UTC day; Google quotas remain authoritative.

## Tests
python -m unittest discover -s tests -v

## Documentation
Chaquopy https://chaquo.com/chaquopy/doc/current/android.html
Filament https://google.github.io/filament/
Gemini https://ai.google.dev/gemini-api/docs
