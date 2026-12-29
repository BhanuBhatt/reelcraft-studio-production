# Copy-Paste Prompts Library

---

## 1. Gemini se Nayi Video ka Single-File Code Mangne ka Prompt

Jab bhi kisi naye topic par 1-minute Short banwani ho, Gemini ko ye prompt dein:

```text
Mujhe 9:16 (1080x1920) 1-minute Short ke liye complete single-file HTML code do — jisme HTML, CSS (<style>), aur GSAP 3.12.5 animation (<script>) sab ek hi .html file mein ho. Alag CSS ya JS file mat banana.
Mere Studio wrapper mein Play/Pause, Replay aur Hide UI buttons pehle se hain, isliye controls/buttons mat banana — sirf clean 1080x1920 animated stage aur gsap.timeline() banana.
[Agar koi PNG image use karni ho toh src="../assets/naam.png" use karna.]

Topic / Script:
[YAHAN APNI SCRIPT AUR TIMESTAMPS LIKHO]
```

*(Jo code mile usko `videos/video2.html` mein paste karke save karo — aur `start-studio.bat` mein dropdown se select karke chalao!)*

---

## 2. Vintage Field-Journal PNG Illustrations ke Prompts

In prompts ke end mein hamesha pure white `#FFFFFF` background rakha gaya hai taaki `cutout.py` se 1 second mein transparent PNG ban jaye:

### A. Insects, Animals & Specimens
```text
Single isolated vintage scientific encyclopedia illustration of [SUBJECT, e.g. an American cockroach / human heart cross-section] viewed from a slight top-down 3/4 angle, intricate pen-and-ink crosshatching and muted vintage watercolor wash, 19th-century museum plate style, isolated on a completely flat solid pure #FFFFFF white background, no cast shadow, no border, no paper texture, no text.
```

### B. Hands & Collage Actions
```text
Single isolated vintage anatomical engraving illustration of [ACTION, e.g. a human hand holding stainless steel surgical tweezers / a pointing index finger], detailed pen-and-ink stippling with muted warm skin wash, cut cleanly at the wrist, isolated on a completely flat solid pure #FFFFFF white background, no cast shadow, no border, no paper texture, no text.
```

### C. Vintage Instruments & Props
```text
Single isolated vintage scientific illustration of [PROP, e.g. a brass magnifying glass / antique microscope / mechanical stopwatch / glass beaker], detailed pen-and-ink crosshatching with aged brass and sepia tones, isolated on a completely flat solid pure #FFFFFF white background, no cast shadow, no border, no paper texture, no text.
```

---

## 3. White Background -> Transparent PNG (1-Second Command)

```powershell
# Normal image ko assets/ mein transparent PNG banane ke liye:
python cutout.py path\to\image.jpg

# Magnifying glass jaisi ring shape (andar ka white bhi hatane ke liye):
python cutout.py path\to\magnifier.jpg --interior

# White paper-cut sticker border ke saath:
python cutout.py path\to\image.jpg --sticker 8

# Saari commands aur unka kaam dekhne ke liye:
python cutout.py -hint
```
