# Bolo Khata (बोलो खाता)
A free, voice-first udhaar (credit) ledger for kirana shopkeepers in India. Say "Bolo Khata, Ramesh ko 200 udhaar", hear it read back, say "haan", and the balance updates.

## Run
    docker compose up --build
Open http://localhost:3000 in **Chrome** and allow the microphone. No API keys are needed. Copy `.env.example` to `.env` only if you want to change the port.

## Core flow
1. Tap **Start Shop Mode** once (or use the big mic button).
2. Say: `Bolo Khata, Ramesh ko 200 udhaar` / `Ramesh ne 100 diye` / `Ramesh ka kitna baaki`.
3. The app matches the name against saved customers, reads it back, and saves only after "haan".

## Safety rules
Never guesses ambiguous names or amounts (asks instead), new customers need confirmation, amounts above 5000 need a second confirmation, overpayment becomes a confirmed advance, undo adds a reversal record, data lives in IndexedDB on the device, Export/Import for backup, tap fallback keypad after two failed voice attempts.

## Limits (honest)
Uses the browser Web Speech API (Chrome). Voice recognition needs internet and can stop when the screen locks; the app then shows "Tap to Resume Listening". There is no cloud sync. Nicknames, PWA install and Garhwali are not built yet. A "Test" box lets you type commands when voice is unavailable.
