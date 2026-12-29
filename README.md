# ReelCraft Studio — Clean Guide

Saari core website files ek jagah hain, aur saari videos sirf ek `videos/` folder mein rehti hain.

## Folder Structure
- **`index.html`** + **`style.css`** + **`engine.js`** — Website Core (9:16 Stage + Play/Pause + Replay + Speed + Scrubber + Hide UI `H` + Auto-Reload).
- **`start-studio.bat`** — Is par double-click karke Studio start karein (`http://127.0.0.1:4173`).
- **`videos/`** — Saari videos sirf isi ek folder mein rakhein:
  - `videos/01-wasp-journal.html` (Field-Journal demo)
  - `videos/template-paste-here.html` (Nayi video ke liye blank starter template)
- **`assets/`** — PNG cutout images (`wasp.png`, `magnifier.png`, etc.).
- **`cutout.py`** — White background hatane ka offline Python script (`python cutout.py -hint` se saare options dikhenge).
- **`PROMPTS.md`** — PNG illustrations & Gemini HTML code mangne ke copy-paste prompts.

---

## Har Nayi Video Banane Ka Simple 3-Step Workflow

1. **`videos/` mein nayi `.html` file banayein** (jaise `videos/video2.html` — `template-paste-here.html` copy karke).
2. **Gemini se mila single-file HTML code usme paste karke save karein.**
   - Play/Pause, Replay (`R`), Speed (`1x/0.5x`), Scrubber, aur Hide UI (`H`) Gemini se banwane ki zaroorat nahi — **`index.html` Studio Core sab videos par automatically dega!**
3. **`start-studio.bat` open rakhein** (`http://127.0.0.1:4173`):
   - Dropdown se apni `video2.html` select karein.
   - Code save karte hi browser **apne aap update** ho jayega.
   - OBS Studio se record karne ke liye **`H`** dabakar saare buttons hide karein aur **`R`** dabakar start se play karein!
