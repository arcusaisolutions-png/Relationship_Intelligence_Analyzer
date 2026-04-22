# Architecture Research Notes

## Browser recording

Authoritative browser guidance confirms that `navigator.mediaDevices.getUserMedia()` should acquire the microphone stream and `MediaRecorder` should manage encoded chunk capture. The recording lifecycle can emit `dataavailable` events on a timeslice cadence, allowing periodic chunk uploads instead of waiting for the final recording. This supports a realtime-style workflow where the client can continuously send audio slices for incremental server transcription and preliminary intent flagging.

## Streaming transcription and segment handling

Speech-to-text guidance indicates that timestamped outputs can be requested at the segment and word level, and that streaming transcription surfaces segment completion events together with stable `segment_id` values. For diarized streaming, partial speaker labels may not be finalized until segments complete, so the application should treat live speaker attribution as provisional and normalize it after segment finalization.

## Product implications

The application architecture should therefore combine browser-side chunked recording, server-side incremental transcription state, provisional live transcript rows, and a later normalization pass that converts finalized segments into stable transcript turns labeled as Speaker A, Speaker B, and so on. The playback model should key interactions on stable segment IDs and timestamps, while live dashboards should distinguish preliminary signals from finalized dossier-grade findings.

## Layout debugging notes

- Browser verification at 1280px width shows the intelligence console content is present, but the left navigation panel still consumes too much visual space and compresses the primary content area.
- The in-browser page confirms the main sections render, including ingestion controls, thresholds, history, analytics panels, and dossier output, so the issue is now primarily layout composition rather than missing features.
- The preview screenshot suggests the sidebar height and information density remain too dominant relative to the content column, and the top mission brief plus hero copy need stronger spacing and line separation.
- The next refinement should rebalance the shell by simplifying the sidebar content density, tightening navigation cards, and increasing the visual priority and breathing room of the main operational workspace.

## Browser verification after shell rebalance

The direct browser preview confirms that the main console is now present to the right of the navigation, but the desktop composition still feels top-heavy on the left and too vertically compressed in the hero region. The sidebar no longer appears to overlap the content, yet its text stack remains visually dominant relative to the primary analysis workspace. The next refinement should simplify the left rail further and strengthen the hero panel spacing so the central intelligence surface feels more cinematic and immediately legible.
